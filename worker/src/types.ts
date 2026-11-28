export type LangCode = 'th' | 'en' | 'ru';

export type HistoryRange = 'day' | 'week' | 'month' | 'year' | 'custom';

export type Env = {
  GROQ_API_KEY?: string;
  APP_API_TOKEN?: string;
  GROQ_TRANSLATE_MODEL?: string;
  MAX_AUDIO_BYTES?: string;
  RATE_LIMIT_PER_MIN?: string;
  ALLOWED_ORIGINS?: string;
  DB?: D1Database;
};

export type HistoryItem = {
  id: number;
  original: string;
  translated: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  createdAt: number;
};

export type TranslateResult = {
  sourceLang: LangCode;
  translated: string;
};
