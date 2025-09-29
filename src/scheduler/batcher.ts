import type { providers } from "near-api-js";
import type { TransferRequest } from "../types.js";
import { AUTO_STORAGE_DEPOSIT, STORAGE_DEPOSIT } from "../env.js";

export type Enqueued = { client_order_id: string; req: TransferRequest };
export type BatchHandler = (tokenContract: string, actions: any[], batch: Enqueued[]) => Promise<void>;

export class Batcher {
  private byToken = new Map<string, Enqueued[]>();
  constructor(private maxBatch: number, private onBatch: BatchHandler, private provider: providers.JsonRpcProvider) {}

  enqueue(req: TransferRequest) {
    const id = crypto.randomUUID();
    const list = this.byToken.get(req.token_contract) ?? [];
    list.push({ client_order_id: id, req });
    this.byToken.set(req.token_contract, list);
    if (list.length >= this.maxBatch) void this.flushOne(req.token_contract);
    return id;
  }

  async flushAll() { for (const k of Array.from(this.byToken.keys())) await this.flushOne(k); }

  private async flushOne(token: string) {
    const list = this.byToken.get(token);
    if (!list || list.length === 0) return;
    const batch = list.splice(0, Math.min(list.length, this.maxBatch));
    if (batch.length === 0) return;
    const actions: any[] = [];
    for (const [i, e] of batch.entries()) {
      if (AUTO_STORAGE_DEPOSIT) {
        const has = await this.hasStorageBalance(token, e.req.receiver_id);
        if (!has) actions.push(this.actionStorageDeposit(e.req.receiver_id));
      }
      actions.push(this.actionFtTransfer(e.req.receiver_id, e.req.amount, e.req.memo));
    }
    await this.onBatch(token, actions, batch);
  }

  private async hasStorageBalance(token: string, accountId: string): Promise<boolean> {
    try {
      const args = Buffer.from(JSON.stringify({ account_id: accountId }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res: any = await (this.provider as any).query({ request_type: "call_function", finality: "optimistic", account_id: token, method_name: "storage_balance_of", args_base64: args.toString("base64") });
      const v = JSON.parse(Buffer.from(res.result).toString());
      return !!(v && v.total && v.total !== "0");
    } catch {
      return false;
    }
  }

  private actionFtTransfer(receiver: string, amount: string, memo?: string) {
    const args = { receiver_id: receiver, amount, memo };
    return { type: "FunctionCall", params: { methodName: "ft_transfer", args, gas: "100000000000000", deposit: "1" } };
  }

  private actionStorageDeposit(accountId: string) {
    const args = { account_id: accountId, registration_only: true };
    return { type: "FunctionCall", params: { methodName: "storage_deposit", args, gas: "100000000000000", deposit: STORAGE_DEPOSIT } };
  }
}
