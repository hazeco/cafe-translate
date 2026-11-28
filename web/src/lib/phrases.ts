import { z } from 'zod';
import type { LangCode } from './utils';

export type PhraseCategory = {
  id: string;
  name: string;
  custom?: boolean;
};

export type QuickPhrase = {
  id: string;
  categoryId: string;
  th: string;
  en: string;
  ru: string;
  pinned?: boolean;
  custom?: boolean;
};

// แคชในเครื่องของข้อมูลที่ดึงมาจาก D1 (ไม่มีข้อมูล hardcode ในฝั่งหน้าบ้านแล้ว)
const CACHED_PHRASES_KEY = 'cafe_translate_phrases_cache_v3';
const CACHED_CATEGORIES_KEY = 'cafe_translate_categories_cache_v3';

export const customCategorySchema = z
  .string()
  .trim()
  .min(1, 'กรุณากรอกชื่อหมวดหมู่')
  .max(40, 'ชื่อหมวดหมู่ยาวเกิน 40 ตัวอักษร');

export const customPhraseSchema = z.object({
  categoryId: z.string().trim().min(1, 'กรุณาเลือกหมวดหมู่'),
  th: z.string().trim().min(1, 'กรุณากรอกข้อความภาษาไทย').max(200, 'ข้อความยาวเกิน 200 ตัวอักษร'),
  en: z.string().trim().min(1, 'กรุณากรอกคำแปลภาษาอังกฤษ').max(250, 'คำแปลยาวเกิน 250 ตัวอักษร'),
  ru: z.string().trim().min(1, 'กรุณากรอกคำแปลภาษารัสเซีย').max(250, 'คำแปลยาวเกิน 250 ตัวอักษร'),
});

export function phraseTextFor(phrase: QuickPhrase, lang: LangCode): string {
  if (lang === 'en') return phrase.en;
  if (lang === 'ru') return phrase.ru;
  return phrase.th;
}

export function loadCustomCategories(): PhraseCategory[] {
  try {
    const raw = localStorage.getItem(CACHED_CATEGORIES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (c): c is PhraseCategory =>
        c && typeof c.id === 'string' && typeof c.name === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCustomCategories(categories: PhraseCategory[]): void {
  localStorage.setItem(CACHED_CATEGORIES_KEY, JSON.stringify(categories.slice(0, 50)));
}

export function loadCustomPhrases(): QuickPhrase[] {
  try {
    const raw = localStorage.getItem(CACHED_PHRASES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (p): p is QuickPhrase =>
        p &&
        typeof p.id === 'string' &&
        typeof p.th === 'string' &&
        typeof p.en === 'string' &&
        typeof p.ru === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCustomPhrases(phrases: QuickPhrase[]): void {
  localStorage.setItem(CACHED_PHRASES_KEY, JSON.stringify(phrases.slice(0, 200)));
}
