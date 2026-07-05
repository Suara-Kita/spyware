CREATE TABLE IF NOT EXISTS socmed_intel (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ingestion_id UUID NOT NULL UNIQUE,
    chat_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('facebook','instagram','twitter','tiktok','youtube','threads')),
    url TEXT NOT NULL,
    poster_identifier TEXT,
    poster_display_name TEXT,
    caption TEXT,
    reply_count INT NOT NULL DEFAULT 0,
    participants TEXT[] NOT NULL DEFAULT '{}',
    sentiment TEXT CHECK (sentiment IN ('supportive','critical','mixed','neutral','no_reaction')),
    summary TEXT,
    key_themes TEXT[] NOT NULL DEFAULT '{}',
    raw_replies JSONB NOT NULL DEFAULT '[]',
    posted_at TIMESTAMPTZ NOT NULL,
    analyzed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_socmed_intel_created_at ON socmed_intel (created_at DESC);
