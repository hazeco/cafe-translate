import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { Compass, Play, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type TourLang = 'th' | 'en';
type BiText = { th: string; en: string };

interface TourStepDef {
  element?: string;
  title: BiText;
  description: BiText;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
}

interface TourFlow {
  id: string;
  label: BiText;
  desc: BiText;
  steps: TourStepDef[];
}

const LANG_KEY = 'cafe_translate_tour_lang';
const SEEN_KEY = 'cafe_translate_tour_seen_v1';

const FLOWS: TourFlow[] = [
  {
    id: 'quick',
    label: { th: 'ภาพรวมทั้งหมด (Quick Tour)', en: 'Quick Overview Tour' },
    desc: { th: 'แนะนำ 4 จุดสำคัญภายใน 15 วินาที', en: '4 key highlights in 15 seconds' },
    steps: [
      {
        element: '[data-tour="lang-switch"]',
        title: { th: '1. เลือกภาษาของลูกค้า', en: '1. Pick Customer Language' },
        description: {
          th: 'ล็อกคู่ภาษา ไทย ↔ อังกฤษ หรือ ไทย ↔ รัสเซีย โดยระบบสลับทิศแปลให้เองอัตโนมัติ ไม่ต้องกดสลับไปมา',
          en: 'Lock TH ↔ EN or TH ↔ RU. Direction flips automatically based on who speaks.',
        },
        side: 'bottom',
      },
      {
        element: '[data-tour="translation-cards"]',
        title: { th: '2. การ์ดต้นฉบับและคำแปลตัวใหญ่', en: '2. Live Translation Cards' },
        description: {
          th: 'แสดงข้อความต้นฉบับคู่กับคำแปลตัวใหญ่ชัดเจน พร้อมปุ่มอ่านออกเสียงและขยายเต็มจอยื่นให้ลูกค้าอ่าน',
          en: 'Original speech and large-print translation side by side, with TTS voice playback and flip-to-customer fullscreen.',
        },
        side: 'bottom',
      },
      {
        element: '[data-tour="quick-phrases"]',
        title: { th: '3. คลังประโยคหน้าร้าน 1 แตะ', en: '3. 1-Tap Cafe Phrasebook' },
        description: {
          th: 'แตะประโยคที่ใช้บ่อย (เช่น หวานน้อย / แยกน้ำแข็ง / สแกนจ่าย) เพื่อขึ้นจอใหญ่และอ่านออกเสียงทันที',
          en: 'Tap common counter phrases (less sweet, separate ice, QR pay) for instant large display & voice playback.',
        },
        side: 'top',
      },
      {
        element: '[data-tour="mic-dock"]',
        title: { th: '4. ปุ่มไมค์แปลเสียงแบบเรียลไทม์', en: '4. Real-Time Voice Mic' },
        description: {
          th: 'แตะเพื่อพูดภาษาไทย อังกฤษ หรือรัสเซียได้เลย ขับเคลื่อนด้วย Groq Whisper + LLM บริบทคาเฟ่',
          en: 'Tap to speak Thai, English, or Russian — powered by Groq Whisper STT and cafe-context LLM.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'translate',
    label: { th: 'แปลเสียง & พิมพ์ข้อความ', en: 'Voice & Text Translation' },
    desc: { th: 'ใช้ไมค์หรือพิมพ์แปลตอนหน้าร้านเสียงดัง', en: 'Speak or type when the counter is loud' },
    steps: [
      {
        element: '[data-tour="lang-switch"]',
        title: { th: 'สลับภาษาลูกค้า EN / RU', en: 'Switch EN / RU' },
        description: {
          th: 'เลือกภาษาที่ลูกค้าใช้คุยกับร้าน เพื่อให้ระบบแปลและอ่านออกเสียงถูกภาษา',
          en: 'Choose English or Russian so both translation and TTS match your customer.',
        },
        side: 'bottom',
      },
      {
        element: '[data-tour="mic-dock"]',
        title: { th: 'พูดด้วยไมโครโฟน', en: 'Speak via Microphone' },
        description: {
          th: 'กดเริ่มฟังแล้วพูดตามปกติ ระบบจะตรวจจับภาษาอัตโนมัติและแปลทันทีเมื่อเว้นจังหวะ',
          en: 'Tap to start listening. Speech is auto-detected and translated as you pause.',
        },
        side: 'top',
      },
      {
        element: '[data-tour="keyboard-toggle"]',
        title: { th: 'พิมพ์แปลเวลาเสียงดัง', en: 'Fallback Text Input' },
        description: {
          th: 'ถ้าเสียงเครื่องชงกาแฟหรือเสียงลมแรง กดตรงนี้เพื่อพิมพ์ข้อความแล้วแปลได้ทันทีโดยไม่ต้องใช้ไมค์',
          en: 'When espresso machines or sea breeze are loud, open this accordion to type and translate.',
        },
        side: 'top',
      },
      {
        element: '[data-tour="card-actions"]',
        title: { th: 'อ่านออกเสียง & ยื่นให้ลูกค้าดู', en: 'Speak & Flip to Customer' },
        description: {
          th: 'หลังได้คำแปล กด "อ่านออกเสียง" หรือ "ยื่นให้ลูกค้าดู" เพื่อขยายตัวหนังสือเต็มหน้าจอ',
          en: 'Play translated audio aloud or open Fullscreen Display to show the customer.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'phrases',
    label: { th: 'คลังประโยค & เพิ่มประโยคเอง', en: 'Phrasebook & Custom Phrases' },
    desc: { th: 'จัดการประโยคหน้าร้านและหมวดหมู่', en: 'Browse and add shop-specific phrases' },
    steps: [
      {
        element: '[data-tour="quick-phrases"]',
        title: { th: 'ประโยคที่ใช้บ่อยหน้าร้าน', en: 'Featured Counter Phrases' },
        description: {
          th: 'กดที่การ์ดใดก็ได้เพื่อแปลเป็นภาษาที่เลือก พร้อมเปิดจอใหญ่และอ่านออกเสียงอัตโนมัติ',
          en: 'Tap any card to show its translation in large text and play audio immediately.',
        },
        side: 'top',
      },
      {
        element: '[data-tour="add-phrase-btn"]',
        title: { th: 'เพิ่มประโยคของร้านเอง', en: 'Add Custom Phrase' },
        description: {
          th: 'ร้านสามารถเพิ่มประโยคเมนูพิเศษหรือข้อความประจำร้านได้เอง แปล 3 ภาษาให้อัตโนมัติ',
          en: 'Add your own shop phrases — auto-translated across TH, EN, and RU.',
        },
        side: 'bottom',
      },
      {
        element: '[data-tour="all-phrases-btn"]',
        title: { th: 'ดูประโยคทั้งหมดแยกหมวดหมู่', en: 'Full Categorized Library' },
        description: {
          th: 'เปิดดูประโยคทั้งหมดแยกตามหมวด เช่น สั่งเครื่องดื่ม, ปรับรสชาติ, ชำระเงิน และจัดการหมวดหมู่ได้',
          en: 'Open the full categorized phrase library for ordering, customization, and payment.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'settings',
    label: { th: 'ประวัติการแปล & ตั้งค่าตัดเสียง', en: 'History & Noise Settings' },
    desc: { th: 'ดูย้อนหลังและปรับโหมดไมค์/เสียงอ่าน', en: 'Review history & tune mic sensitivity' },
    steps: [
      {
        element: '[data-tour="history-btn"]',
        title: { th: 'ประวัติการสนทนา', en: 'Translation History' },
        description: {
          th: 'เปิดดูประโยคที่เพิ่งแปลย้อนหลัง (ในโหมด Demo จะเก็บเฉพาะในเครื่องนี้เท่านั้น)',
          en: 'View recent translations. In Demo Mode, history stays local to your browser.',
        },
        side: 'bottom',
      },
      {
        element: '[data-tour="settings-btn"]',
        title: { th: 'ตั้งค่าไมค์ตัดเสียงและเสียงอ่าน', en: 'Noise Presets & TTS Voice' },
        description: {
          th: 'ปรับความไวไมค์ (เงียบ / ปกติ / เสียงดังหน้าร้าน), เปิด-ปิดอ่านออกเสียงอัตโนมัติ และเลือกเสียงอ่านได้',
          en: 'Configure quiet/normal/noisy counter mic presets, auto-speak, and preferred TTS voices.',
        },
        side: 'bottom',
      },
    ],
  },
];

function getInitialLang(): TourLang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'th' || saved === 'en') return saved;
  } catch {}
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('th')
    ? 'th'
    : 'en';
}

export function DemoTour() {
  const [lang, setLang] = useState<TourLang>(getInitialLang);
  const [menuOpen, setMenuOpen] = useState(false);
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);
  const activeFlowRef = useRef<string | null>(null);

  const startFlow = useCallback(
    (flowId: string, overrideLang?: TourLang, startIndex = 0) => {
      const flow = FLOWS.find((f) => f.id === flowId) ?? FLOWS[0];
      const useLang = overrideLang ?? lang;

      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }

      const steps: DriveStep[] = flow.steps
        .filter((s) => !s.element || document.querySelector(s.element))
        .map((s) => ({
          element: s.element,
          popover: {
            title: s.title[useLang],
            description: s.description[useLang],
            side: s.side ?? 'bottom',
            align: s.align ?? 'center',
          },
        }));

      if (steps.length === 0) return;

      activeFlowRef.current = flow.id;
      setMenuOpen(false);

      const d = driver({
        showProgress: true,
        animate: true,
        allowClose: true,
        overlayOpacity: 0.55,
        stagePadding: 6,
        nextBtnText: useLang === 'th' ? 'ถัดไป →' : 'Next →',
        prevBtnText: useLang === 'th' ? '← ย้อนกลับ' : '← Back',
        doneBtnText: useLang === 'th' ? 'เสร็จสิ้น' : 'Done',
        progressText: useLang === 'th' ? '{{current}} / {{total}}' : '{{current}} of {{total}}',
        steps,
        onDestroyed: () => {
          activeFlowRef.current = null;
          driverRef.current = null;
        },
      });

      driverRef.current = d;
      d.drive(Math.min(startIndex, steps.length - 1));
    },
    [lang],
  );

  const toggleLang = (next: TourLang) => {
    setLang(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {}
    if (activeFlowRef.current && driverRef.current) {
      const idx = driverRef.current.getActiveIndex() ?? 0;
      startFlow(activeFlowRef.current, next, idx);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedFlow = params.get('tour');
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN_KEY) === '1';
    } catch {}

    if (requestedFlow || !seen) {
      const timer = window.setTimeout(() => {
        try {
          localStorage.setItem(SEEN_KEY, '1');
        } catch {}
        startFlow(requestedFlow || 'quick');
      }, 650);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [startFlow]);

  useEffect(() => {
    return () => {
      driverRef.current?.destroy();
    };
  }, []);

  return (
    <div className="fixed right-3 bottom-32 z-50 flex flex-col items-end gap-2 sm:right-5 sm:bottom-36">
      {menuOpen && (
        <div className="w-72 rounded-2xl border border-black/10 bg-white/95 p-3 shadow-2xl backdrop-blur-xl sm:w-80">
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
              <Compass className="h-4 w-4 text-[#0071E3]" />
              <span>{lang === 'th' ? 'คู่มือทดลองใช้งาน (Demo)' : 'Interactive Demo Guide'}</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="flex rounded-full bg-black/[0.06] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => toggleLang('th')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 transition-colors ${
                    lang === 'th' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                  }`}
                >
                  TH
                </button>
                <button
                  type="button"
                  onClick={() => toggleLang('en')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 transition-colors ${
                    lang === 'en' ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                  }`}
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close guide menu"
                className="cursor-pointer rounded-full p-1 text-[#6E6E73] hover:bg-black/5 hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {FLOWS.map((flow) => (
              <button
                key={flow.id}
                type="button"
                onClick={() => startFlow(flow.id)}
                className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-[#0071E3]/20 hover:bg-[#0071E3]/[0.06]"
              >
                <Play className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-[#0071E3] text-[#0071E3]" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1D1D1F]">{flow.label[lang]}</div>
                  <div className="text-[11px] text-[#6E6E73]">{flow.desc[lang]}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-white/95 px-3.5 py-2 text-xs font-bold text-[#0071E3] shadow-lg backdrop-blur-md transition-all hover:scale-[1.03] hover:bg-[#0071E3] hover:text-white active:scale-[0.98]"
      >
        <Compass className="h-4 w-4 shrink-0" />
        <span>{lang === 'th' ? 'คู่มือทัวร์' : 'Tour Guide'}</span>
        <span className="rounded-full bg-[#0071E3]/10 px-1.5 py-0.5 text-[10px] uppercase">
          {lang}
        </span>
      </button>
    </div>
  );
}
