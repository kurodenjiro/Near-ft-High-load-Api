import Fastify from "fastify";
import Redis from "ioredis";
import { loadEnv } from "./env.js";
import type { TransferAccepted, TransferRequest } from "./types.js";
import { Batcher } from "./scheduler/batcher.js";
import { NearKeyPool } from "./near/keypool.js";
import { providers } from "near-api-js";
import { StatusStore } from "./state/status.js";
import { IdempotencyStore } from "./state/idempotency.js";
import { registry, httpRequests, transfersAccepted, batchesSent, batchSizeHist, queueDepthGauge } from "./metrics.js";
import { TxPoller } from "./poller.js";

const env = loadEnv();
const app = Fastify({ logger: { transport: { target: "pino-pretty" } } });
const provider = new providers.JsonRpcProvider({ url: env.RPC_URL });
const keyPool = new NearKeyPool(provider, env.OWNER_ACCOUNT_ID, env.NETWORK_ID);
await keyPool.initFromPrivateKeys(JSON.parse(env.OWNER_PRIVATE_KEYS_JSON));

const status = new StatusStore();
const poller = new TxPoller(provider, status);
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");
const idem = new IdempotencyStore(redis);

const batcher = new Batcher(
  env.DEFAULT_BATCH_SIZE,
  async (tokenContract, actions, batch) => {
    queueDepthGauge.set({ token: tokenContract }, 0);
    try {
      const txHash = await keyPool.signAndBroadcast(tokenContract, actions as any, env.MAX_INFLIGHT_TX_PER_KEY);
      batchesSent.inc();
      batchSizeHist.observe(batch.length);
      poller.register(txHash, env.OWNER_ACCOUNT_ID, batch.map((b, i) => ({ id: b.client_order_id, action_index: i })));
    } catch (e: any) {
      batch.forEach((b) => status.setFailed(b.client_order_id, String(e?.message ?? e)));
      app.log.error(e, "BATCH FAILED");
    }
  },
  provider
);

setInterval(() => batcher.flushAll().catch((e) => app.log.error(e, "flush error")), env.BATCH_WINDOW_MS);

app.addHook("onResponse", (req, reply, done) => {
  httpRequests.inc({ route: (req as any).routerPath || req.url, method: req.method, code: String(reply.statusCode) });
  done();
});

app.post<{ Body: TransferRequest; Reply: TransferAccepted | any }>("/transfer", async (req, reply) => {
  const body = req.body;
  if (!body?.token_contract || !body?.receiver_id || !body?.amount) {
    return reply.code(400).send({ error: "bad request" });
  }
  const idemKey = body.idempotency_key;
  if (idemKey) {
    const seen = await idem.get(idemKey);
    if (seen) { return reply.code(202).send(JSON.parse(seen)); }
  }
  const id = batcher.enqueue(body);
  status.setPending(id);
  transfersAccepted.inc();
  queueDepthGauge.set({ token: body.token_contract }, 1);
  const res: TransferAccepted = { accepted: true, client_order_id: id, scheduled_at: new Date().toISOString() };
  if (idemKey) await idem.remember(idemKey, JSON.stringify(res));
  return reply.code(202).send(res);
});

app.get("/status/:id", async (req, reply) => {
  const id = (req.params as any).id as string;
  const s = status.get(id);
  if (!s) return reply.code(404).send({ error: "not found" });
  return reply.send(s);
});

app.get("/metrics", async (_req, reply) => {
  reply.header("Content-Type", registry.contentType);
  return reply.send(await registry.metrics());
});

app.get("/healthz", async () => ({ ok: true }));

await app.listen({ port: env.PORT, host: "0.0.0.0" });
