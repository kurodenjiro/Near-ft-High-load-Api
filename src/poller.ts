import { providers } from "near-api-js";
import { StatusStore } from "./state/status.js";

export type Tracked = { txHash: string; signerId: string; items: { id: string; action_index: number }[] };

export class TxPoller {
  private queue: Tracked[] = [];
  private timer?: NodeJS.Timeout;
  constructor(private provider: providers.JsonRpcProvider, private status: StatusStore, private intervalMs = 500) {}
  register(txHash: string, signerId: string, items: { id: string; action_index: number }[]) { this.queue.push({ txHash, signerId, items }); if (!this.timer) this.start(); }
  private start() { this.timer = setInterval(() => this.tick().catch(() => {}), this.intervalMs); }
  private async tick() { if (this.queue.length === 0) return; const batch = this.queue.splice(0, Math.min(this.queue.length, 20)); await Promise.all(batch.map((t) => this.check(t))); }
  private async check(t: Tracked) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res: any = await (this.provider as any).sendJsonRpc("tx", [t.txHash, t.signerId]);
      if (!res || !res.status) { this.queue.push(t); return; }
      if (res.status.Failure) { const err = typeof res.status.Failure === "string" ? res.status.Failure : JSON.stringify(res.status.Failure); for (const it of t.items) this.status.setFailed(it.id, err); return; }
      if (res.status.SuccessValue !== undefined || res.status.SuccessReceiptId) { for (const it of t.items) this.status.setSucceeded(it.id, t.txHash, it.action_index); return; }
      this.queue.push(t);
    } catch { this.queue.push(t); }
  }
}
