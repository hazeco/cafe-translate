import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export type LangCode = 'th' | 'en' | 'ru';

export type HistoryRange = 'day' | 'week' | 'month' | 'year' | 'custom';

export type MicSensitivity = 'quiet' | 'normal' | 'noisy';

export type HistoryItem = {
  id: number | string;
  original: string;
  translated: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  createdAt: number;
};

export function langLabel(code: LangCode | ''): string {
  if (code === 'th') return 'ไทย';
  if (code === 'ru') return 'รัสเซีย';
  if (code === 'en') return 'อังกฤษ';
  return 'ตรวจอัตโนมัติ';
}

export function formatThaiTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
