import Fastify from "fastify";
import { loadEnv } from "./env.js";
import type { TransferAccepted, TransferRequest } from "./types.js";
import { Batcher } from "./scheduler/batcher.js";
import { NearKeyPool } from "./near/keypool.js";
import { providers } from "near-api-js";
import { StatusStore } from "./state/status.js";
import { TxPoller } from "./poller.js";

const env = loadEnv();
const app = Fastify({ logger: { transport: { target: "pino-pretty" } } });
const provider = new providers.JsonRpcProvider({ url: env.RPC_URL });
const keyPool = new NearKeyPool(provider, env.OWNER_ACCOUNT_ID, env.NETWORK_ID);
await keyPool.initFromPrivateKeys(JSON.parse(env.OWNER_PRIVATE_KEYS_JSON));

const status = new StatusStore();
const poller = new TxPoller(provider, status);

const batcher = new Batcher(
  env.DEFAULT_BATCH_SIZE,
  async (tokenContract, actions, batch) => {
    try {
      const txHash = await keyPool.signAndBroadcast(tokenContract, actions as any, env.MAX_INFLIGHT_TX_PER_KEY);
      poller.register(txHash, env.OWNER_ACCOUNT_ID, batch.map((b, i) => ({ id: b.client_order_id, action_index: i })));
      app.log.info({ tokenContract, txHash, count: batch.length }, "BATCH SUBMITTED");
    } catch (e: any) {
      batch.forEach((b) => status.setFailed(b.client_order_id, String(e?.message ?? e)));
      app.log.error(e, "BATCH FAILED");
    }
  },
  provider
);

setInterval(() => batcher.flushAll().catch((e) => app.log.error(e, "flush error")), env.BATCH_WINDOW_MS);

app.post<{ Body: TransferRequest; Reply: TransferAccepted }>("/transfer", async (req, reply) => {
  const body = req.body;
  if (!body?.token_contract || !body?.receiver_id || !body?.amount) {
    return reply.code(400).send({ accepted: false as any, client_order_id: "", scheduled_at: new Date().toISOString() } as any);
  }
  const id = batcher.enqueue(body);
  status.setPending(id);
  const res: TransferAccepted = { accepted: true, client_order_id: id, scheduled_at: new Date().toISOString() };
  return reply.code(202).send(res);
});

app.get("/status/:id", async (req, reply) => {
  const id = (req.params as any).id as string;
  const s = status.get(id);
  if (!s) return reply.code(404).send({ error: "not found" });
  return reply.send(s);
});

app.get("/healthz", async () => ({ ok: true }));

await app.listen({ port: env.PORT, host: "0.0.0.0" });
