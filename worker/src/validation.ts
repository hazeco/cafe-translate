import { z } from 'zod';
import type { LangCode } from './types';

export const LANG_CODES = ['th', 'en', 'ru'] as const;

export const langCodeSchema = z.enum(LANG_CODES);

export const translateRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกข้อความที่ต้องการแปล')
    .max(2000, 'ข้อความยาวเกิน 2,000 ตัวอักษร'),
  targetLanguage: langCodeSchema.default('en'),
  saveHistory: z.boolean().optional().default(true),
});

export const historyQuerySchema = z
  .object({
    range: z.enum(['day', 'week', 'month', 'year', 'custom']).default('day'),
    from: z.string().optional(),
    to: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
    tzOffsetMinutes: z.coerce.number().int().min(-840).max(840).default(-420),
  })
  .superRefine((val, ctx) => {
    if (val.range === 'custom') {
      if (!val.from || !val.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'กรุณาระบุวันที่เริ่มต้นและวันที่สิ้นสุด',
          path: ['from'],
        });
        return;
      }
      const fromMs = parseDateBound(val.from, false, val.tzOffsetMinutes);
      const toMs = parseDateBound(val.to, true, val.tzOffsetMinutes);
      if (fromMs === null || toMs === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'รูปแบบวันที่ไม่ถูกต้อง (ใช้ YYYY-MM-DD หรือ timestamp)',
          path: ['from'],
        });
        return;
      }
      if (fromMs > toMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด',
          path: ['from'],
        });
      }
    }
  });

export const deleteHistoryQuerySchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  all: z.enum(['true', 'false']).optional(),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกชื่อหมวดหมู่')
    .max(40, 'ชื่อหมวดหมู่ยาวเกิน 40 ตัวอักษร'),
});

export const createPhraseSchema = z.object({
  categoryId: z
    .string()
    .trim()
    .min(1, 'กรุณาเลือกหมวดหมู่')
    .max(64, 'รหัสหมวดหมู่ไม่ถูกต้อง'),
  th: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกข้อความภาษาไทย')
    .max(200, 'ข้อความภาษาไทยยาวเกิน 200 ตัวอักษร'),
  en: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกคำแปลภาษาอังกฤษ')
    .max(250, 'คำแปลภาษาอังกฤษยาวเกิน 250 ตัวอักษร'),
  ru: z
    .string()
    .trim()
    .min(1, 'กรุณากรอกคำแปลภาษารัสเซีย')
    .max(250, 'คำแปลภาษารัสเซียยาวเกิน 250 ตัวอักษร'),
});

export const safeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'รหัสรายการไม่ถูกต้อง');

export const geminiOutputSchema = z.object({
  sourceLang: z.string().default('en'),
  translated: z.string().default(''),
});

export function normLang(value: string): LangCode {
  const v = value.trim().toLowerCase();
  if (v === 'th' || v === 'thai' || v === 'ไทย') return 'th';
  if (v === 'ru' || v === 'russian' || v === 'รัสเซีย') return 'ru';
  return 'en';
}

export function langNameThai(code: LangCode): string {
  if (code === 'th') return 'ไทย';
  if (code === 'ru') return 'รัสเซีย';
  return 'อังกฤษ';
}

export function parseDateBound(
  raw: string,
  endOfDay: boolean,
  tzOffsetMinutes: number,
): number | null {
  const trimmed = raw.trim();
  if (/^\d{13}$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }

  // รองรับทั้ง YYYY-MM-DD และ YYYY-MM-DDTHH:mm (สำหรับกรองเจาะจงเวลา)
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hasTime = match[4] !== undefined && match[5] !== undefined;
  const hour = hasTime ? Number(match[4]) : endOfDay ? 23 : 0;
  const minute = hasTime ? Number(match[5]) : endOfDay ? 59 : 0;
  const second = hasTime ? (endOfDay ? 59 : 0) : endOfDay ? 59 : 0;
  const ms = hasTime ? (endOfDay ? 999 : 0) : endOfDay ? 999 : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  // Date.getTimezoneOffset() convention: UTC+7 is -420 minutes
  const utcBase = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcBase + tzOffsetMinutes * 60_000;
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/mpeg',
]);

export function validateAudioBuffer(
  bytes: Uint8Array,
  mime: string,
  maxBytes: number,
): { ok: true; normalizedMime: string } | { ok: false; error: string; status: 400 | 413 | 415 } {
  if (bytes.length === 0) {
    return { ok: false, error: 'ไฟล์เสียงว่างเปล่า', status: 400 };
  }
  if (bytes.length > maxBytes) {
    return {
      ok: false,
      error: `ไฟล์เสียงใหญ่เกินกำหนด (สูงสุด ${Math.floor(maxBytes / 1000)} KB)`,
      status: 413,
    };
  }

  const baseMime = mime.split(';')[0]?.trim().toLowerCase() || 'audio/wav';
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    return { ok: false, error: 'รองรับเฉพาะไฟล์เสียง WAV, WebM, MP4, OGG หรือ MP3', status: 415 };
  }

  if (!hasValidAudioSignature(bytes, baseMime)) {
    return { ok: false, error: 'รูปแบบข้อมูลไฟล์เสียงไม่ถูกต้อง', status: 415 };
  }

  return { ok: true, normalizedMime: baseMime };
}

function hasValidAudioSignature(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  const b0 = bytes[0] ?? 0;
  const b1 = bytes[1] ?? 0;
  const b2 = bytes[2] ?? 0;
  const b3 = bytes[3] ?? 0;

  // WAV: RIFF....WAVE
  if (mime === 'audio/wav' || mime === 'audio/wave' || mime === 'audio/x-wav') {
    return (
      b0 === 0x52 &&
      b1 === 0x49 &&
      b2 === 0x46 &&
      b3 === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x41 &&
      bytes[10] === 0x56 &&
      bytes[11] === 0x45
    );
  }
  // WebM / Matroska: 1A 45 DF A3
  if (mime === 'audio/webm') {
    return b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3;
  }
  // OGG: OggS
  if (mime === 'audio/ogg') {
    return b0 === 0x4f && b1 === 0x67 && b2 === 0x67 && b3 === 0x53;
  }
  // MP4 / M4A: ....ftyp
  if (mime === 'audio/mp4' || mime === 'audio/m4a' || mime === 'audio/x-m4a') {
    return (
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    );
  }
  // MP3: ID3 or frame sync 0xFF 0xE0+
  if (mime === 'audio/mpeg') {
    const isId3 = b0 === 0x49 && b1 === 0x44 && b2 === 0x33;
    const isSync = b0 === 0xff && (b1 & 0xe0) === 0xe0;
    return isId3 || isSync;
  }
  return false;
}
