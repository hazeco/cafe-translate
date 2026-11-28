import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { trimWavSilence } from './audio';
import {
  deleteHistory,
  getTodayUsageStats,
  insertCustomCategory,
  insertCustomPhrase,
  listCustomPhrases,
  queryHistory,
  removeCustomCategory,
  removeCustomPhrase,
  saveHistory,
} from './db';
import {
  callGroq,
  getLastGroqQuota,
  translateWithGroq,
  UpstreamError,
} from './providers';
import {
  parseAllowedOrigins,
  rateLimitMiddleware,
  requireAppToken,
  securityHeadersMiddleware,
} from './security';
import type { Env, LangCode } from './types';
import {
  createCategorySchema,
  createPhraseSchema,
  deleteHistoryQuerySchema,
  historyQuerySchema,
  normLang,
  safeIdSchema,
  translateRequestSchema,
  validateAudioBuffer,
} from './validation';

const app = new Hono<{ Bindings: Env }>();

// OWASP A05: Security headers on all responses
app.use('*', securityHeadersMiddleware);

// OWASP A05: Strict CORS allowlist (no wildcard '*')
app.use('/api/*', async (c, next) => {
  const allowed = parseAllowedOrigins(c.env.ALLOWED_ORIGINS);
  const middleware = cors({
    origin: (origin) => {
      if (!origin) return '';
      const normalized = origin.replace(/\/+$/, '');
      return allowed.has(normalized) ? origin : '';
    },
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'X-App-Token'],
    maxAge: 600,
  });
  return middleware(c, next);
});

// OWASP A04: Per-IP rate limiting on all API routes
app.use('/api/*', rateLimitMiddleware);

// Public health check (does not expose secrets or sensitive config)
app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    service: 'cafe-translate-api',
    dbBound: Boolean(c.env.DB),
    timestamp: Date.now(),
  });
});

// OWASP A01: All operational endpoints require valid X-App-Token
app.use('/api/translate', requireAppToken);
app.use('/api/talk', requireAppToken);
app.use('/api/history', requireAppToken);
app.use('/api/usage', requireAppToken);
app.use('/api/phrases', requireAppToken);
app.use('/api/phrases/*', requireAppToken);
app.use('/api/categories', requireAppToken);
app.use('/api/categories/*', requireAppToken);

app.get('/api/usage', async (c) => {
  const stats = await getTodayUsageStats(c.env);
  const quota = getLastGroqQuota();
  const hasLiveQuota =
    quota.chatLimitRequests !== null && quota.chatRemainingRequests !== null;

  const dailyLimit = hasLiveQuota ? (quota.chatLimitRequests as number) : 1000;
  const remaining = hasLiveQuota
    ? Math.max(0, quota.chatRemainingRequests as number)
    : Math.max(0, dailyLimit - stats.usedToday);
  const usedToday = hasLiveQuota
    ? Math.max(0, dailyLimit - remaining)
    : stats.usedToday;

  return c.json({
    usedToday,
    dailyLimit,
    remaining,
    dailyResetAt: stats.dailyResetAt,
    resetHint: quota.chatResetRequests,
    liveQuotaAvailable: hasLiveQuota,
  });
});

app.post('/api/translate', async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' }, 400);
  }

  const parsed = translateRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง';
    return c.json({ error: firstMsg }, 400);
  }

  const { text, targetLanguage, saveHistory: shouldSave } = parsed.data;

  try {
    const result = await translateWithGroq(c.env, text, targetLanguage);
    const target: LangCode = result.targetLang;

    if (shouldSave && result.translated) {
      // บันทึกประวัติลง D1 แบบเบื้องหลัง เพื่อส่งคำแปลกลับถึงหน้าจอทันทีไม่ต้องรอ
      c.executionCtx.waitUntil(
        saveHistory(c.env, text, result.translated, result.sourceLang, target),
      );
    }

    return c.json({
      id: null,
      text,
      translated: result.translated,
      sourceLang: result.sourceLang,
      targetLang: target,
      createdAt: Date.now(),
    });
  } catch (err) {
    if (err instanceof UpstreamError) {
      return c.json({ error: err.message }, err.status as 429 | 502 | 503);
    }
    return c.json({ error: 'ไม่สามารถแปลภาษาได้ในขณะนี้ กรุณาลองใหม่' }, 500);
  }
});

app.post('/api/talk', async (c) => {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'ต้องส่งข้อมูลแบบ multipart/form-data' }, 400);
  }

  const audioRaw = form.get('audio');
  if (
    typeof audioRaw !== 'object' ||
    audioRaw === null ||
    !('arrayBuffer' in audioRaw)
  ) {
    return c.json({ error: 'ไม่พบไฟล์เสียงที่ส่งมา' }, 400);
  }

  const audio = audioRaw as File;
  const maxBytesRaw = Number(c.env.MAX_AUDIO_BYTES ?? '1000000');
  const maxBytes =
    Number.isFinite(maxBytesRaw) && maxBytesRaw > 0 && maxBytesRaw <= 1_000_000
      ? maxBytesRaw
      : 1_000_000;

  if (audio.size > maxBytes) {
    return c.json({ error: 'ไฟล์เสียงใหญ่เกิน 1 เมกะไบต์' }, 413);
  }

  const targetFromApp = normLang(
    typeof form.get('targetLanguage') === 'string'
      ? (form.get('targetLanguage') as string)
      : 'en',
  );

  const rawBytes = new Uint8Array(await audio.arrayBuffer());
  const validation = validateAudioBuffer(
    rawBytes,
    audio.type || 'audio/wav',
    maxBytes,
  );
  if (!validation.ok) {
    return c.json({ error: validation.error }, validation.status);
  }

  const isWav =
    validation.normalizedMime === 'audio/wav' ||
    validation.normalizedMime === 'audio/wave' ||
    validation.normalizedMime === 'audio/x-wav';

  const processed = isWav ? trimWavSilence(rawBytes) : rawBytes;
  if (processed === null) {
    // เสียงเงียบทั้งชิ้น ไม่ต้องเรียก Groq/Gemini ให้เปลืองโควตา
    return c.json({
      text: '',
      translated: '',
      sourceLang: '',
      targetLang: targetFromApp,
      silent: true,
    });
  }

  try {
    const heard = await callGroq(
      c.env,
      processed,
      audio.name || 'chunk.wav',
      validation.normalizedMime,
    );

    if (!heard.text) {
      return c.json({
        text: '',
        translated: '',
        sourceLang: heard.language,
        targetLang: targetFromApp,
      });
    }

    // รวมประโยคต่อเนื่องเมื่อผู้ใช้พูดเว้นจังหวะแล้วพูดต่อในภาษาเดิม
    const prevTextRaw =
      typeof form.get('previousText') === 'string'
        ? (form.get('previousText') as string).trim().slice(0, 1500)
        : '';
    const prevLangRaw =
      typeof form.get('previousSourceLang') === 'string'
        ? (form.get('previousSourceLang') as string).trim()
        : '';
    const shouldCombine =
      Boolean(prevTextRaw) &&
      (!prevLangRaw || normLang(prevLangRaw) === heard.language);
    const fullText = shouldCombine ? `${prevTextRaw} ${heard.text}` : heard.text;

    const result = await translateWithGroq(
      c.env,
      fullText,
      targetFromApp,
      heard.language,
    );
    const source: LangCode = result.sourceLang || heard.language || 'en';
    const target: LangCode = result.targetLang;

    // บันทึกประวัติลง D1 แบบเบื้องหลัง เพื่อลดเวลาตอบกลับให้เร็วที่สุด
    c.executionCtx.waitUntil(
      saveHistory(c.env, fullText, result.translated, source, target),
    );

    return c.json({
      id: null,
      text: fullText,
      chunkText: heard.text,
      translated: result.translated,
      sourceLang: source,
      targetLang: target,
      combined: shouldCombine,
      createdAt: Date.now(),
    });
  } catch (err) {
    if (err instanceof UpstreamError) {
      return c.json({ error: err.message }, err.status as 429 | 502 | 503);
    }
    return c.json({ error: 'ประมวลผลเสียงไม่สำเร็จ กรุณาลองใหม่' }, 500);
  }
});

app.get('/api/history', async (c) => {
  const parsed = historyQuerySchema.safeParse({
    range: c.req.query('range') ?? 'day',
    from: c.req.query('from'),
    to: c.req.query('to'),
    limit: c.req.query('limit') ?? '50',
    offset: c.req.query('offset') ?? '0',
    tzOffsetMinutes: c.req.query('tzOffsetMinutes') ?? '-420',
  });

  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? 'พารามิเตอร์ไม่ถูกต้อง';
    return c.json({ error: firstMsg }, 400);
  }

  const data = await queryHistory(c.env, parsed.data);
  return c.json(data);
});

app.delete('/api/history', async (c) => {
  const parsed = deleteHistoryQuerySchema.safeParse({
    id: c.req.query('id'),
    all: c.req.query('all'),
  });

  if (!parsed.success) {
    return c.json({ error: 'พารามิเตอร์สำหรับลบประวัติไม่ถูกต้อง' }, 400);
  }

  if (parsed.data.id === undefined && parsed.data.all !== 'true') {
    return c.json({ error: 'กรุณาระบุ id หรือ all=true' }, 400);
  }

  const result = await deleteHistory(c.env, parsed.data.id);
  return c.json(result);
});

app.get('/api/phrases', async (c) => {
  const data = await listCustomPhrases(c.env);
  return c.json(data);
});

app.post('/api/categories', async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
  }
  const parsed = createCategorySchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? 'ชื่อหมวดหมู่ไม่ถูกต้อง' },
      400,
    );
  }
  const res = await insertCustomCategory(c.env, parsed.data.name);
  if (!res.ok) {
    return c.json({ error: res.error }, res.status);
  }
  return c.json(res.category, 201);
});

app.delete('/api/categories/:id', async (c) => {
  const parsed = safeIdSchema.safeParse(c.req.param('id'));
  if (!parsed.success) {
    return c.json({ error: 'รหัสหมวดหมู่ไม่ถูกต้อง' }, 400);
  }
  const res = await removeCustomCategory(c.env, parsed.data);
  return c.json(res);
});

app.post('/api/phrases', async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
  }
  const parsed = createPhraseSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? 'ข้อมูลประโยคไม่ถูกต้อง' },
      400,
    );
  }
  const res = await insertCustomPhrase(c.env, parsed.data);
  if (!res.ok) {
    return c.json({ error: res.error }, res.status);
  }
  return c.json(res.phrase, 201);
});

app.delete('/api/phrases/:id', async (c) => {
  const parsed = safeIdSchema.safeParse(c.req.param('id'));
  if (!parsed.success) {
    return c.json({ error: 'รหัสประโยคไม่ถูกต้อง' }, 400);
  }
  const res = await removeCustomPhrase(c.env, parsed.data);
  return c.json(res);
});

app.notFound((c) => c.json({ error: 'ไม่พบเส้นทาง API ที่เรียก' }, 404));

app.onError((_err, c) => {
  return c.json({ error: 'เกิดข้อผิดพลาดภายในระบบ' }, 500);
});

export default app;
