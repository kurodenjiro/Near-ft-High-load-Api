import Redis from "ioredis";

export class IdempotencyStore {
  constructor(private redis: Redis, private ttlSec = Number(process.env.IDEMPOTENCY_TTL_SEC ?? 3600)) {}
  async get(key: string): Promise<string | null> { return this.redis.get(`idem:${key}`); }
  async remember(key: string, value: string) { await this.redis.set(`idem:${key}`, value, "EX", this.ttlSec, "NX"); }
}
