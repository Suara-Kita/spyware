import type { LinkMatch, Platform } from './types.js';

const URL_RE = /https?:\/\/[^\s]+/gi;

const PLATFORM_HOSTS: Array<{ platform: Platform; hosts: string[] }> = [
  { platform: 'facebook', hosts: ['facebook.com', 'fb.watch', 'fb.com'] },
  { platform: 'instagram', hosts: ['instagram.com'] },
  { platform: 'twitter', hosts: ['twitter.com', 'x.com'] },
  { platform: 'tiktok', hosts: ['tiktok.com'] },
  { platform: 'youtube', hosts: ['youtube.com', 'youtu.be'] },
  { platform: 'threads', hosts: ['threads.net', 'threads.com'] },
];

function detectPlatform(hostname: string): Platform | null {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  for (const { platform, hosts } of PLATFORM_HOSTS) {
    if (hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      return platform;
    }
  }
  return null;
}

/**
 * Scans free text for the first recognized social media link.
 * Returns null if the text has no URL, or no URL matches a tracked platform.
 */
export function findSocialMediaLink(text: string): LinkMatch | null {
  const candidates = text.match(URL_RE);
  if (!candidates) return null;

  for (const raw of candidates) {
    const trimmed = raw.replace(/[.,!?)\]}'"]+$/, '');
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      continue;
    }
    const platform = detectPlatform(url.hostname);
    if (platform) {
      return { platform, url: trimmed };
    }
  }
  return null;
}
