export type Platform = 'facebook' | 'instagram' | 'twitter' | 'tiktok' | 'youtube' | 'threads';

export type Sentiment = 'supportive' | 'critical' | 'mixed' | 'neutral';

export interface LinkMatch {
  platform: Platform;
  url: string;
}

export interface RawSocmedPayload {
  ingestionId: string;
  chatId: string;
  messageId: string;
  platform: Platform;
  url: string;
  posterId: string;
  posterName: string;
  caption: string;
  postedAt: string;
}

export interface SentimentResult {
  sentiment: Sentiment;
  summary: string;
  key_themes: string[];
}
