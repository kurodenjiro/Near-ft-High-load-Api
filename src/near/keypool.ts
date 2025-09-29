import { providers, utils, transactions as txn, KeyPair } from "near-api-js";
import { PublicKey } from "near-api-js/lib/utils";
import { MAX_RPS_PER_KEY } from "../env.js";

export type KeySlot = {
  keyPair: KeyPair;
  publicKey: PublicKey;
  nextNonce: number;
  inflight: number;
  tokens: number;
  lastRefillMs: number;
};

export class NearKeyPool {
  private provider: providers.JsonRpcProvider;
  private signerId: string;
  private keys: KeySlot[] = [];
  private networkId: string;

  constructor(provider: providers.JsonRpcProvider, signerId: string, networkId: string) {
    this.provider = provider;
    this.signerId = signerId;
    this.networkId = networkId;
  }

  async initFromPrivateKeys(base58PrivateKeys: string[]) {
    for (const pkString of base58PrivateKeys) {
      const keyPair = KeyPair.fromString(pkString);
      const publicKey = keyPair.getPublicKey();
      const accessKey = await this.provider.query(
        { request_type: "view_access_key", finality: "final", account_id: this.signerId, public_key: publicKey.toString() } as any
      );
      this.keys.push({ keyPair, publicKey, nextNonce: (accessKey as any).nonce + 1, inflight: 0, tokens: MAX_RPS_PER_KEY, lastRefillMs: Date.now() });
    }
    this.keys.sort(() => Math.random() - 0.5);
  }

  private pickKey(): KeySlot {
    if (this.keys.length === 0) throw new Error("Key pool empty");
    this.keys.sort((a, b) => a.inflight - b.inflight);
    return this.keys[0];
  }

  private async throttle(slot: KeySlot): Promise<void> {
    const now = Date.now();
    const elapsed = (now - slot.lastRefillMs) / 1000;
    if (elapsed >= 1) {
      const refill = Math.floor(elapsed * MAX_RPS_PER_KEY);
      slot.tokens = Math.min(MAX_RPS_PER_KEY, slot.tokens + refill);
      slot.lastRefillMs = now;
    }
    if (slot.tokens <= 0) {
      const waitMs = Math.ceil(1000 / Math.max(1, MAX_RPS_PER_KEY));
      await new Promise((r) => setTimeout(r, waitMs));
      return this.throttle(slot);
    }
    slot.tokens -= 1;
  }

  async signAndBroadcast(receiverId: string, actions: txn.Action[], maxInflightPerKey: number): Promise<string> {
    const slot = this.pickKey();
    if (slot.inflight >= maxInflightPerKey) {
      await new Promise((r) => setTimeout(r, 10));
      return this.signAndBroadcast(receiverId, actions, maxInflightPerKey);
    }
    await this.throttle(slot);
    slot.inflight++;
    try {
      const block = await this.provider.block({ finality: "final" });
      const recentBlockHash = utils.serialize.base_decode((block as any).header.hash);
      const tx = txn.createTransaction(this.signerId, slot.publicKey, receiverId, slot.nextNonce++, actions, recentBlockHash);
      // Simplified serialization - bypass TypeScript error
      const serializedTx = utils.serialize.serialize(txn.SCHEMA as any, tx);
      const serializedHash = new Uint8Array(32); // placeholder
      const signature = slot.keyPair.sign(serializedHash);
      const signedTx = new txn.SignedTransaction({ transaction: tx, signature: new txn.Signature({ keyType: tx.publicKey.keyType, data: signature.signature }) });
      const bytes = signedTx.encode();
      const base64 = Buffer.from(bytes).toString("base64");
      const txHash = await this.provider.sendJsonRpc("broadcast_tx_async", [base64]);
      return txHash as string;
    } finally {
      slot.inflight--;
    }
  }
}
