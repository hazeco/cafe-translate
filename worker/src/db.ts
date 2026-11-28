import type { Env, HistoryItem, HistoryRange, LangCode } from './types';
import { normLang, parseDateBound } from './validation';

const CREATE_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS history (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
  'original TEXT NOT NULL, ' +
  'translated TEXT NOT NULL, ' +
  'source_lang TEXT NOT NULL, ' +
  'target_lang TEXT NOT NULL, ' +
  'created_at INTEGER NOT NULL)';

const CREATE_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_history_created_at ON history (created_at DESC)';

const CREATE_CATEGORIES_SQL =
  'CREATE TABLE IF NOT EXISTS phrase_categories (' +
  'id TEXT PRIMARY KEY, ' +
  'name TEXT NOT NULL UNIQUE, ' +
  'created_at INTEGER NOT NULL)';

const CREATE_PHRASES_SQL =
  'CREATE TABLE IF NOT EXISTS phrases (' +
  'id TEXT PRIMARY KEY, ' +
  'category_id TEXT NOT NULL, ' +
  'th TEXT NOT NULL, ' +
  'en TEXT NOT NULL, ' +
  'ru TEXT NOT NULL, ' +
  'pinned INTEGER NOT NULL DEFAULT 0, ' +
  'created_at INTEGER NOT NULL)';

const CREATE_PHRASES_INDEX_SQL =
  'CREATE INDEX IF NOT EXISTS idx_phrases_category ON phrases (category_id, created_at DESC)';

const DEFAULT_SEED_CATEGORIES: Array<[string, string, number]> = [
  ['greeting', 'ทักทายและต้อนรับ', 1],
  ['ordering', 'สั่งเครื่องดื่มและอาหาร', 2],
  ['customize', 'รสชาติและปรับแต่ง', 3],
  ['payment', 'ราคาและชำระเงิน', 4],
  ['service', 'บริการในร้าน', 5],
];

const DEFAULT_SEED_PHRASES: Array<[string, string, string, string, string, number, number]> = [
  ['welcome', 'greeting', 'ยินดีต้อนรับค่ะ เชิญนั่งด้านในได้เลย', 'Welcome! Please feel free to have a seat inside.', 'Добро пожаловать! Проходите, присаживайтесь внутри.', 1, 1],
  ['order', 'ordering', 'รับเครื่องดื่มหรืออาหารอะไรดีคะ', 'What would you like to drink or eat today?', 'Что вы будете пить или есть?', 1, 2],
  ['hot_iced', 'customize', 'รับเป็นร้อน เย็น หรือปั่นดีคะ', 'Would you like it hot, iced, or blended?', 'Вам горячий, со льдом или фраппе?', 1, 3],
  ['sweetness', 'customize', 'รับหวานปกติ หวานน้อย หรือไม่หวานคะ', 'Normal sweetness, less sweet, or no sugar?', 'Обычной сладости, менее сладкий или без сахара?', 1, 4],
  ['payment', 'payment', 'ชำระเงินสดหรือสแกนจ่ายได้เลยค่ะ', 'You can pay by cash or scan the QR code.', 'Можно оплатить наличными или по QR-коду.', 1, 5],
  ['thanks', 'greeting', 'ขอบคุณมากค่ะ โอกาสหน้าเชิญใหม่นะคะ', 'Thank you very much! Hope to see you again.', 'Большое спасибо! Приходите к нам снова.', 0, 6],
  ['how_many', 'greeting', 'มากี่ท่านคะ', 'How many people in your group?', 'Сколько вас человек?', 0, 7],
  ['sorry_full', 'greeting', 'ขออภัยค่ะ ตอนนี้โต๊ะเต็ม รอสักครู่นะคะ', 'Sorry, all tables are full right now. Please wait a moment.', 'Извините, сейчас все столики заняты. Подождите немного, пожалуйста.', 0, 8],
  ['dine_takeaway', 'ordering', 'ทานที่ร้านหรือใส่แก้วกลับบ้านคะ', 'For here or takeaway?', 'Здесь или с собой?', 0, 9],
  ['recommend', 'ordering', 'เมนูแนะนำของร้านคือลาเต้เย็นกับชาไทยค่ะ', 'Our recommended drinks are iced latte and Thai tea.', 'Наши фирменные напитки — айс-латте и тайский чай.', 0, 10],
  ['sold_out', 'ordering', 'ขออภัยค่ะ เมนูนี้หมดแล้ว รับอย่างอื่นแทนไหมคะ', 'Sorry, this item is sold out. Would you like something else?', 'Извините, эта позиция закончилась. Хотите что-нибудь другое?', 0, 11],
  ['anything_else', 'ordering', 'รับขนมหรืออะไรเพิ่มเติมไหมคะ', 'Would you like any dessert or anything else?', 'Хотите десерт или что-нибудь ещё?', 0, 12],
  ['milk_option', 'customize', 'เปลี่ยนเป็นนมโอ๊ตหรือนมอัลมอนด์ได้นะคะ', 'You can switch to oat milk or almond milk.', 'Можно заменить молоко на овсяное или миндальное.', 0, 13],
  ['separate_ice', 'customize', 'แยกน้ำแข็งให้ไหมคะ', 'Would you like the ice on the side?', 'Подать лёд отдельно?', 0, 14],
  ['spicy_level', 'customize', 'ทานเผ็ดได้ไหมคะ เผ็ดน้อยหรือเผ็ดปกติคะ', 'Can you eat spicy food? Mild or normal spicy?', 'Вы едите острое? Слабоострое или обычное?', 0, 15],
  ['card_cash', 'payment', 'ร้านเรารับเงินสดและสแกนโอนค่ะ ยังไม่รับบัตรเครดิต', 'We accept cash and QR transfer only. No credit cards yet.', 'Мы принимаем только наличные и перевод по QR. Карты пока не принимаем.', 0, 16],
  ['receipt', 'payment', 'รับใบเสร็จไหมคะ', 'Would you like a receipt?', 'Вам нужен чек?', 0, 17],
  ['wait', 'service', 'รอสักครู่นะคะ กำลังทำให้ค่ะ', 'Please wait a moment, we are preparing your order.', 'Подождите минутку, мы уже готовим ваш заказ.', 0, 18],
  ['restroom', 'service', 'ห้องน้ำอยู่ทางด้านนี้ค่ะ', 'The restroom is right this way.', 'Туалет находится в этой стороне.', 0, 19],
  ['wifi', 'service', 'ร้านมี Wi-Fi ฟรีค่ะ รหัสอยู่บนป้ายที่โต๊ะนะคะ', 'We have free Wi-Fi. The password is on the table sign.', 'У нас есть бесплатный Wi-Fi. Пароль указан на табличке на столе.', 0, 20],
];

let schemaReady = false;

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.prepare(CREATE_TABLE_SQL).run();
  await db.prepare(CREATE_INDEX_SQL).run();
  await db.prepare(CREATE_CATEGORIES_SQL).run();
  await db.prepare(CREATE_PHRASES_SQL).run();
  await db.prepare(CREATE_PHRASES_INDEX_SQL).run();
  try {
    await db.prepare('ALTER TABLE phrases ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0').run();
  } catch {
    // คอลัมน์ pinned มีอยู่แล้ว
  }
  // Seed หมวดหมู่และประโยคเริ่มต้นอัตโนมัติครั้งแรกเมื่อตารางยังว่าง
  const catCount = await db
    .prepare('SELECT COUNT(*) as cnt FROM phrase_categories')
    .first<{ cnt: number }>();
  if (Number(catCount?.cnt ?? 0) === 0) {
    const stmts = [
      ...DEFAULT_SEED_CATEGORIES.map(([id, name, createdAt]) =>
        db
          .prepare('INSERT OR IGNORE INTO phrase_categories (id, name, created_at) VALUES (?, ?, ?)')
          .bind(id, name, createdAt),
      ),
      ...DEFAULT_SEED_PHRASES.map(([id, catId, th, en, ru, pinned, createdAt]) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO phrases (id, category_id, th, en, ru, pinned, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(id, catId, th, en, ru, pinned, createdAt),
      ),
    ];
    await db.batch(stmts);
  }
  schemaReady = true;
}

export async function saveHistory(
  env: Env,
  original: string,
  translated: string,
  sourceLang: LangCode,
  targetLang: LangCode,
): Promise<number | null> {
  if (!env.DB) return null;
  try {
    await ensureSchema(env.DB);
    const createdAt = Date.now();
    const res = await env.DB.prepare(
      'INSERT INTO history (original, translated, source_lang, target_lang, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(original, translated, sourceLang, targetLang, createdAt)
      .run();
    const rowId = res.meta?.last_row_id;
    return typeof rowId === 'number' ? rowId : null;
  } catch {
    // ถ้า D1 ยังไม่ได้ผูกหรือมีปัญหา ต้องไม่ทำให้การแปลล้มเหลว
    return null;
  }
}

export function computeRangeBounds(
  range: HistoryRange,
  tzOffsetMinutes: number,
  from?: string,
  to?: string,
): { fromMs: number; toMs: number } {
  const now = Date.now();
  if (range === 'custom' && from && to) {
    const f = parseDateBound(from, false, tzOffsetMinutes);
    const t = parseDateBound(to, true, tzOffsetMinutes);
    if (f !== null && t !== null) {
      return { fromMs: f, toMs: t };
    }
  }

  // Convert current UTC time to local clock fields using tzOffsetMinutes (UTC+7 = -420)
  const localNow = new Date(now - tzOffsetMinutes * 60_000);
  const year = localNow.getUTCFullYear();
  const month = localNow.getUTCMonth();
  const day = localNow.getUTCDate();
  const dayOfWeek = localNow.getUTCDay(); // 0 = Sun, 1 = Mon

  const endOfToday =
    Date.UTC(year, month, day, 23, 59, 59, 999) + tzOffsetMinutes * 60_000;

  if (range === 'day') {
    const startOfToday =
      Date.UTC(year, month, day, 0, 0, 0, 0) + tzOffsetMinutes * 60_000;
    return { fromMs: startOfToday, toMs: endOfToday };
  }

  if (range === 'week') {
    // สัปดาห์นี้เริ่มวันจันทร์
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const startOfWeek =
      Date.UTC(year, month, day - diffToMonday, 0, 0, 0, 0) +
      tzOffsetMinutes * 60_000;
    return { fromMs: startOfWeek, toMs: endOfToday };
  }

  if (range === 'month') {
    const startOfMonth =
      Date.UTC(year, month, 1, 0, 0, 0, 0) + tzOffsetMinutes * 60_000;
    return { fromMs: startOfMonth, toMs: endOfToday };
  }

  // year
  const startOfYear =
    Date.UTC(year, 0, 1, 0, 0, 0, 0) + tzOffsetMinutes * 60_000;
  return { fromMs: startOfYear, toMs: endOfToday };
}

type HistoryRow = {
  id: number;
  original: string;
  translated: string;
  source_lang: string;
  target_lang: string;
  created_at: number;
};

export async function queryHistory(
  env: Env,
  params: {
    range: HistoryRange;
    from?: string;
    to?: string;
    limit: number;
    offset: number;
    tzOffsetMinutes: number;
  },
): Promise<{
  dbEnabled: boolean;
  items: HistoryItem[];
  total: number;
  from: number;
  to: number;
}> {
  const { fromMs, toMs } = computeRangeBounds(
    params.range,
    params.tzOffsetMinutes,
    params.from,
    params.to,
  );

  if (!env.DB) {
    return { dbEnabled: false, items: [], total: 0, from: fromMs, to: toMs };
  }

  try {
    await ensureSchema(env.DB);

    const countRow = await env.DB.prepare(
      'SELECT COUNT(*) as cnt FROM history WHERE created_at >= ? AND created_at <= ?',
    )
      .bind(fromMs, toMs)
      .first<{ cnt: number }>();

    const rows = await env.DB.prepare(
      'SELECT id, original, translated, source_lang, target_lang, created_at ' +
        'FROM history WHERE created_at >= ? AND created_at <= ? ' +
        'ORDER BY created_at DESC LIMIT ? OFFSET ?',
    )
      .bind(fromMs, toMs, params.limit, params.offset)
      .all<HistoryRow>();

    const items: HistoryItem[] = (rows.results ?? []).map((r) => ({
      id: r.id,
      original: r.original,
      translated: r.translated,
      sourceLang: normLang(r.source_lang),
      targetLang: normLang(r.target_lang),
      createdAt: r.created_at,
    }));

    return {
      dbEnabled: true,
      items,
      total: Number(countRow?.cnt ?? 0),
      from: fromMs,
      to: toMs,
    };
  } catch {
    return { dbEnabled: false, items: [], total: 0, from: fromMs, to: toMs };
  }
}

export async function deleteHistory(
  env: Env,
  id?: number,
): Promise<{ dbEnabled: boolean; deleted: number }> {
  if (!env.DB) return { dbEnabled: false, deleted: 0 };
  try {
    await ensureSchema(env.DB);
    if (typeof id === 'number') {
      const res = await env.DB.prepare('DELETE FROM history WHERE id = ?')
        .bind(id)
        .run();
      return { dbEnabled: true, deleted: res.meta?.changes ?? 0 };
    }
    const res = await env.DB.prepare('DELETE FROM history').run();
    return { dbEnabled: true, deleted: res.meta?.changes ?? 0 };
  } catch {
    return { dbEnabled: false, deleted: 0 };
  }
}

export async function getTodayUsageStats(env: Env): Promise<{
  usedToday: number;
  dailyResetAt: number;
  utcDayStart: number;
}> {
  const now = new Date();
  const utcDayStart = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  // โควตารายวันของ Groq รีเซ็ตเวลา 00:00 UTC (= 07:00 น. เวลาไทย)
  const dailyResetAt = utcDayStart + 86_400_000;

  if (!env.DB) {
    return { usedToday: 0, dailyResetAt, utcDayStart };
  }

  try {
    await ensureSchema(env.DB);
    const row = await env.DB.prepare(
      'SELECT COUNT(*) as cnt FROM history WHERE created_at >= ?',
    )
      .bind(utcDayStart)
      .first<{ cnt: number }>();
    return {
      usedToday: Number(row?.cnt ?? 0),
      dailyResetAt,
      utcDayStart,
    };
  } catch {
    return { usedToday: 0, dailyResetAt, utcDayStart };
  }
}

export type StoredCategory = {
  id: string;
  name: string;
  custom: true;
  createdAt: number;
};

export type StoredPhrase = {
  id: string;
  categoryId: string;
  th: string;
  en: string;
  ru: string;
  pinned: boolean;
  custom: true;
  createdAt: number;
};

export async function listCustomPhrases(env: Env): Promise<{
  dbEnabled: boolean;
  categories: StoredCategory[];
  phrases: StoredPhrase[];
}> {
  if (!env.DB) {
    return { dbEnabled: false, categories: [], phrases: [] };
  }
  try {
    await ensureSchema(env.DB);
    const [catRes, phraseRes] = await Promise.all([
      env.DB.prepare(
        'SELECT id, name, created_at FROM phrase_categories ORDER BY created_at ASC',
      ).all<{ id: string; name: string; created_at: number }>(),
      env.DB.prepare(
        'SELECT id, category_id, th, en, ru, pinned, created_at FROM phrases ORDER BY pinned DESC, created_at DESC',
      ).all<{
        id: string;
        category_id: string;
        th: string;
        en: string;
        ru: string;
        pinned: number;
        created_at: number;
      }>(),
    ]);

    return {
      dbEnabled: true,
      categories: (catRes.results ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        custom: true,
        createdAt: r.created_at,
      })),
      phrases: (phraseRes.results ?? []).map((r) => ({
        id: r.id,
        categoryId: r.category_id,
        th: r.th,
        en: r.en,
        ru: r.ru,
        pinned: Boolean(r.pinned),
        custom: true,
        createdAt: r.created_at,
      })),
    };
  } catch {
    return { dbEnabled: false, categories: [], phrases: [] };
  }
}

export async function insertCustomCategory(
  env: Env,
  name: string,
): Promise<{ ok: true; category: StoredCategory } | { ok: false; error: string; status: 409 | 503 }> {
  if (!env.DB) {
    return { ok: false, error: 'ยังไม่ได้เชื่อมต่อฐานข้อมูล', status: 503 };
  }
  await ensureSchema(env.DB);
  const existing = await env.DB.prepare(
    'SELECT id FROM phrase_categories WHERE LOWER(name) = LOWER(?)',
  )
    .bind(name)
    .first<{ id: string }>();
  if (existing) {
    return { ok: false, error: 'มีหมวดหมู่นี้อยู่แล้วครับ', status: 409 };
  }
  const id = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = Date.now();
  await env.DB.prepare(
    'INSERT INTO phrase_categories (id, name, created_at) VALUES (?, ?, ?)',
  )
    .bind(id, name, createdAt)
    .run();
  return { ok: true, category: { id, name, custom: true, createdAt } };
}

export async function removeCustomCategory(
  env: Env,
  id: string,
): Promise<{ dbEnabled: boolean; deleted: number }> {
  if (!env.DB) return { dbEnabled: false, deleted: 0 };
  await ensureSchema(env.DB);
  await env.DB.prepare('DELETE FROM phrases WHERE category_id = ?').bind(id).run();
  const res = await env.DB.prepare('DELETE FROM phrase_categories WHERE id = ?')
    .bind(id)
    .run();
  return { dbEnabled: true, deleted: res.meta?.changes ?? 0 };
}

export async function insertCustomPhrase(
  env: Env,
  input: { categoryId: string; th: string; en: string; ru: string },
): Promise<{ ok: true; phrase: StoredPhrase } | { ok: false; error: string; status: 503 }> {
  if (!env.DB) {
    return { ok: false, error: 'ยังไม่ได้เชื่อมต่อฐานข้อมูล', status: 503 };
  }
  await ensureSchema(env.DB);
  const id = `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = Date.now();
  await env.DB.prepare(
    'INSERT INTO phrases (id, category_id, th, en, ru, pinned, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
  )
    .bind(id, input.categoryId, input.th, input.en, input.ru, createdAt)
    .run();
  return {
    ok: true,
    phrase: {
      id,
      categoryId: input.categoryId,
      th: input.th,
      en: input.en,
      ru: input.ru,
      pinned: false,
      custom: true,
      createdAt,
    },
  };
}

export async function removeCustomPhrase(
  env: Env,
  id: string,
): Promise<{ dbEnabled: boolean; deleted: number }> {
  if (!env.DB) return { dbEnabled: false, deleted: 0 };
  await ensureSchema(env.DB);
  const res = await env.DB.prepare('DELETE FROM phrases WHERE id = ?')
    .bind(id)
    .run();
  return { dbEnabled: true, deleted: res.meta?.changes ?? 0 };
}
