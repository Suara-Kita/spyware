import 'dotenv/config';
import pino from 'pino';
import { loadConfig } from './config.js';
import { createRedisClient } from './redis.js';
import { createBot } from './bot.js';
import { createDb } from './db.js';
import { runWorker } from './worker.js';

const logger = pino({ name: 'index' });

async function main() {
  const config = loadConfig();

  if (!config.telegramBotToken) throw new Error('TELEGRAM_BOT_TOKEN is required');
  if (!config.openrouterApiKey) throw new Error('OPENROUTER_API_KEY is required');
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required');

  const redis = createRedisClient(config);
  // BRPOPLPUSH blocks the connection, so the worker needs its own; maxRetriesPerRequest:
  // null so a reconnect mid-block doesn't exhaust retries and reject the pending call.
  const workerRedis = createRedisClient(config, null);

  const sql = createDb(config.databaseUrl);

  const bot = createBot(config, redis);

  bot.launch();
  logger.info('intel-onn-socmed bot started');

  // Disconnecting workerRedis during shutdown rejects its pending blocking call, which
  // would otherwise land in this .catch and look like a real crash — guard against that.
  let shuttingDown = false;

  runWorker(config, workerRedis, sql).catch((err) => {
    if (shuttingDown) {
      logger.info('worker loop stopped for shutdown');
      return;
    }
    logger.error({ err }, 'worker loop crashed');
    process.exit(1);
  });

  const shutdown = () => {
    logger.info('shutting down');
    shuttingDown = true;
    bot.stop('SIGTERM');
    redis.disconnect();
    workerRedis.disconnect();
    sql.end({ timeout: 5 }).finally(() => process.exit(0));
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ err }, 'fatal startup error');
  process.exit(1);
});
