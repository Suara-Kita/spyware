import pino from 'pino';
import type { Platform, SentimentResult } from './types.js';

const logger = pino({ name: 'llm' });

const SYSTEM_PROMPT = `You are analyzing a message shared in a Malaysian political constituency's Telegram group. A group member shared a social media link, along with their own message/caption (if any).

You may also be given the actual content of the linked post itself (its title/description), fetched automatically from the platform — this is NOT written by the poster, it is the original post's own content.

Your job is to classify the overall sentiment being conveyed and summarize it:
- If the poster wrote their own commentary/opinion, prioritize the sentiment THEY expressed.
- If the poster shared the link with no commentary of their own, base the sentiment on the tone of the linked content itself, when it was fetched.
- If neither is available (a bare link, and no content could be fetched), sentiment is "neutral".

Output JSON with exactly these fields:
{
  "sentiment": "supportive" or "critical" or "mixed" or "neutral",
  "summary": "1-3 sentence summary of what's being shared and its tone, in formal Bahasa Melayu",
  "key_themes": ["short phrase", "short phrase", ...]
}

Rules:
- "supportive": expresses agreement, praise, or positive framing.
- "critical": expresses disagreement, complaint, or negative framing.
- "mixed": expresses both positive and negative framing.
- "neutral": states facts with no clear opinion, or there is no content to assess.
- key_themes should be short phrases (2-5 words each), max 5 items, capturing what's actually being shared.
- summary must always be in formal Bahasa Melayu regardless of the original language.`;

interface OpenRouterChoice {
  message: {
    content: string;
  };
}

interface OpenRouterResponse {
  choices: OpenRouterChoice[];
}

function buildUserPrompt(
  platform: Platform,
  url: string,
  posterName: string,
  caption: string,
  linkContent: string | null,
): string {
  const lines = [
    `Platform: ${platform}`,
    `Link: ${url}`,
    `Posted by: ${posterName}`,
    `Poster's own message: ${caption.trim() || '(no message, just the link)'}`,
  ];
  if (linkContent) {
    lines.push(`Content of the linked post (fetched automatically, not written by the poster): ${linkContent}`);
  }
  return lines.join('\n');
}

export async function analyzeSentiment(
  baseUrl: string,
  apiKey: string,
  model: string,
  platform: Platform,
  url: string,
  posterName: string,
  caption: string,
  linkContent: string | null,
): Promise<SentimentResult> {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(platform, url, posterName, caption, linkContent) },
  ];

  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        if (attempt < 2) continue;
        throw new Error(`LLM request failed (${response.status}): ${text}`);
      }

      const data = (await response.json()) as OpenRouterResponse;
      const content = data.choices[0]?.message?.content;
      if (!content) {
        if (attempt < 2) continue;
        throw new Error('LLM returned no content');
      }

      let parsed: Partial<SentimentResult>;
      try {
        parsed = JSON.parse(content) as Partial<SentimentResult>;
      } catch {
        if (attempt < 2) {
          messages.push({ role: 'assistant', content });
          messages.push({
            role: 'user',
            content: `Response was not valid JSON: ${content.slice(0, 100)}. Respond with ONLY valid JSON matching the requested schema.`,
          });
          continue;
        }
        throw new Error('LLM returned invalid JSON on final attempt');
      }

      const validSentiments = ['supportive', 'critical', 'mixed', 'neutral'];
      const missing: string[] = [];
      if (!parsed.sentiment || !validSentiments.includes(parsed.sentiment)) missing.push('sentiment');
      if (!parsed.summary) missing.push('summary');
      if (!Array.isArray(parsed.key_themes)) missing.push('key_themes');

      if (missing.length > 0) {
        if (attempt < 2) {
          messages.push({ role: 'assistant', content });
          messages.push({
            role: 'user',
            content: `Response is missing or has invalid fields: ${missing.join(', ')}. Provide a complete response with all fields.`,
          });
          continue;
        }
        throw new Error(`LLM response missing fields on final attempt: ${missing.join(', ')}`);
      }

      return parsed as SentimentResult;
    } catch (e) {
      if (attempt < 2) continue;
      throw e;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error('LLM sentiment analysis failed after retries');
}
