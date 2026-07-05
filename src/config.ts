export interface Config {
  telegramBotToken: string;
  redisHost: string;
  redisPort: number;
  redisPassword: string;
  queueSocmedIntelRaw: string;
  openrouterBaseUrl: string;
  openrouterApiKey: string;
  llmModel: string;
  databaseUrl: string;
  logLevel: string;
}

export function loadConfig(): Config {
  return {
    telegramBotToken: env('TELEGRAM_BOT_TOKEN', ''),
    redisHost: env('REDIS_HOST', 'localhost'),
    redisPort: parseInt(env('REDIS_PORT', '6380'), 10),
    redisPassword: env('REDIS_PASSWORD', 'redis'),
    queueSocmedIntelRaw: env('QUEUE_SOCMED_INTEL_RAW', 'queue:socmed_intel_raw'),
    openrouterBaseUrl: env('OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1'),
    openrouterApiKey: env('OPENROUTER_API_KEY', ''),
    llmModel: env('LLM_MODEL', 'openai/gpt-oss-120b'),
    databaseUrl: env('DATABASE_URL', ''),
    logLevel: env('LOG_LEVEL', 'info'),
  };
}

function env(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}
