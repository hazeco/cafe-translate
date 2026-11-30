import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { Compass, Play, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type TourLang = 'th' | 'en';
type BiText = { th: string; en: string };
type CategoryId = 'all' | 'translate' | 'phrases' | 'tools';

interface TourStepDef {
  element?: string;
  title: BiText;
  description: BiText;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  beforeStep?: () => void;
}

interface TourFlow {
  id: string;
  category: Exclude<CategoryId, 'all'>;
  label: BiText;
  desc: BiText;
  steps: TourStepDef[];
}

export interface DemoTourActions {
  openKeyboard: () => void;
  closeModals: () => void;
  openPhrasesLibrary: () => void;
  openAddPhrase: () => void;
  openHistory: () => void;
  openSettings: () => void;
}

const LANG_KEY = 'cafe_translate_tour_lang';
const SEEN_KEY = 'cafe_translate_tour_seen_v2';

const TABS: { id: CategoryId; label: BiText }[] = [
  { id: 'all', label: { th: 'ทั้งหมด', en: 'All' } },
  { id: 'translate', label: { th: 'แปลภาษา', en: 'Translate' } },
  { id: 'phrases', label: { th: 'คลังประโยค', en: 'Phrases' } },
  { id: 'tools', label: { th: 'ตั้งค่า/ประวัติ', en: 'Tools' } },
];

function buildFlows(actions: DemoTourActions): TourFlow[] {
  return [
    {
      id: 'quick',
      category: 'translate',
      label: { th: 'ภาพรวมทั้งหมด (Quick Tour)', en: 'Quick Overview Tour' },
      desc: { th: '4 จุดสำคัญของแอปใน 15 วินาที', en: '4 core highlights in 15 seconds' },
      steps: [
        {
          element: '[data-tour="lang-switch"]',
          title: { th: '1. ล็อกคู่ภาษา ไทย ↔ EN / RU', en: '1. Lock TH ↔ EN / RU' },
          description: {
            th: 'เลือกภาษาที่ลูกค้าใช้ ระบบสลับทิศแปลให้อัตโนมัติตามคนที่พูด ไม่ต้องกดสลับภาษาไปมา',
            en: 'Pick English or Russian — translation direction flips automatically based on who speaks.',
          },
          side: 'bottom',
        },
        {
          element: '[data-tour="translation-cards"]',
          title: { th: '2. การ์ดต้นฉบับ & คำแปลตัวใหญ่', en: '2. Dual Translation Cards' },
          description: {
            th: 'เห็นทั้งข้อความต้นฉบับ (แก้ไข/แปลใหม่ได้) และคำแปลตัวใหญ่ พร้อมปุ่มอ่านออกเสียงและขยายเต็มจอ',
            en: 'Original speech (editable) alongside large-print translation with TTS playback and fullscreen display.',
          },
          side: 'bottom',
        },
        {
          element: '[data-tour="quick-phrases"]',
          title: { th: '3. คลังประโยคหน้าร้าน 1 แตะ', en: '3. 1-Tap Counter Phrasebook' },
          description: {
            th: 'แตะประโยคที่ใช้บ่อย (หวานน้อย, แยกน้ำแข็ง, สแกนจ่าย) เพื่อขึ้นจอใหญ่พร้อมอ่านออกเสียงทันที',
            en: 'Tap common counter phrases for instant fullscreen display and voice playback.',
          },
          side: 'top',
        },
        {
          element: '[data-tour="mic-dock"]',
          title: { th: '4. ปุ่มไมค์แปลเสียงเรียลไทม์', en: '4. Real-Time Voice Mic' },
          description: {
            th: 'แตะเพื่อพูดไทย อังกฤษ หรือรัสเซีย ขับเคลื่อนด้วย Groq Whisper STT + LLM บริบทคาเฟ่',
            en: 'Tap to speak TH, EN, or RU — powered by Groq Whisper STT and cafe-context LLM.',
          },
          side: 'top',
        },
      ],
    },
    {
      id: 'voice-translation',
      category: 'translate',
      label: { th: 'แปลเสียง & แก้ไขต้นฉบับ', en: 'Voice STT & Live Editing' },
      desc: { th: 'พูดด้วยไมค์, แปลอัตโนมัติ และแก้คำต้นฉบับ', en: 'Speak via mic, auto-detect, and edit text' },
      steps: [
        {
          element: '[data-tour="lang-switch"]',
          title: { th: 'เลือกภาษาคู่สนทนา (EN / RU)', en: 'Select Customer Language' },
          description: {
            th: 'ล็อกภาษาคู่สนทนาเพื่อให้แปลศัพท์คาเฟ่ (เช่น หวาน 25%, นมโอ๊ต) เป็นธรรมชาติที่สุด',
            en: 'Lock EN or RU so cafe vocabulary (sweetness, oat milk, iced/hot) translates naturally.',
          },
          side: 'bottom',
        },
        {
          element: '[data-tour="mic-dock"]',
          title: { th: 'แตะปุ่มไมค์เพื่อเริ่มฟัง', en: 'Tap Mic Dock to Listen' },
          description: {
            th: 'พูดต่อประโยคได้เรื่อยๆ มีตัววัดระดับเสียง และส่งแปลอัตโนมัติทันทีที่เว้นจังหวะหรือกดหยุด',
            en: 'Speak continuously with live mic level indicator; chunks transcribe & translate automatically.',
          },
          side: 'top',
        },
        {
          element: '[data-tour="original-card"]',
          title: { th: 'การ์ดต้นฉบับ (แก้ไขแล้วแปลใหม่ได้)', en: 'Editable Original Card' },
          description: {
            th: 'หากเสียงรอบข้างทำให้คำเพี้ยน สามารถกด "แก้ไข" เพื่อแก้ข้อความแล้วสั่งแปลใหม่ได้ทันที',
            en: 'If background noise mishears a word, tap Edit to fix the transcript and re-translate.',
          },
          side: 'bottom',
        },
      ],
    },
    {
      id: 'noisy-keyboard',
      category: 'translate',
      label: { th: 'พิมพ์แปลตอนหน้าร้านเสียงดัง', en: 'Noisy Counter Text Input' },
      desc: { th: 'เปิดช่องพิมพ์ข้อความแทนไมค์เวลาเสียงดัง', en: 'Type & translate when espresso machines are loud' },
      steps: [
        {
          element: '[data-tour="keyboard-toggle"]',
          title: { th: 'โหมดพิมพ์ข้อความ (Fallback)', en: 'Keyboard Fallback Toggle' },
          description: {
            th: 'เมื่อเสียงเครื่องชงกาแฟหรือลมทะเลดังเกินไป กดปุ่มนี้เพื่อเปิดช่องพิมพ์ข้อความแปล',
            en: 'When counter noise is too loud for speech, tap here to expand the text input.',
          },
          side: 'bottom',
          beforeStep: () => actions.openKeyboard(),
        },
        {
          element: '[data-tour="keyboard-form"]',
          title: { th: 'พิมพ์ได้ทั้งไทย อังกฤษ รัสเซีย', en: 'Type TH, EN, or RU' },
          description: {
            th: 'พิมพ์ข้อความแล้วกด "แปล" ระบบจะตรวจจับภาษาและแปลพร้อมอ่านออกเสียงเหมือนพูดด้วยไมค์ทุกประการ',
            en: 'Type in any of the 3 languages and hit Translate — auto-detects direction and speaks aloud.',
          },
          side: 'top',
        },
      ],
    },
    {
      id: 'tts-fullscreen',
      category: 'translate',
      label: { th: 'อ่านออกเสียง & ยื่นจอให้ลูกค้าดู', en: 'TTS Voice & Fullscreen Flip' },
      desc: { th: 'ระบบเสียงอ่าน 3 ภาษา (รวม Russian Fallback)', en: '3-language TTS & large customer screen' },
      steps: [
        {
          element: '[data-tour="translated-card"]',
          title: { th: 'การ์ดคำแปลตัวใหญ่', en: 'Hero Translated Card' },
          description: {
            th: 'ออกแบบตัวอักษรขนาดใหญ่พิเศษให้อ่านง่ายจากระยะเคาน์เตอร์แม้ลูกค้ายืนห่าง',
            en: 'Extra-large typography designed for quick counter readability.',
          },
          side: 'bottom',
        },
        {
          element: '[data-tour="card-actions"]',
          title: { th: 'ปุ่มอ่านออกเสียง & ยื่นให้ลูกค้าดู', en: 'Speak Aloud & Fullscreen Display' },
          description: {
            th: 'กด "อ่านออกเสียง" เพื่อเล่นเสียง TTS (รองรับ fallback เสียงรัสเซียบนอุปกรณ์ที่ไม่มีเสียง RU) หรือกด "ยื่นให้ลูกค้าดู" เพื่อขยายเต็มหน้าจอ',
            en: 'Play TTS audio (with automatic Russian audio fallback) or expand Fullscreen to show your customer.',
          },
          side: 'top',
        },
      ],
    },
    {
      id: 'quick-phrases',
      category: 'phrases',
      label: { th: 'ประโยคหน้าร้าน 1 แตะ', en: '1-Tap Quick Phrases' },
      desc: { th: 'กดปุ๊บขึ้นจอใหญ่พร้อมเสียงอ่านทันที', en: 'Instant fullscreen + voice for common orders' },
      steps: [
        {
          element: '[data-tour="quick-phrases"]',
          title: { th: 'ประโยคที่ใช้บ่อยที่สุด 5 ประโยค', en: 'Top 5 Counter Phrases' },
          description: {
            th: 'แตะการ์ดใดก็ได้ เช่น "รับหวานเท่าไหร่ดีคะ" หรือ "สแกนจ่ายตรงนี้" ระบบจะแสดงคำแปลเต็มจอและอ่านออกเสียงทันที',
            en: 'Tap any featured card to immediately open Fullscreen Display and speak the translation.',
          },
          side: 'top',
        },
        {
          element: '[data-tour="all-phrases-btn"]',
          title: { th: 'ดูคลังประโยคทั้งหมดแยกหมวดหมู่', en: 'Full Categorized Library' },
          description: {
            th: 'กดเพื่อเปิดคลังประโยคทั้งหมด แยกหมวดสั่งเครื่องดื่ม ปรับความหวาน ชำระเงิน และสร้างหมวดหมู่เพิ่มได้',
            en: 'Browse all phrases by category (Ordering, Sweetness, Payment) and manage custom categories.',
          },
          side: 'top',
        },
      ],
    },
    {
      id: 'custom-phrase',
      category: 'phrases',
      label: { th: 'เพิ่มประโยคของร้านเอง', en: 'Add Custom Shop Phrases' },
      desc: { th: 'เพิ่มประโยคเมนูพิเศษ แปล 3 ภาษาอัตโนมัติ', en: 'Create custom phrases auto-translated to TH/EN/RU' },
      steps: [
        {
          element: '[data-tour="add-phrase-btn"]',
          title: { th: 'ปุ่มเพิ่มประโยคใหม่ (+ เพิ่มประโยค)', en: 'Add Custom Phrase Button' },
          description: {
            th: 'พิมพ์ประโยคภาษาไทยของร้านเอง เช่น เมนูซิกเนเจอร์หรือโปรโมชัน — กดให้ AI แปลเป็น EN และ RU ให้อัตโนมัติแล้วบันทึกเก็บไว้ใช้ได้ตลอด',
            en: 'Add shop-specific phrases or specials — AI auto-translates into EN & RU and saves to your library.',
          },
          side: 'bottom',
        },
      ],
    },
    {
      id: 'history-settings',
      category: 'tools',
      label: { th: 'ประวัติการแปล & ตั้งค่าตัดเสียง', en: 'History & Noise Filter Settings' },
      desc: { th: 'ดูย้อนหลัง, ปรับโหมดไมค์ และเลือกเสียง TTS', en: 'Review logs, tune mic presets & TTS voices' },
      steps: [
        {
          element: '[data-tour="history-btn"]',
          title: { th: 'ประวัติการแปลย้อนหลัง', en: 'Translation History Sheet' },
          description: {
            th: 'เปิดดูประโยคที่แปลไปล่าสุด กดฟังซ้ำหรือคัดลอกได้ (ในโหมด Demo ประวัติเก็บเฉพาะในเบราว์เซอร์ของคุณ)',
            en: 'Review recent translations, replay audio, or clear history (stored locally in Demo Mode).',
          },
          side: 'bottom',
        },
        {
          element: '[data-tour="settings-btn"]',
          title: { th: 'ตั้งค่าตัดเสียงรบกวน & เสียงอ่าน', en: 'Noise Presets & Voice Settings' },
          description: {
            th: 'เลือกโหมดความไวไมค์ (เงียบ / ปกติ / เสียงดังหน้าร้าน), เปิด-ปิดอ่านออกเสียงอัตโนมัติ และทดสอบเสียงอ่านแต่ละภาษาได้ที่นี่',
            en: 'Switch Quiet / Normal / Noisy counter mic presets, toggle auto-speak, and test TH/EN/RU TTS voices.',
          },
          side: 'bottom',
        },
      ],
    },
  ];
}

function getInitialLang(): TourLang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'th' || saved === 'en') return saved;
  } catch {}
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('th')
    ? 'th'
    : 'en';
}

export function DemoTour({ actions }: { actions: DemoTourActions }) {
  const [lang, setLang] = useState<TourLang>(getInitialLang);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<CategoryId>('all');
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);
  const activeFlowRef = useRef<string | null>(null);

  const flows = useMemo(() => buildFlows(actions), [actions]);
  const visibleFlows = useMemo(
    () => (activeTab === 'all' ? flows : flows.filter((f) => f.category === activeTab)),
    [activeTab, flows],
  );

  const startFlow = useCallback(
    (flowId: string, overrideLang?: TourLang, startIndex = 0) => {
      const flow = flows.find((f) => f.id === flowId) ?? flows[0];
      const useLang = overrideLang ?? lang;

      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }

      actions.closeModals();
      flow.steps[startIndex]?.beforeStep?.();

      const run = () => {
        const steps: DriveStep[] = flow.steps
          .filter((s) => !s.element || document.querySelector(s.element))
          .map((s) => ({
            element: s.element,
            onHighlightStarted: () => {
              s.beforeStep?.();
            },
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
      };

      window.setTimeout(run, flow.steps[startIndex]?.beforeStep ? 250 : 30);
    },
    [actions, flows, lang],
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
        <div className="w-80 rounded-2xl border border-black/10 bg-white/95 p-3 shadow-2xl backdrop-blur-xl sm:w-88">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F]">
              <Compass className="h-4 w-4 text-[#0071E3]" />
              <span>{lang === 'th' ? 'คู่มือทุกฟีเจอร์ (7 Flows)' : 'All Features Guide (7 Flows)'}</span>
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

          <div className="mb-2 flex gap-1 overflow-x-auto pb-0.5">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-black/[0.05] text-[#6E6E73] hover:bg-black/10'
                }`}
              >
                {tab.label[lang]}
              </button>
            ))}
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto pr-0.5">
            {visibleFlows.map((flow) => (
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
        <span>{lang === 'th' ? 'คู่มือทุกฟีเจอร์' : 'Feature Guide'}</span>
        <span className="rounded-full bg-[#0071E3]/10 px-1.5 py-0.5 text-[10px] uppercase">
          {lang}
        </span>
      </button>
    </div>
  );
}
