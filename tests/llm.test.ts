import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSentiment } from '../src/llm.js';

const originalFetch = global.fetch;

function mockFetchOnce(content: string, ok = true) {
  global.fetch = (async () =>
    ({
      ok,
      status: ok ? 200 : 500,
      json: async () => ({ choices: [{ message: { content } }] }),
      text: async () => content,
    }) as unknown as Response) as typeof fetch;
}

function mockFetchSequence(contents: string[]) {
  let call = 0;
  global.fetch = (async () => {
    const content = contents[Math.min(call, contents.length - 1)];
    call++;
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content } }] }),
      text: async () => content,
    } as unknown as Response;
  }) as typeof fetch;
}

describe('analyzeSentiment', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('parses a valid JSON response', async () => {
    mockFetchOnce(
      JSON.stringify({ sentiment: 'supportive', summary: 'Ringkasan.', key_themes: ['tema1'] }),
    );

    const result = await analyzeSentiment(
      'https://openrouter.ai/api/v1',
      'fake-key',
      'test-model',
      'facebook',
      'https://facebook.com/x',
      'poster',
      'Setuju sangat dengan projek ni!',
      null,
    );

    assert.strictEqual(result.sentiment, 'supportive');
    assert.strictEqual(result.summary, 'Ringkasan.');
    assert.deepStrictEqual(result.key_themes, ['tema1']);
  });

  test('retries once on invalid JSON then succeeds', async () => {
    mockFetchSequence([
      'not json at all',
      JSON.stringify({ sentiment: 'critical', summary: 'Kritikal.', key_themes: [] }),
    ]);

    const result = await analyzeSentiment(
      'https://openrouter.ai/api/v1',
      'fake-key',
      'test-model',
      'twitter',
      'https://x.com/x',
      'poster',
      'Tak setuju langsung dengan ni.',
      null,
    );

    assert.strictEqual(result.sentiment, 'critical');
  });

  test('throws after 3 failed attempts with invalid JSON', async () => {
    mockFetchOnce('still not json');

    await assert.rejects(() =>
      analyzeSentiment(
        'https://openrouter.ai/api/v1',
        'fake-key',
        'test-model',
        'youtube',
        'https://youtube.com/watch?v=1',
        'poster',
        'caption',
        null,
      ),
    );
  });

  test('rejects an invalid sentiment enum value and retries to a valid one', async () => {
    mockFetchSequence([
      JSON.stringify({ sentiment: 'angry', summary: 'x', key_themes: [] }),
      JSON.stringify({ sentiment: 'neutral', summary: 'Biasa sahaja.', key_themes: [] }),
    ]);

    const result = await analyzeSentiment(
      'https://openrouter.ai/api/v1',
      'fake-key',
      'test-model',
      'tiktok',
      'https://tiktok.com/@x/video/1',
      'poster',
      'Tengok video ni.',
      null,
    );

    assert.strictEqual(result.sentiment, 'neutral');
  });

  test('includes fetched link content in the prompt when provided', async () => {
    let capturedBody: { messages: Array<{ role: string; content: string }> } | undefined;
    global.fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(init?.body as string);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ sentiment: 'supportive', summary: 'x', key_themes: [] }) } }],
        }),
        text: async () => '',
      } as unknown as Response;
    }) as typeof fetch;

    await analyzeSentiment(
      'https://openrouter.ai/api/v1',
      'fake-key',
      'test-model',
      'tiktok',
      'https://vt.tiktok.com/x',
      'poster',
      '',
      'Syukur Alhamdulillah, projek jalan raya siap!',
    );

    const userMessage = capturedBody?.messages.find((m) => m.role === 'user');
    assert.ok(userMessage?.content.includes('Syukur Alhamdulillah, projek jalan raya siap!'));
    assert.ok(userMessage?.content.includes('(no message, just the link)'));
  });
});
