import postgres from 'postgres';
import type { Platform, Sentiment } from './types.js';

export function createDb(databaseUrl: string) {
  return postgres(databaseUrl);
}

export interface SocmedIntelRow {
  ingestionId: string;
  chatId: string;
  messageId: string;
  platform: Platform;
  url: string;
  posterId: string;
  posterName: string;
  caption: string;
  replyCount: number;
  participants: string[];
  sentiment: Sentiment | null;
  summary: string | null;
  keyThemes: string[];
  rawReplies: unknown[];
  postedAt: string;
  analyzedAt: string | null;
}

export async function insertSocmedIntel(sql: postgres.Sql, row: SocmedIntelRow): Promise<void> {
  await sql`
    INSERT INTO socmed_intel (
      ingestion_id, chat_id, message_id, platform, url,
      poster_identifier, poster_display_name, caption,
      reply_count, participants, sentiment, summary, key_themes,
      raw_replies, posted_at, analyzed_at
    ) VALUES (
      ${row.ingestionId}, ${row.chatId}, ${row.messageId}, ${row.platform}, ${row.url},
      ${row.posterId}, ${row.posterName}, ${row.caption},
      ${row.replyCount}, ${row.participants}, ${row.sentiment}, ${row.summary}, ${row.keyThemes},
      ${sql.json(row.rawReplies as postgres.JSONValue)}, ${row.postedAt}, ${row.analyzedAt}
    )
    ON CONFLICT (ingestion_id) DO NOTHING
  `;
}
