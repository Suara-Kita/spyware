import type Redis from 'ioredis';
import type postgres from 'postgres';
import pino from 'pino';
import type { Config } from './config.js';
import type { RawSocmedPayload } from './types.js';
import { analyzeSentiment } from './llm.js';
import { fetchOEmbedContent } from './oembed.js';
import { insertSocmedIntel, type SocmedIntelRow } from './db.js';

const logger = pino({ name: 'worker' });

/**
 * Reliable-queue pattern: BRPOPLPUSH atomically moves the raw payload into a
 * "processing" list instead of deleting it outright. It's only removed from
 * that list (LREM) once processing has actually succeeded. If the process
 * crashes or a DB write fails mid-flight, the payload survives in the
 * processing list and is requeued by recoverProcessingQueue on the next
 * startup, instead of being lost the moment BRPOP popped it.
 */
export async function runWorker(config: Config, redis: Redis, sql: postgres.Sql): Promise<void> {
  const processingQueue = `${config.queueSocmedIntelRaw}:processing`;

  await recoverProcessingQueue(redis, processingQueue, config.queueSocmedIntelRaw);

  for (;;) {
    const raw = await redis.brpoplpush(config.queueSocmedIntelRaw, processingQueue, 0);
    if (!raw) continue;

    let payload: RawSocmedPayload;
    try {
      payload = JSON.parse(raw) as RawSocmedPayload;
    } catch (err) {
      logger.error({ err, raw }, 'failed to parse queue payload, dropping');
      await redis.lrem(processingQueue, 1, raw);
      continue;
    }

    try {
      await processPayload(config, sql, payload);
    } catch (err) {
      logger.error(
        { err, ingestionId: payload.ingestionId },
        'failed to process payload, leaving in processing queue for recovery on next restart',
      );
      continue;
    }

    await redis.lrem(processingQueue, 1, raw);
  }
}

async function recoverProcessingQueue(redis: Redis, processingQueue: string, mainQueue: string): Promise<void> {
  let recovered = 0;
  for (;;) {
    const raw = await redis.rpoplpush(processingQueue, mainQueue);
    if (!raw) break;
    recovered++;
  }
  if (recovered > 0) {
    logger.warn({ recovered }, 'requeued items left in the processing queue by a previous run');
  }
}

function baseRow(payload: RawSocmedPayload): Pick<
  SocmedIntelRow,
  'ingestionId' | 'chatId' | 'messageId' | 'platform' | 'url' | 'posterId' | 'posterName' | 'caption' | 'postedAt'
> {
  return {
    ingestionId: payload.ingestionId,
    chatId: payload.chatId,
    messageId: payload.messageId,
    platform: payload.platform,
    url: payload.url,
    posterId: payload.posterId,
    posterName: payload.posterName,
    caption: payload.caption,
    postedAt: payload.postedAt,
  };
}

// Analysis runs immediately — not gated on group replies. It's based on the poster's own
// caption plus, for platforms with a public oEmbed API (TikTok/YouTube/X), the linked
// post's own title/description — this covers the common case of a bare link with no
// commentary, which would otherwise always come back "neutral" for lack of any content.
async function processPayload(config: Config, sql: postgres.Sql, payload: RawSocmedPayload): Promise<void> {
  const linkContent = await fetchOEmbedContent(payload.platform, payload.url);

  let result;
  try {
    result = await analyzeSentiment(
      config.openrouterBaseUrl,
      config.openrouterApiKey,
      config.llmModel,
      payload.platform,
      payload.url,
      payload.posterName,
      payload.caption,
      linkContent,
    );
  } catch (err) {
    logger.error({ err, ingestionId: payload.ingestionId }, 'sentiment analysis failed after retries');
    await insertSocmedIntel(sql, {
      ...baseRow(payload),
      replyCount: 0,
      participants: [],
      sentiment: null,
      summary: 'Analysis failed',
      keyThemes: [],
      rawReplies: [],
      analyzedAt: null,
    });
    return;
  }

  await insertSocmedIntel(sql, {
    ...baseRow(payload),
    replyCount: 0,
    participants: [],
    sentiment: result.sentiment,
    summary: result.summary,
    keyThemes: result.key_themes,
    rawReplies: [],
    analyzedAt: new Date().toISOString(),
  });
  logger.info({ ingestionId: payload.ingestionId, sentiment: result.sentiment }, 'analyzed and stored');
}
