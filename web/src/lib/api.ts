import { z } from 'zod';
import type { PhraseCategory, QuickPhrase } from './phrases';
import type { AppSettings } from './storage';
import type { HistoryItem, HistoryRange, LangCode } from './utils';

export type TranslateResponse = {
  id: number | null;
  text: string;
  translated: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  createdAt?: number;
  silent?: boolean;
};

export type HistoryResponse = {
  dbEnabled: boolean;
  items: HistoryItem[];
  total: number;
  from: number;
  to: number;
};

export type HealthResponse = {
  ok: boolean;
  service: string;
  dbBound: boolean;
  timestamp: number;
};

export type UsageResponse = {
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  dailyResetAt: number;
  resetHint: string | null;
  liveQuotaAvailable: boolean;
};

const textInputSchema = z
  .string()
  .trim()
  .min(1, 'กรุณากรอกข้อความที่ต้องการแปล')
  .max(2000, 'ข้อความยาวเกิน 2,000 ตัวอักษร');

function assertValidBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('ที่อยู่หลังบ้าน (API URL) ไม่ถูกต้อง');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('API URL ต้องขึ้นต้นด้วย https:// หรือ http://');
  }
  return trimmed;
}

async function parseJsonOrError<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-json response
  }
  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `หลังบ้านตอบกลับผิดพลาด (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function checkHealth(apiBaseUrl: string): Promise<HealthResponse> {
  const base = assertValidBaseUrl(apiBaseUrl);
  const res = await fetch(`${base}/api/health`, {
    method: 'GET',
    signal: AbortSignal.timeout(8000),
  });
  return parseJsonOrError<HealthResponse>(res);
}

export async function fetchUsage(settings: AppSettings): Promise<UsageResponse> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  if (!settings.appToken.trim()) {
    throw new Error('กรุณากรอกรหัสเข้าใช้งานร้านก่อนดูการใช้งาน');
  }
  const res = await fetch(`${base}/api/usage`, {
    method: 'GET',
    headers: {
      'X-App-Token': settings.appToken.trim(),
    },
    signal: AbortSignal.timeout(8000),
  });
  return parseJsonOrError<UsageResponse>(res);
}

export async function translateText(
  settings: AppSettings,
  rawText: string,
  targetLanguage: LangCode,
  saveHistory = true,
): Promise<TranslateResponse> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  const parsed = textInputSchema.safeParse(rawText);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'ข้อความไม่ถูกต้อง');
  }
  if (!settings.appToken.trim()) {
    throw new Error('กรุณากรอกรหัสเข้าใช้งานร้านในหน้าตั้งค่าก่อนเริ่มใช้งาน');
  }

  const res = await fetch(`${base}/api/translate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Token': settings.appToken.trim(),
    },
    body: JSON.stringify({
      text: parsed.data,
      targetLanguage,
      saveHistory,
    }),
    signal: AbortSignal.timeout(18000),
  });
  return parseJsonOrError<TranslateResponse>(res);
}

export async function sendAudioChunk(
  settings: AppSettings,
  wavBlob: Blob,
  targetLanguage: LangCode,
  context?: { previousText?: string; previousSourceLang?: LangCode | '' },
): Promise<TranslateResponse> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  if (!settings.appToken.trim()) {
    throw new Error('กรุณากรอกรหัสเข้าใช้งานร้านในหน้าตั้งค่าก่อนเริ่มใช้งาน');
  }
  if (wavBlob.size === 0) {
    return { id: null, text: '', translated: '', sourceLang: 'en', targetLang: targetLanguage, silent: true };
  }
  if (wavBlob.size > 1_000_000) {
    throw new Error('ไฟล์เสียงใหญ่เกินกำหนด');
  }

  const form = new FormData();
  form.append('audio', wavBlob, 'chunk.wav');
  form.append('targetLanguage', targetLanguage);
  if (context?.previousText?.trim()) {
    form.append('previousText', context.previousText.trim());
  }
  if (context?.previousSourceLang) {
    form.append('previousSourceLang', context.previousSourceLang);
  }

  const res = await fetch(`${base}/api/talk`, {
    method: 'POST',
    headers: {
      'X-App-Token': settings.appToken.trim(),
    },
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  return parseJsonOrError<TranslateResponse>(res);
}

export async function fetchHistory(
  settings: AppSettings,
  params: {
    range: HistoryRange;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  },
): Promise<HistoryResponse> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  if (!settings.appToken.trim()) {
    throw new Error('กรุณากรอกรหัสเข้าใช้งานร้านในหน้าตั้งค่าก่อนดูประวัติ');
  }

  if (params.range === 'custom') {
    if (!params.from || !params.to) {
      throw new Error('กรุณาเลือกวันและเวลาเริ่มต้นและสิ้นสุด');
    }
    if (params.from > params.to) {
      throw new Error('วันเวลาเริ่มต้นต้องไม่มากกว่าวันเวลาสิ้นสุด');
    }
  }

  const qs = new URLSearchParams({
    range: params.range,
    limit: String(params.limit ?? 100),
    offset: String(params.offset ?? 0),
    tzOffsetMinutes: String(new Date().getTimezoneOffset()),
  });
  if (params.range === 'custom' && params.from && params.to) {
    qs.set('from', params.from);
    qs.set('to', params.to);
  }

  const res = await fetch(`${base}/api/history?${qs.toString()}`, {
    method: 'GET',
    headers: {
      'X-App-Token': settings.appToken.trim(),
    },
    signal: AbortSignal.timeout(12000),
  });
  return parseJsonOrError<HistoryResponse>(res);
}

export async function deleteHistoryRemote(
  settings: AppSettings,
  opts: { id?: number; all?: boolean },
): Promise<{ dbEnabled: boolean; deleted: number }> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  if (!settings.appToken.trim()) {
    throw new Error('กรุณากรอกรหัสเข้าใช้งานร้านก่อนลบประวัติ');
  }
  const qs = new URLSearchParams();
  if (typeof opts.id === 'number') qs.set('id', String(opts.id));
  else if (opts.all) qs.set('all', 'true');

  const res = await fetch(`${base}/api/history?${qs.toString()}`, {
    method: 'DELETE',
    headers: {
      'X-App-Token': settings.appToken.trim(),
    },
    signal: AbortSignal.timeout(10000),
  });
  return parseJsonOrError<{ dbEnabled: boolean; deleted: number }>(res);
}

export async function fetchCustomPhrasesRemote(settings: AppSettings): Promise<{
  dbEnabled: boolean;
  categories: PhraseCategory[];
  phrases: QuickPhrase[];
}> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  if (!settings.appToken.trim()) {
    return { dbEnabled: false, categories: [], phrases: [] };
  }
  const res = await fetch(`${base}/api/phrases`, {
    method: 'GET',
    headers: { 'X-App-Token': settings.appToken.trim() },
    signal: AbortSignal.timeout(10000),
  });
  return parseJsonOrError<{
    dbEnabled: boolean;
    categories: PhraseCategory[];
    phrases: QuickPhrase[];
  }>(res);
}

export async function createCategoryRemote(
  settings: AppSettings,
  name: string,
): Promise<PhraseCategory> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  const res = await fetch(`${base}/api/categories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Token': settings.appToken.trim(),
    },
    body: JSON.stringify({ name }),
    signal: AbortSignal.timeout(10000),
  });
  return parseJsonOrError<PhraseCategory>(res);
}

export async function deleteCategoryRemote(
  settings: AppSettings,
  id: string,
): Promise<void> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  const res = await fetch(`${base}/api/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-App-Token': settings.appToken.trim() },
    signal: AbortSignal.timeout(10000),
  });
  await parseJsonOrError(res);
}

export async function createPhraseRemote(
  settings: AppSettings,
  phrase: Omit<QuickPhrase, 'id' | 'custom'>,
): Promise<QuickPhrase> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  const res = await fetch(`${base}/api/phrases`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Token': settings.appToken.trim(),
    },
    body: JSON.stringify({
      categoryId: phrase.categoryId,
      th: phrase.th,
      en: phrase.en,
      ru: phrase.ru,
    }),
    signal: AbortSignal.timeout(10000),
  });
  return parseJsonOrError<QuickPhrase>(res);
}

export async function deletePhraseRemote(
  settings: AppSettings,
  id: string,
): Promise<void> {
  const base = assertValidBaseUrl(settings.apiBaseUrl);
  const res = await fetch(`${base}/api/phrases/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-App-Token': settings.appToken.trim() },
    signal: AbortSignal.timeout(10000),
  });
  await parseJsonOrError(res);
}
