# NEAR FT High‑Load API (TypeScript Only)

High-throughput REST API for batching **`ft_transfer`** on NEAR. Targets **100+ RPS** sustained for **10 minutes** using:
- batching + async broadcast
- multi access-keys with nonce caching
- per-key token‑bucket limiter (`MAX_RPS_PER_KEY`)
- optional auto `storage_deposit`
- optional Redis idempotency + Prometheus metrics

## Quick Start (Sandbox)
```bash
npm i
cp .env.example .env  # fill RPC_URL/NETWORK_ID/keys
npm run build && npm run start:redis
```

Load test:
```bash
API_URL=http://localhost:8000/transfer TOKEN=<ft.contract> \
  k6 run bench/k6-transfer-100rps.js
```

## API
- `POST /transfer` `{ token_contract, receiver_id, amount, memo?, idempotency_key? }` → `202 { accepted, client_order_id }`
- `GET /status/:id` → `{ state }`
- `GET /metrics` → Prometheus metrics
- `GET /healthz` → `{ ok: true }`

## Notes
- Provide multiple **function-call access keys** in `OWNER_PRIVATE_KEYS_JSON` for better parallelism.
- Tune `DEFAULT_BATCH_SIZE`, `BATCH_WINDOW_MS`, `MAX_INFLIGHT_TX_PER_KEY`, `MAX_RPS_PER_KEY` to meet target RPS.
- For Testnet: set `RPC_URL=https://rpc.testnet.near.org`, `NETWORK_ID=testnet`.
