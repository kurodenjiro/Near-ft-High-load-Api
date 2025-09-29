export type TransferRequest = {
  token_contract: string;
  receiver_id: string;
  amount: string; // yocto string
  memo?: string;
  idempotency_key?: string;
};

export type TransferAccepted = {
  accepted: true;
  client_order_id: string;
  scheduled_at: string;
};

export type TransferStatus =
  | { state: 'pending'; client_order_id: string }
  | { state: 'succeeded'; client_order_id: string; tx_hash: string; action_index: number }
  | { state: 'failed'; client_order_id: string; error: string };

export type Env = {
  PORT: number;
  RPC_URL: string;
  NETWORK_ID: string; // 'sandbox' | 'testnet' | 'mainnet'
  OWNER_ACCOUNT_ID: string;
  // JSON array of base58 private keys (one per access key), or path to keyStore if you prefer.
  OWNER_PRIVATE_KEYS_JSON: string; // e.g. '["ed25519:...","ed25519:..."]'
  DEFAULT_BATCH_SIZE: number; // e.g. 10
  BATCH_WINDOW_MS: number; // e.g. 50
  MAX_INFLIGHT_TX_PER_KEY: number; // e.g. 4
};
