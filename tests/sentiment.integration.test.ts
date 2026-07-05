import 'dotenv/config';
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSentiment } from '../src/llm.js';
import { fetchOEmbedContent } from '../src/oembed.js';
import { loadConfig } from '../src/config.js';
import type { Platform } from '../src/types.js';

/**
 * Integration test: calls the REAL OpenRouter API (no mocking) using real,
 * live social media links so the actual sentiment/summary/key_themes output
 * can be inspected. Most scenarios analyze the poster's own caption; a few
 * also exercise the real oEmbed fetch (TikTok/YouTube/X) for a bare link with
 * no caption at all — the exact case that used to always come back "neutral"
 * before oEmbed enrichment was added. Kept separate from `npm test` (which
 * only runs fast, deterministic, mocked unit tests) — run explicitly with
 * `npm run test:sentiment`. Skips automatically if OPENROUTER_API_KEY isn't
 * configured.
 */

const config = loadConfig();
const hasApiKey = Boolean(config.openrouterApiKey);

interface Scenario {
  name: string;
  platform: Platform;
  url: string;
  posterName: string;
  caption: string;
  /** When true, fetches real oEmbed content for the URL instead of relying on caption alone. */
  useOEmbed?: boolean;
  expectedSentiment: 'supportive' | 'critical' | 'mixed' | 'neutral';
}

const scenarios: Scenario[] = [
  {
    name: 'supportive caption — completed road project (Facebook)',
    platform: 'facebook',
    url: 'https://www.facebook.com/JKR.Malaysia',
    posterName: 'Ahmad',
    caption:
      'Alhamdulillah, jalan raya kampung kita akhirnya siap dibaiki oleh JKR! Syabas kepada semua yang terlibat, sekarang senang nak ke pekan dan anak-anak sekolah pun selamat nak naik bas.',
    expectedSentiment: 'supportive',
  },
  {
    name: 'critical caption — delayed clinic construction (YouTube)',
    platform: 'youtube',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    posterName: 'Razak',
    caption:
      'Klinik kesihatan kampung kita tertangguh lagi, dah 2 tahun projek ni tak siap-siap. Memang mengecewakan, bila lagi rakyat nak dapat kemudahan asas ni? Janji politik je banyak.',
    expectedSentiment: 'critical',
  },
  {
    name: 'mixed caption — toll rate policy announcement (X/Twitter)',
    platform: 'twitter',
    url: 'https://x.com/anwaribrahim',
    posterName: 'Halim',
    caption:
      'Kerajaan umum semakan kadar tol lebuhraya utama tahun depan. Kalau untuk naik taraf jalan dan selamatkan pekerja okay jugak, tapi kalau just nak tampung kos, memang membebankan rakyat yang dah struggle dengan kos sara hidup.',
    expectedSentiment: 'mixed',
  },
  {
    name: 'supportive caption — new community park opening (Instagram)',
    platform: 'instagram',
    url: 'https://www.instagram.com/anwaribrahim/',
    posterName: 'Yasmin',
    caption:
      'Taman komuniti baru kita rasmi dibuka hari ini! Ada gelanggang futsal dan taman permainan kanak-kanak — inisiatif yang sangat bagus untuk komuniti kita, terima kasih kepada semua yang terlibat.',
    expectedSentiment: 'supportive',
  },
  {
    name: 'neutral caption — registration deadline reminder (Instagram)',
    platform: 'instagram',
    url: 'https://www.instagram.com/anwaribrahim/',
    posterName: 'Pejabat Daerah',
    caption: 'Peringatan: tarikh akhir pendaftaran bantuan pendidikan ialah 31 Julai. Sila lengkapkan borang di pejabat daerah.',
    expectedSentiment: 'neutral',
  },
  {
    name: 'critical caption — recurring flash flood (TikTok)',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@bernamaofficial',
    posterName: 'Dinesh',
    caption:
      'Banjir kilat lagi kat kawasan kita malam tadi, ni dah kali ketiga bulan ni. Longkang tak pernah dibersihkan, kerajaan tempatan kena buat sesuatu sebelum ada nyawa terkorban!',
    expectedSentiment: 'critical',
  },
  {
    name: 'mixed caption — new food truck fair announcement (TikTok)',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@dnimalaysia',
    posterName: 'Aina',
    caption:
      'Pesta food truck akan diadakan setiap hujung minggu di padang kampung mulai bulan depan! Bagus untuk ekonomi peniaga kecil, tapi risau jugak pasal bunyi bising dan parking yang mungkin tak cukup.',
    expectedSentiment: 'mixed',
  },
  {
    name: 'supportive caption — free health screening event (Threads)',
    platform: 'threads',
    url: 'https://www.threads.net/@zuck',
    posterName: 'Klinik Kesihatan Daerah',
    caption:
      'Program saringan kesihatan percuma untuk warga emas akan diadakan hujung minggu ini di dewan komuniti. Alhamdulillah, inisiatif yang sangat membantu golongan warga emas kita.',
    expectedSentiment: 'supportive',
  },
  {
    name: 'critical caption — public bus fare hike (Threads)',
    platform: 'threads',
    url: 'https://www.threads.net/@anwaribrahim',
    posterName: 'Farid',
    caption:
      'Tambang bas awam kawasan kita naik mulai bulan depan mengikut pengumuman rasmi. Memang tak adil, kualiti perkhidmatan tak improve pun tapi tambang naik. Kerajaan patut fikir semula.',
    expectedSentiment: 'critical',
  },
  {
    name: 'mixed caption — proposed development at town hall meeting (YouTube short link)',
    platform: 'youtube',
    url: 'https://youtu.be/dQw4w9WgXcQ',
    posterName: 'Wan',
    caption:
      'Rakaman penuh sesi town hall malam tadi pasal cadangan pembangunan kondominium baru di kawasan kita. Saya sokong kalau boleh bawa peluang kerja, tapi risau jugak pasal kesesakan trafik dan tekanan pada infrastruktur sedia ada.',
    expectedSentiment: 'mixed',
  },
  {
    name: 'bare TikTok link, no caption — sentiment from real oEmbed content (BN Johor campaign video)',
    platform: 'tiktok',
    url: 'https://vt.tiktok.com/ZSCbeDjqo/',
    posterName: 'Anon',
    caption: '',
    useOEmbed: true,
    expectedSentiment: 'supportive',
  },
  {
    name: 'bare YouTube link, no caption — sentiment from real oEmbed content',
    platform: 'youtube',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    posterName: 'Anon',
    caption: '',
    useOEmbed: true,
    expectedSentiment: 'neutral',
  },
];

describe('analyzeSentiment (real OpenRouter API)', { skip: !hasApiKey && 'OPENROUTER_API_KEY not set' }, () => {
  before(() => {
    console.log(`\nUsing model: ${config.llmModel} via ${config.openrouterBaseUrl}\n`);
  });

  for (const scenario of scenarios) {
    test(scenario.name, async () => {
      const linkContent = scenario.useOEmbed ? await fetchOEmbedContent(scenario.platform, scenario.url) : null;

      const result = await analyzeSentiment(
        config.openrouterBaseUrl,
        config.openrouterApiKey,
        config.llmModel,
        scenario.platform,
        scenario.url,
        scenario.posterName,
        scenario.caption,
        linkContent,
      );

      console.log('─'.repeat(70));
      console.log(`Scenario:   ${scenario.name}`);
      console.log(`Platform:   ${scenario.platform}`);
      console.log(`URL:        ${scenario.url}`);
      console.log(`Caption:    ${scenario.caption || '(none)'}`);
      if (scenario.useOEmbed) {
        console.log(`Link content (oEmbed): ${linkContent ?? '(fetch returned nothing)'}`);
      }
      console.log(`→ Sentiment: ${result.sentiment} (expected roughly: ${scenario.expectedSentiment})`);
      console.log(`→ Summary:   ${result.summary}`);
      console.log(`→ Themes:    ${result.key_themes.join(', ')}`);
      if (result.sentiment !== scenario.expectedSentiment) {
        console.log(`  (note: LLM classification differs from the expected label — sentiment is subjective, not a hard failure)`);
      }

      assert.ok(
        ['supportive', 'critical', 'mixed', 'neutral'].includes(result.sentiment),
        `sentiment "${result.sentiment}" is not a recognized value`,
      );
      assert.ok(result.summary.length > 0, 'summary must not be empty');
      assert.ok(Array.isArray(result.key_themes), 'key_themes must be an array');
    });
  }
});
