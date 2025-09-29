import type { TransferStatus } from "../types.js";

export class StatusStore {
  private map = new Map<string, TransferStatus>();
  setPending(id: string) { this.map.set(id, { state: "pending", client_order_id: id }); }
  setSucceeded(id: string, tx_hash: string, action_index: number) { this.map.set(id, { state: "succeeded", client_order_id: id, tx_hash, action_index }); }
  setFailed(id: string, error: string) { this.map.set(id, { state: "failed", client_order_id: id, error }); }
  get(id: string) { return this.map.get(id); }
}
