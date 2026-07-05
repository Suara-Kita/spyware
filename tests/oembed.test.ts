import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fetchOEmbedContent } from '../src/oembed.js';

const originalFetch = global.fetch;

function mockFetchJson(body: unknown, ok = true) {
  global.fetch = (async () =>
    ({
      ok,
      status: ok ? 200 : 404,
      json: async () => body,
    }) as unknown as Response) as typeof fetch;
}

function mockFetchReject() {
  global.fetch = (async () => {
    throw new Error('network error');
  }) as typeof fetch;
}

describe('fetchOEmbedContent', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('extracts TikTok video title/description', async () => {
    mockFetchJson({ title: 'Video pasal projek jalan raya baru di kampung kita' });
    const result = await fetchOEmbedContent('tiktok', 'https://vt.tiktok.com/x');
    assert.strictEqual(result, 'Video pasal projek jalan raya baru di kampung kita');
  });

  test('returns null for TikTok when title is empty', async () => {
    mockFetchJson({ title: '' });
    const result = await fetchOEmbedContent('tiktok', 'https://vt.tiktok.com/x');
    assert.strictEqual(result, null);
  });

  test('combines YouTube title and author', async () => {
    mockFetchJson({ title: 'Rasmi Projek Jambatan Baru', author_name: 'Kerajaan Negeri' });
    const result = await fetchOEmbedContent('youtube', 'https://youtube.com/watch?v=x');
    assert.strictEqual(result, 'Rasmi Projek Jambatan Baru — Kerajaan Negeri');
  });

  test('returns just the title when YouTube has no author', async () => {
    mockFetchJson({ title: 'Rasmi Projek Jambatan Baru' });
    const result = await fetchOEmbedContent('youtube', 'https://youtube.com/watch?v=x');
    assert.strictEqual(result, 'Rasmi Projek Jambatan Baru');
  });

  test('extracts and strips HTML from Twitter/X oEmbed', async () => {
    mockFetchJson({
      html:
        '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Great news for our community! &amp; more to come.</p>&mdash; Author (@handle)</blockquote>',
    });
    const result = await fetchOEmbedContent('twitter', 'https://x.com/x/status/1');
    assert.strictEqual(result, 'Great news for our community! & more to come.');
  });

  test('returns null for Twitter when html field is missing', async () => {
    mockFetchJson({});
    const result = await fetchOEmbedContent('twitter', 'https://x.com/x/status/1');
    assert.strictEqual(result, null);
  });

  test('returns null immediately for facebook without any network call (no public API)', async () => {
    let called = false;
    global.fetch = (async () => {
      called = true;
      return { ok: true, json: async () => ({}) } as unknown as Response;
    }) as typeof fetch;

    const result = await fetchOEmbedContent('facebook', 'https://facebook.com/x');
    assert.strictEqual(result, null);
    assert.strictEqual(called, false, 'should not attempt a network call for facebook');
  });

  test('returns null immediately for instagram (no public API)', async () => {
    const result = await fetchOEmbedContent('instagram', 'https://instagram.com/x');
    assert.strictEqual(result, null);
  });

  test('returns null immediately for threads (no public API)', async () => {
    const result = await fetchOEmbedContent('threads', 'https://threads.net/x');
    assert.strictEqual(result, null);
  });

  test('returns null on network failure instead of throwing', async () => {
    mockFetchReject();
    const result = await fetchOEmbedContent('tiktok', 'https://vt.tiktok.com/x');
    assert.strictEqual(result, null);
  });

  test('returns null on non-ok HTTP response', async () => {
    mockFetchJson({ title: 'should be ignored' }, false);
    const result = await fetchOEmbedContent('youtube', 'https://youtube.com/watch?v=x');
    assert.strictEqual(result, null);
  });
});
