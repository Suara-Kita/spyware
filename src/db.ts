import postgres from 'postgres';
import type { Platform, Sentiment } from './types.js';

export function createDb(databaseUrl: string) {
  return postgres(databaseUrl);
}

export interface SocmedInteractionRow {
  ingestionId: string;
  chatId: string;
  messageId: string;
  platform: Platform;
  url: string;
  posterId: string;
  posterName: string;
  caption: string;
  sentiment: Sentiment | null;
  summary: string | null;
  keyThemes: string[];
  postedAt: string;
  analyzedAt: string | null;
}

// Reuses the shared `interactions` table (same one main-engine-processor writes voter
// issues into) instead of a bespoke socmed_intel table, so pinning/Marked Feed works for
// free via the existing `marked` column and /api/v1/issues/[id]/mark endpoint. Fields with
// no direct column equivalent (platform, url, poster info) live in context_anchor JSONB.
// status='socmed' is a dedicated value (see main-engine-processor/postgres/init.sql) so
// these rows never match the voter-issue triage filters (pending/approved/dispatched) used
// by the main feed, metrics, and breakdown queries.
export async function insertSocmedInteraction(sql: postgres.Sql, row: SocmedInteractionRow): Promise<void> {
  await sql`
    INSERT INTO interactions (
      ingestion_id, source_channel, raw_text, content_type, media_attachments,
      context_anchor, sub_categories, cleaned_summary, voter_sentiment,
      raw_language, status, ingested_at, processed_at
    ) VALUES (
      ${row.ingestionId}, 'socmed_intel', ${row.caption}, 'social_link', ${sql.array([row.url])},
      ${sql.json({
        platform: row.platform,
        url: row.url,
        chat_id: row.chatId,
        message_id: row.messageId,
        poster_identifier: row.posterId,
        poster_display_name: row.posterName,
      })},
      ${sql.array(row.keyThemes)}, ${row.summary}, ${row.sentiment},
      'other', 'socmed', ${row.postedAt}, ${row.analyzedAt}
    )
    ON CONFLICT (ingestion_id) DO NOTHING
  `;
}
