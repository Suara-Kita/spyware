import { Telegraf } from 'telegraf';
import type Redis from 'ioredis';
import pino from 'pino';
import { v4 as uuidv4 } from 'uuid';
import type { Config } from './config.js';
import { findSocialMediaLink } from './linkDetector.js';
import type { RawSocmedPayload } from './types.js';

const logger = pino({ name: 'bot' });

export function createBot(config: Config, redis: Redis): Telegraf {
  const bot = new Telegraf(config.telegramBotToken);

  bot.on('text', async (ctx) => {
    try {
      const text = ctx.message.text;
      if (!text || text.startsWith('/')) return;
      if (ctx.from?.is_bot) return;

      const match = findSocialMediaLink(text);
      if (!match) return; // only links matter now — plain chat is never analyzed

      const payload: RawSocmedPayload = {
        ingestionId: uuidv4(),
        chatId: String(ctx.chat.id),
        messageId: String(ctx.message.message_id),
        platform: match.platform,
        url: match.url,
        posterId: String(ctx.from?.id ?? 'unknown'),
        posterName: ctx.from?.username ?? ctx.from?.first_name ?? 'unknown',
        caption: text,
        postedAt: new Date().toISOString(),
      };

      await redis.lpush(config.queueSocmedIntelRaw, JSON.stringify(payload));
      logger.info(
        { chatId: payload.chatId, platform: match.platform, url: match.url },
        'queued social media link for immediate analysis',
      );
    } catch (err) {
      logger.error({ err }, 'error handling text message');
    }
  });

  return bot;
}
