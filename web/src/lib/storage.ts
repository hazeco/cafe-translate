import { z } from 'zod';
import type { HistoryItem, LangCode, MicSensitivity } from './utils';

const SETTINGS_KEY = 'cafe_translate_settings_v2';
const LEGACY_SETTINGS_KEY = 'cafe_translate_settings_v1';
const LOCAL_HISTORY_KEY = 'cafe_translate_local_history_v1';

export type AppSettings = {
  apiBaseUrl: string;
  appToken: string;
  autoSpeak: boolean;
  micSensitivity: MicSensitivity;
  otherLang: 'en' | 'ru';
  voiceEn?: string;
  voiceRu?: string;
  voiceTh?: string;
};

export const settingsSchema = z.object({
  apiBaseUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        try {
          const u = new URL(val);
          return u.protocol === 'https:' || u.protocol === 'http:';
        } catch {
          return false;
        }
      },
      { message: 'กรุณากรอกที่อยู่เซิร์ฟเวอร์ให้ถูกต้อง (ขึ้นต้นด้วย https:// หรือ http://)' },
    ),
  appToken: z
    .string()
    .trim()
    .min(4, 'รหัสเข้าใช้งานร้านต้องมีอย่างน้อย 4 ตัวอักษร')
    .max(256, 'รหัสเข้าใช้งานร้านยาวเกินกำหนด'),
  autoSpeak: z.boolean(),
  micSensitivity: z.enum(['quiet', 'normal', 'noisy']),
  otherLang: z.enum(['en', 'ru']),
});

const DEFAULT_API_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ||
  'http://localhost:8787';

export const IS_DEMO_MODE =
  (import.meta.env.VITE_DEMO_MODE as string | undefined)?.toLowerCase() === 'true';

const DEFAULT_DEMO_TOKEN =
  (IS_DEMO_MODE ? (import.meta.env.VITE_DEMO_TOKEN as string | undefined)?.trim() : '') || '';

function normSensitivity(v: unknown): MicSensitivity {
  if (v === 'quiet' || v === 'noisy') return v;
  return 'normal';
}

export function loadSettings(): AppSettings {
  const defaults: AppSettings = {
    apiBaseUrl: DEFAULT_API_URL,
    appToken: DEFAULT_DEMO_TOKEN,
    autoSpeak: true,
    micSensitivity: 'normal',
    otherLang: 'en',
  };
  try {
    const rawV2 = localStorage.getItem(SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AppSettings>;
      return {
        apiBaseUrl:
          typeof parsed.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()
            ? parsed.apiBaseUrl.trim().replace(/\/+$/, '')
            : defaults.apiBaseUrl,
        appToken: typeof parsed.appToken === 'string' ? parsed.appToken.trim() : '',
        autoSpeak: typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : true,
        micSensitivity: normSensitivity(parsed.micSensitivity),
        otherLang: parsed.otherLang === 'ru' ? 'ru' : 'en',
        voiceEn: typeof parsed.voiceEn === 'string' ? parsed.voiceEn : '',
        voiceRu: typeof parsed.voiceRu === 'string' ? parsed.voiceRu : '',
        voiceTh: typeof parsed.voiceTh === 'string' ? parsed.voiceTh : '',
      };
    }
    const rawV1 = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (rawV1) {
      const legacy = JSON.parse(rawV1) as Partial<AppSettings>;
      const migrated: AppSettings = {
        apiBaseUrl:
          typeof legacy.apiBaseUrl === 'string' && legacy.apiBaseUrl.trim()
            ? legacy.apiBaseUrl.trim().replace(/\/+$/, '')
            : defaults.apiBaseUrl,
        appToken: typeof legacy.appToken === 'string' ? legacy.appToken.trim() : '',
        autoSpeak: true,
        micSensitivity: 'normal',
        otherLang: legacy.otherLang === 'ru' ? 'ru' : 'en',
        voiceEn: typeof legacy.voiceEn === 'string' ? legacy.voiceEn : '',
        voiceRu: typeof legacy.voiceRu === 'string' ? legacy.voiceRu : '',
        voiceTh: typeof legacy.voiceTh === 'string' ? legacy.voiceTh : '',
      };
      saveSettings(migrated);
      return migrated;
    }
    return defaults;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  const clean: AppSettings = {
    ...settings,
    apiBaseUrl: settings.apiBaseUrl.trim().replace(/\/+$/, ''),
    appToken: settings.appToken.trim(),
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
}

const DEMO_SEED_HISTORY = (): HistoryItem[] => {
  const now = Date.now();
  return [
    {
      id: 'demo-h-1',
      original: 'รับเป็นไอซ์อเมริกาโน่ หวาน 25% หนึ่งแก้วนะคะ',
      translated: 'One Iced Americano with 25% sweetness, please.',
      sourceLang: 'th',
      targetLang: 'en',
      createdAt: now - 1000 * 60 * 4,
    },
    {
      id: 'demo-h-2',
      original: 'Можно латте со льдом на овсяном молоке, без сахара?',
      translated: 'ขอไอซ์ลาเต้นมโอ๊ต ไม่ใส่ไซรัปได้ไหมคะ?',
      sourceLang: 'ru',
      targetLang: 'th',
      createdAt: now - 1000 * 60 * 11,
    },
    {
      id: 'demo-h-3',
      original: 'สแกนจ่าย PromptPay ตรงนี้ได้เลยครับ ยอด 145 บาท',
      translated: 'You can scan PromptPay QR right here. The total is 145 THB.',
      sourceLang: 'th',
      targetLang: 'en',
      createdAt: now - 1000 * 60 * 23,
    },
    {
      id: 'demo-h-4',
      original: 'Do you have decaf espresso or matcha latte?',
      translated: 'ทางร้านมีเอสเปรสโซ่แบบไม่มีคาเฟอีน หรือมัทฉะลาเต้ไหมครับ?',
      sourceLang: 'en',
      targetLang: 'th',
      createdAt: now - 1000 * 60 * 38,
    },
    {
      id: 'demo-h-5',
      original: 'รอสักประมาณ 3 นาทีนะคะ เดี๋ยวพนักงานนำไปเสิร์ฟให้ที่โต๊ะ',
      translated: 'Подождите, пожалуйста, около 3 минут — мы принесём заказ к вашему столику.',
      sourceLang: 'th',
      targetLang: 'ru',
      createdAt: now - 1000 * 60 * 52,
    },
  ];
};

export function loadLocalHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) {
      if (IS_DEMO_MODE) {
        const seeded = DEMO_SEED_HISTORY();
        saveLocalHistory(seeded);
        return seeded;
      }
      return [];
    }
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (item): item is HistoryItem =>
        item &&
        typeof item.original === 'string' &&
        typeof item.translated === 'string' &&
        typeof item.createdAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveLocalHistory(items: HistoryItem[]): void {
  try {
    // เก็บแคชในเครื่องสูงสุด 200 รายการ (ระยะยาวเก็บที่ D1 บนหลังบ้าน)
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore quota errors
  }
}

export function appendLocalHistory(
  entry: Omit<HistoryItem, 'id' | 'createdAt'> & { id?: number | string; createdAt?: number },
): HistoryItem[] {
  const existing = loadLocalHistory();
  const next: HistoryItem = {
    id: entry.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    original: entry.original,
    translated: entry.translated,
    sourceLang: entry.sourceLang as LangCode,
    targetLang: entry.targetLang as LangCode,
    createdAt: entry.createdAt ?? Date.now(),
  };
  const updated = [next, ...existing].slice(0, 200);
  saveLocalHistory(updated);
  return updated;
}

export function clearLocalHistory(): void {
  localStorage.removeItem(LOCAL_HISTORY_KEY);
}
