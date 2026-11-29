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
let startTimer: ReturnType<typeof setTimeout> | null = null;
let speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
let speechGen = 0;
let speaking = false;
let activeOnEnd: (() => void) | null = null;
const speakingListeners = new Set<(isSpeaking: boolean) => void>();

function clearTimers(): void {
  if (resumeTimer) {
    clearTimeout(resumeTimer);
    resumeTimer = null;
  }
  if (safetyTimer) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (startTimer) {
    clearTimeout(startTimer);
    startTimer = null;
  }
  if (speakDelayTimer) {
    clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }
}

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

function buildVoiceCandidates(
  lang: LangCode,
  preferredName?: string,
): Array<SpeechSynthesisVoice | undefined> {
  const pool = listVoicesForLang(lang);
  const ordered: SpeechSynthesisVoice[] = [];
  const seen = new Set<string>();

  const push = (v: SpeechSynthesisVoice | undefined) => {
    if (!v) return;
    const key = `${v.name}|${v.lang}|${v.voiceURI}`;
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(v);
  };

  if (preferredName?.trim()) {
    push(pool.find((v) => v.name === preferredName.trim()));
  }

  const preferred = PREFERRED_VOICES[lang];
  for (const keyword of preferred) {
    for (const v of pool) {
      if (v.name.toLowerCase().includes(keyword)) {
        push(v);
      }
    }
  }

  const locale = ttsLocale(lang).toLowerCase();
  push(pool.find((v) => v.lang.toLowerCase() === locale && v.default));
  for (const v of pool) {
    if (v.lang.toLowerCase() === locale) push(v);
  }
  for (const v of pool) {
    push(v);
  }

  // Always include undefined at the end so the browser can use its default locale voice
  return [...ordered, undefined];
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
    clearTimers();

    const synth = window.speechSynthesis;
    const hadActive = synth.speaking || synth.pending;
    if (hadActive) {
      synth.cancel();
    }

    const locale = ttsLocale(lang);
    const candidates = buildVoiceCandidates(lang, opts?.voiceName);
    const maxSpeakMs = Math.max(4000, Math.min(20000, trimmed.length * 180 + 2500));

    activeOnEnd = opts?.onEnd ?? null;
    setSpeaking(true);
    opts?.onStart?.();

    let finished = false;
    const finish = () => {
      if (finished || gen !== speechGen) return;
      finished = true;
      clearTimers();
      setSpeaking(false);
      const cb = activeOnEnd;
      activeOnEnd = null;
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        cb?.();
      }, 350);
    };

    const tryCandidate = (index: number) => {
      if (finished || gen !== speechGen) return;
      if (index >= candidates.length) {
        finish();
        return;
      }

      const voice = candidates[index];
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = voice?.lang || locale;
      utterance.volume = 1.0;
      utterance.rate = lang === 'en' ? 0.95 : 0.96;
      utterance.pitch = 1.0;
      if (voice) {
        utterance.voice = voice;
      }

      let started = false;
      let advanced = false;

      const fallbackNext = () => {
        if (advanced || finished || gen !== speechGen) return;
        advanced = true;
        if (startTimer) {
          clearTimeout(startTimer);
          startTimer = null;
        }
        if (safetyTimer) {
          clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        if (index + 1 < candidates.length) {
          try {
            synth.cancel();
          } catch {
            // ignore
          }
          speakDelayTimer = setTimeout(() => {
            speakDelayTimer = null;
            tryCandidate(index + 1);
          }, 60);
        } else {
          finish();
        }
      };

      utterance.onstart = () => {
        if (gen !== speechGen) return;
        started = true;
        if (startTimer) {
          clearTimeout(startTimer);
          startTimer = null;
        }
      };

      utterance.onend = () => {
        if (advanced || gen !== speechGen) return;
        finish();
      };

      utterance.onerror = () => {
        if (gen !== speechGen) return;
        if (!started && index + 1 < candidates.length) {
          fallbackNext();
          return;
        }
        finish();
      };

      // If a broken/undownloaded voice never starts speaking, fall back to the next voice
      if (index + 1 < candidates.length) {
        startTimer = setTimeout(() => {
          startTimer = null;
          if (!started && !finished && gen === speechGen) {
            fallbackNext();
          }
        }, 1400);
      }

      // Fallback for iOS Safari where SpeechSynthesisUtterance.onend sometimes never fires
      safetyTimer = setTimeout(finish, maxSpeakMs);

      if (synth.paused) {
        try {
          synth.resume();
        } catch {
          // ignore
        }
      }
      synth.speak(utterance);
    };

    if (hadActive) {
      // Avoid Chromium/WebKit race where cancel() immediately before speak() drops the utterance
      speakDelayTimer = setTimeout(() => {
        speakDelayTimer = null;
        tryCandidate(0);
      }, 60);
    } else {
      tryCandidate(0);
    }

    return true;
  } catch {
    setSpeaking(false);
    opts?.onEnd?.();
    return false;
  }
}

export function stopSpeaking(): void {
  speechGen += 1;
  clearTimers();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  setSpeaking(false);
  const cb = activeOnEnd;
  activeOnEnd = null;
  cb?.();
}
