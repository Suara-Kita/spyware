import pino from 'pino';
import type { Platform } from './types.js';

const logger = pino({ name: 'oembed' });

const TIMEOUT_MS = 5000;

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; intel-onn-socmed/1.0)' },
    });
    if (!res.ok) throw new Error(`oEmbed request failed: ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchTikTok(url: string): Promise<string | null> {
  const data = (await fetchJson(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`)) as { title?: unknown };
  return typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
}

async function fetchYouTube(url: string): Promise<string | null> {
  const data = (await fetchJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`)) as {
    title?: unknown;
    author_name?: unknown;
  };
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
  if (!title) return null;
  return author ? `${title} — ${author}` : title;
}

async function fetchTwitter(url: string): Promise<string | null> {
  const data = (await fetchJson(`https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`)) as { html?: unknown };
  if (typeof data.html !== 'string') return null;
  const match = data.html.match(/<p[^>]*>([\s\S]*?)<\/p>/);
  if (!match) return null;
  const text = stripHtml(match[1]);
  return text || null;
}

/**
 * Best-effort fetch of the actual linked post's own content via each platform's public
 * oEmbed API — no auth needed for TikTok/YouTube/X. Facebook/Instagram/Threads require a
 * Meta Graph API app + access token this service doesn't have, so they're skipped
 * entirely (no network call). Any failure (network, timeout, unexpected shape) is
 * swallowed and returns null — this must never block or fail the caller's pipeline;
 * the caller falls back to analyzing just the poster's Telegram caption.
 */
export async function fetchOEmbedContent(platform: Platform, url: string): Promise<string | null> {
  try {
    switch (platform) {
      case 'tiktok':
        return await fetchTikTok(url);
      case 'youtube':
        return await fetchYouTube(url);
      case 'twitter':
        return await fetchTwitter(url);
      default:
        return null;
    }
  } catch (err) {
    logger.warn({ err, platform, url }, 'oEmbed fetch failed, falling back to caption only');
    return null;
  }
}
