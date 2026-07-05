import Redis from 'ioredis';
import pino from 'pino';
import type { Config } from './config.js';

const logger = pino({ name: 'redis' });

/**
 * Creates a new ioredis connection with error handling, matching the pattern
 * already used by telegram-bot/news-crawler. Without an 'error' listener, a
 * transient connection error is an unhandled event that crashes the process.
 *
 * `maxRetriesPerRequest` should be `null` for a connection used for blocking
 * commands (e.g. BRPOPLPUSH with an infinite timeout) — ioredis's documented
 * recommendation — so a reconnect during a pending blocking call doesn't
 * exhaust retries and reject the in-flight command.
 */
export function createRedisClient(config: Config, maxRetriesPerRequest: number | null = 3): Redis {
  const client = new Redis({
    host: config.redisHost,
    port: config.redisPort,
    password: config.redisPassword || undefined,
    retryStrategy: (times: number) => Math.min(times * 50, 2000),
    maxRetriesPerRequest,
  });

  client.on('error', (err: Error) => {
    logger.error({ err }, 'Redis connection error');
  });

  client.on('ready', () => {
    logger.info('Redis connected');
  });

  return client;
}
