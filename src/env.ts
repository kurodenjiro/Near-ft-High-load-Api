import { Env } from "./types.js";

export function loadEnv(): Env {
  const env = process.env;
  if (!env.RPC_URL || !env.NETWORK_ID || !env.OWNER_ACCOUNT_ID || !env.OWNER_PRIVATE_KEYS_JSON) {
    throw new Error("Missing required env");
  }
  return {
    PORT: Number(env.PORT ?? 8000),
    RPC_URL: env.RPC_URL,
    NETWORK_ID: env.NETWORK_ID,
    OWNER_ACCOUNT_ID: env.OWNER_ACCOUNT_ID,
    OWNER_PRIVATE_KEYS_JSON: env.OWNER_PRIVATE_KEYS_JSON,
    DEFAULT_BATCH_SIZE: Number(env.DEFAULT_BATCH_SIZE ?? 10),
    BATCH_WINDOW_MS: Number(env.BATCH_WINDOW_MS ?? 50),
    MAX_INFLIGHT_TX_PER_KEY: Number(env.MAX_INFLIGHT_TX_PER_KEY ?? 4),
  } as any;
}

export const AUTO_STORAGE_DEPOSIT = (process.env.AUTO_STORAGE_DEPOSIT ?? "false").toLowerCase() === "true";
export const STORAGE_DEPOSIT = process.env.STORAGE_DEPOSIT ?? "1250000000000000000000";
export const MAX_RPS_PER_KEY = Number(process.env.MAX_RPS_PER_KEY ?? 20);
