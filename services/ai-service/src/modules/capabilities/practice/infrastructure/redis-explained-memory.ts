import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../../../infrastructure/cache/redis.service.js';
import type { IExplainedMemory } from '../application/ports/explained-memory.js';

// The client adds the `ai:` prefix: `ai:explained:<attemptId>` — a set of miss keys.
const NAMESPACE = 'explained:';
const TTL_SECONDS = 24 * 3600;

@Injectable()
export class RedisExplainedMemory implements IExplainedMemory {
  private readonly logger = new Logger(RedisExplainedMemory.name);

  constructor(private readonly redis: RedisService) {}

  async recall(attemptId: string, keys: readonly string[]): Promise<ReadonlySet<string>> {
    const client = this.redis.getClient();
    if (!client || !this.redis.isReady() || keys.length === 0) return new Set();
    try {
      const flags = await Promise.all(keys.map((key) => client.sismember(`${NAMESPACE}${attemptId}`, key)));
      return new Set(keys.filter((_, i) => flags[i] === 1));
    } catch (err) {
      this.logger.warn(`Explained misses of ${attemptId} not read: ${err instanceof Error ? err.message : String(err)}`);
      return new Set();
    }
  }

  async remember(attemptId: string, keys: readonly string[]): Promise<void> {
    const client = this.redis.getClient();
    if (!client || !this.redis.isReady() || keys.length === 0) return;
    try {
      const key = `${NAMESPACE}${attemptId}`;
      await client.sadd(key, ...keys);
      await client.expire(key, TTL_SECONDS);
    } catch (err) {
      this.logger.warn(`Explained misses of ${attemptId} not kept: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
