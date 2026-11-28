import type { LangCode } from './utils';

function ttsLocale(lang: LangCode): string {
  if (lang === 'th') return 'th-TH';
  if (lang === 'ru') return 'ru-RU';
  return 'en-US';
}

const AVOID_VOICE_PATTERNS = [
  'whisper',
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'good news',
  'jester',
  'organ',
  'superstar',
  'trinoids',
  'wobble',
  'zarvox',
  'fred',
  'junior',
  'kathy',
  'ralph',
  'eddy',
  'flo',
  'grandma',
  'grandpa',
  'reed',
  'rocko',
  'sandy',
  'shelley',
];

const PREFERRED_VOICES: Record<LangCode, string[]> = {
  en: [
    'samantha',
    'google us english',
    'ava',
    'allison',
    'karen',
    'daniel',
    'moira',
    'siri',
    'enhanced',
    'natural',
  ],
  th: ['kanya', 'narisa', 'google ภาษาไทย', 'siri', 'enhanced', 'natural'],
  ru: ['milena', 'yuri', 'katya', 'google русский', 'siri', 'enhanced', 'natural'],
};

let cachedVoices: SpeechSynthesisVoice[] = [];
let unlocked = false;
let resumeTimer: ReturnType<typeof setTimeout> | null = null;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;
let speechGen = 0;
let speaking = false;
let activeOnEnd: (() => void) | null = null;
const speakingListeners = new Set<(isSpeaking: boolean) => void>();

function setSpeaking(next: boolean): void {
  if (speaking === next) return;
  speaking = next;
  for (const fn of speakingListeners) {
    fn(next);
  }
}

export function isCurrentlySpeaking(): boolean {
  return speaking;
}

export function subscribeSpeaking(listener: (isSpeaking: boolean) => void): () => void {
  speakingListeners.add(listener);
  listener(speaking);
  return () => {
    speakingListeners.delete(listener);
  };
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

export function listVoicesForLang(lang: LangCode): SpeechSynthesisVoice[] {
  const voices = refreshVoices();
  const prefix = ttsLocale(lang).slice(0, 2).toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const clean = matching.filter((v) => {
    const name = v.name.toLowerCase();
    return !AVOID_VOICE_PATTERNS.some((bad) => name.includes(bad));
  });
  return clean.length > 0 ? clean : matching;
}

function pickBestVoice(
  lang: LangCode,
  preferredName?: string,
): SpeechSynthesisVoice | undefined {
  const pool = listVoicesForLang(lang);
  if (pool.length === 0) return undefined;

  if (preferredName?.trim()) {
    const exact = pool.find((v) => v.name === preferredName.trim());
    if (exact) return exact;
  }

  const locale = ttsLocale(lang).toLowerCase();
  const preferred = PREFERRED_VOICES[lang];
  for (const keyword of preferred) {
    const found = pool.find((v) => v.name.toLowerCase().includes(keyword));
    if (found) return found;
  }

  return (
    pool.find((v) => v.lang.toLowerCase() === locale && v.default) ||
    pool.find((v) => v.lang.toLowerCase() === locale) ||
    pool[0]
  );
}

export function unlockTts(): void {
  if (unlocked || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    refreshVoices();
    const silent = new SpeechSynthesisUtterance('');
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
    unlocked = true;
  } catch {
    // ignore
  }
}

export function speakText(
  text: string,
  lang: LangCode,
  opts?: {
    voiceName?: string;
    onStart?: () => void;
    onEnd?: () => void;
  },
): boolean {
  const trimmed = text.trim();
  if (!trimmed || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  try {
    const gen = ++speechGen;
    if (resumeTimer) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(trimmed);
    const locale = ttsLocale(lang);
    utterance.lang = locale;
    utterance.volume = 1.0;
    utterance.rate = lang === 'en' ? 0.95 : 0.96;
    utterance.pitch = 1.0;

    const bestVoice = pickBestVoice(lang, opts?.voiceName);
    if (bestVoice) {
      utterance.voice = bestVoice;
      utterance.lang = bestVoice.lang;
    }

    activeOnEnd = opts?.onEnd ?? null;
    setSpeaking(true);
    opts?.onStart?.();

    let finished = false;
    const finish = () => {
      if (finished || gen !== speechGen) return;
      finished = true;
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      setSpeaking(false);
      if (resumeTimer) clearTimeout(resumeTimer);
      const cb = activeOnEnd;
      activeOnEnd = null;
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        cb?.();
      }, 350);
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    // Fallback for iOS Safari where SpeechSynthesisUtterance.onend sometimes never fires
    const maxSpeakMs = Math.max(4000, Math.min(20000, trimmed.length * 180 + 2500));
    safetyTimer = setTimeout(finish, maxSpeakMs);

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    setSpeaking(false);
    opts?.onEnd?.();
    return false;
  }
}

export function stopSpeaking(): void {
  speechGen += 1;
  if (resumeTimer) {
    clearTimeout(resumeTimer);
    resumeTimer = null;
  }
  if (safetyTimer) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  setSpeaking(false);
  const cb = activeOnEnd;
  activeOnEnd = null;
  cb?.();
}
