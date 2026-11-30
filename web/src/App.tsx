import {
  ArrowRight,
  Check,
  Coffee,
  History,
  Keyboard,
  Maximize2,
  Mic,
  Pencil,
  Plus,
  Send,
  Settings,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AddPhraseDialog } from '@/components/AddPhraseDialog';
import { DemoTour } from '@/components/DemoTour';
import { FullscreenDisplay } from '@/components/FullscreenDisplay';
import { HistorySheet } from '@/components/HistorySheet';
import { PhrasesLibrarySheet } from '@/components/PhrasesLibrarySheet';
import { SettingsDialog } from '@/components/SettingsDialog';
import { SplashScreen } from '@/components/SplashScreen';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createCategoryRemote,
  createPhraseRemote,
  deleteCategoryRemote,
  deletePhraseRemote,
  fetchCustomPhrasesRemote,
  sendAudioChunk,
  translateText,
} from '@/lib/api';
import { CafeAudioRecorder } from '@/lib/audio';
import {
  loadCustomCategories,
  loadCustomPhrases,
  type PhraseCategory,
  phraseTextFor,
  type QuickPhrase,
  saveCustomCategories,
  saveCustomPhrases,
} from '@/lib/phrases';
import {
  type AppSettings,
  appendLocalHistory,
  IS_DEMO_MODE,
  loadLocalHistory,
  loadSettings,
  saveSettings,
} from '@/lib/storage';
import {
  speakText,
  stopSpeaking,
  subscribeSpeaking,
  unlockTts,
} from '@/lib/tts';
import { cn, type HistoryItem, type LangCode, langLabel } from '@/lib/utils';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [customCategories, setCustomCategories] = useState<PhraseCategory[]>(
    () => loadCustomCategories(),
  );
  const [customPhrases, setCustomPhrases] = useState<QuickPhrase[]>(() =>
    loadCustomPhrases(),
  );
  const [loadingPhrases, setLoadingPhrases] = useState(false);
  const [localHistory, setLocalHistory] = useState<HistoryItem[]>(() =>
    loadLocalHistory(),
  );

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [status, setStatus] = useState('แตะปุ่มไมค์ด้านล่างเพื่อเริ่มพูด');
  const [errorMsg, setErrorMsg] = useState('');

  const [original, setOriginal] = useState('');
  const [translated, setTranslated] = useState('');
  const [sourceLang, setSourceLang] = useState<LangCode | ''>('');
  const [targetLang, setTargetLang] = useState<LangCode>(settings.otherLang);

  const [manualText, setManualText] = useState('');
  const [editingOriginal, setEditingOriginal] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPhrasesLibrary, setShowPhrasesLibrary] = useState(false);
  const [showAddPhrase, setShowAddPhrase] = useState(false);
  const [addPhraseDefaultCat, setAddPhraseDefaultCat] = useState<
    string | undefined
  >(undefined);

  const recorderRef = useRef<CafeAudioRecorder | null>(null);
  const inFlightRef = useRef(false);
  const chunkQueueRef = useRef<Blob[]>([]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // เก็บข้อความสะสมระหว่างที่ไมค์เปิดอยู่ เพื่อให้พูดเว้นจังหวะแล้วต่อประโยคแปลแบบยาวได้
  const sessionTextRef = useRef('');
  const sessionLangRef = useRef<LangCode | ''>('');

  useEffect(() => {
    const unsub = subscribeSpeaking(setIsSpeaking);
    return () => {
      unsub();
      recorderRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  // ซิงค์หมวดหมู่และประโยคที่ร้านเพิ่มเองจาก D1 อัตโนมัติเมื่อเปิดแอพหรือเปลี่ยนรหัส
  useEffect(() => {
    if (!settings.appToken.trim()) return;
    let cancelled = false;
    setLoadingPhrases(true);
    void fetchCustomPhrasesRemote(settings)
      .then((res) => {
        if (cancelled || !res.dbEnabled) return;
        setCustomCategories(res.categories);
        saveCustomCategories(res.categories);
        setCustomPhrases(res.phrases);
        saveCustomPhrases(res.phrases);
      })
      .catch(() => {
        // ออฟไลน์หรือยังไม่ได้ตั้งค่ารหัส: ใช้แคชในเครื่องแทนได้ปกติ
      })
      .finally(() => {
        if (!cancelled) setLoadingPhrases(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.apiBaseUrl, settings.appToken]);

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    if (next.appToken.trim()) {
      setErrorMsg('');
    }
  };

  const handleOtherLangChange = (lang: 'en' | 'ru') => {
    const next = { ...settings, otherLang: lang };
    updateSettings(next);
    if (!original) {
      setTargetLang(lang);
    }
  };

  const speakWithEchoGuard = useCallback((text: string, lang: LangCode) => {
    const current = settingsRef.current;
    const voiceName =
      lang === 'en'
        ? current.voiceEn
        : lang === 'ru'
          ? current.voiceRu
          : current.voiceTh;
    speakText(text, lang, {
      voiceName,
      onStart: () => recorderRef.current?.setTtsSpeaking(true),
      onEnd: () => recorderRef.current?.setTtsSpeaking(false),
    });
  }, []);

  const handleAudioChunk = useCallback(
    async (wavBlob: Blob) => {
      chunkQueueRef.current.push(wavBlob);
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setProcessing(true);
      setErrorMsg('');

      try {
        while (chunkQueueRef.current.length > 0) {
          const nextBlob = chunkQueueRef.current.shift();
          if (!nextBlob) continue;

          const current = settingsRef.current;
          const res = await sendAudioChunk(current, nextBlob, current.otherLang, {
            previousText: sessionTextRef.current,
            previousSourceLang: sessionLangRef.current,
          });
          if (res.silent || !res.text) continue;

          sessionTextRef.current = res.text;
          sessionLangRef.current = res.sourceLang;

          setOriginal(res.text);
          setTranslated(res.translated);
          setSourceLang(res.sourceLang);
          setTargetLang(res.targetLang);
          setStatus('แปลเรียบร้อย — พูดต่อเพื่อต่อประโยค หรือแตะหยุดไมค์ได้เลย');

          const updated = appendLocalHistory({
            id: res.id ?? undefined,
            original: res.text,
            translated: res.translated,
            sourceLang: res.sourceLang,
            targetLang: res.targetLang,
            createdAt: res.createdAt,
          });
          setLocalHistory(updated);

          if (current.autoSpeak && res.translated) {
            speakWithEchoGuard(res.translated, res.targetLang);
          }
        }
      } catch (err) {
        chunkQueueRef.current = [];
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถแปลเสียงได้ กรุณาลองใหม่',
        );
      } finally {
        inFlightRef.current = false;
        setProcessing(false);
      }
    },
    [speakWithEchoGuard],
  );

  const startListening = async () => {
    unlockTts();
    stopSpeaking();
    setErrorMsg('');

    if (!settings.appToken.trim()) {
      setShowSettings(true);
      setErrorMsg('กรุณากรอกรหัสเข้าใช้งานร้านก่อนเริ่มใช้งาน');
      return;
    }

    try {
      const recorder = new CafeAudioRecorder();
      recorderRef.current = recorder;
      setEditingOriginal(false);
      chunkQueueRef.current = [];
      sessionTextRef.current = '';
      sessionLangRef.current = '';
      setOriginal('');
      setTranslated('');
      setSourceLang('');
      setTargetLang(settings.otherLang);

      await recorder.start({
        sensitivity: settings.micSensitivity,
        onChunk: (wav) => {
          void handleAudioChunk(wav);
        },
        onLevel: (lvl) => setMicLevel(lvl),
        onBargeIn: () => {
          stopSpeaking();
        },
      });

      setListening(true);
      setStatus(
        'กำลังฟังอยู่ พูดได้เลย (เว้นจังหวะแล้วพูดต่อได้ ระบบจะรวมประโยคให้)',
      );
    } catch (err) {
      setListening(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเปิดไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมค์ใน Safari',
      );
    }
  };

  const stopListening = () => {
    recorderRef.current?.stop((finalWav) => {
      void handleAudioChunk(finalWav);
    });
    recorderRef.current = null;
    setListening(false);
    setMicLevel(0);
    setStatus('หยุดฟังแล้ว แตะปุ่มไมค์เพื่อเริ่มประโยคใหม่');
  };

  const startEditingOriginal = () => {
    // หยุดฟังไมค์ทันทีเมื่อกดแก้ไขข้อความต้นฉบับ
    if (listening) {
      recorderRef.current?.stop();
      recorderRef.current = null;
      setListening(false);
      setMicLevel(0);
    }
    stopSpeaking();
    setEditDraft(original);
    setEditingOriginal(true);
    setStatus('กำลังแก้ไขข้อความต้นฉบับ (หยุดฟังไมค์ชั่วคราว)');
  };

  const cancelEditingOriginal = () => {
    setEditingOriginal(false);
    setEditDraft('');
    setStatus('ยกเลิกการแก้ไขแล้ว');
  };

  const submitEditedOriginal = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockTts();
    setErrorMsg('');
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setErrorMsg('กรุณากรอกข้อความที่ต้องการแปล');
      return;
    }
    if (!settings.appToken.trim()) {
      setShowSettings(true);
      setErrorMsg('กรุณากรอกรหัสเข้าใช้งานร้านก่อนแปลข้อความ');
      return;
    }

    setProcessing(true);
    setEditingOriginal(false);
    setStatus('กำลังแปลข้อความที่แก้ไขใหม่...');
    try {
      const res = await translateText(
        settings,
        trimmed,
        settings.otherLang,
        true,
      );
      sessionTextRef.current = res.text;
      sessionLangRef.current = res.sourceLang;
      setOriginal(res.text);
      setTranslated(res.translated);
      setSourceLang(res.sourceLang);
      setTargetLang(res.targetLang);
      setStatus('แปลข้อความที่แก้ไขเรียบร้อย');

      const updated = appendLocalHistory({
        id: res.id ?? undefined,
        original: res.text,
        translated: res.translated,
        sourceLang: res.sourceLang,
        targetLang: res.targetLang,
        createdAt: res.createdAt,
      });
      setLocalHistory(updated);

      if (settings.autoSpeak && res.translated) {
        speakWithEchoGuard(res.translated, res.targetLang);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'แปลข้อความไม่สำเร็จ');
    } finally {
      setProcessing(false);
    }
  };

  const handleManualTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockTts();
    setErrorMsg('');
    const trimmed = manualText.trim();
    if (!trimmed) {
      setErrorMsg('กรุณาพิมพ์ข้อความที่ต้องการแปล');
      return;
    }
    if (!settings.appToken.trim()) {
      setShowSettings(true);
      setErrorMsg('กรุณากรอกรหัสเข้าใช้งานร้านก่อนแปลข้อความ');
      return;
    }

    setProcessing(true);
    setStatus('กำลังแปลข้อความ...');
    try {
      const res = await translateText(
        settings,
        trimmed,
        settings.otherLang,
        true,
      );
      setOriginal(res.text);
      setTranslated(res.translated);
      setSourceLang(res.sourceLang);
      setTargetLang(res.targetLang);
      setManualText('');
      setStatus('แปลเรียบร้อย');

      const updated = appendLocalHistory({
        id: res.id ?? undefined,
        original: res.text,
        translated: res.translated,
        sourceLang: res.sourceLang,
        targetLang: res.targetLang,
        createdAt: res.createdAt,
      });
      setLocalHistory(updated);

      if (settings.autoSpeak && res.translated) {
        speakWithEchoGuard(res.translated, res.targetLang);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'แปลข้อความไม่สำเร็จ');
    } finally {
      setProcessing(false);
    }
  };

  const handleSelectPhrase = (phrase: QuickPhrase) => {
    unlockTts();
    setErrorMsg('');
    const translatedPhrase = phraseTextFor(phrase, settings.otherLang);
    setOriginal(phrase.th);
    setTranslated(translatedPhrase);
    setSourceLang('th');
    setTargetLang(settings.otherLang);
    setStatus('ประโยคที่ใช้บ่อย — กำลังอ่านออกเสียง');

    const updated = appendLocalHistory({
      original: phrase.th,
      translated: translatedPhrase,
      sourceLang: 'th',
      targetLang: settings.otherLang,
    });
    setLocalHistory(updated);
    speakWithEchoGuard(translatedPhrase, settings.otherLang);

    // Smooth scroll กลับไปด้านบนให้เห็นคำแปลตัวใหญ่ทันที
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddCategory = (name: string) => {
    const optimistic: PhraseCategory = {
      id: `cat-${Date.now()}`,
      name,
      custom: true,
    };
    const next = [...customCategories, optimistic];
    setCustomCategories(next);
    saveCustomCategories(next);

    if (settings.appToken.trim()) {
      void createCategoryRemote(settings, name)
        .then((saved) => {
          setCustomCategories((prev) => {
            const updated = prev.map((c) => (c.id === optimistic.id ? saved : c));
            saveCustomCategories(updated);
            return updated;
          });
        })
        .catch(() => {
          // เก็บไว้ในเครื่องก่อน
        });
    }
  };

  const handleDeleteCategory = (id: string) => {
    const nextCats = customCategories.filter((c) => c.id !== id);
    const nextPhrases = customPhrases.filter((p) => p.categoryId !== id);
    setCustomCategories(nextCats);
    saveCustomCategories(nextCats);
    setCustomPhrases(nextPhrases);
    saveCustomPhrases(nextPhrases);
    if (settings.appToken.trim()) {
      void deleteCategoryRemote(settings, id).catch(() => {});
    }
  };

  const handleAddCustomPhrase = (phrase: QuickPhrase) => {
    const next = [phrase, ...customPhrases];
    setCustomPhrases(next);
    saveCustomPhrases(next);

    if (settings.appToken.trim()) {
      void createPhraseRemote(settings, phrase)
        .then((saved) => {
          setCustomPhrases((prev) => {
            const updated = prev.map((p) => (p.id === phrase.id ? saved : p));
            saveCustomPhrases(updated);
            return updated;
          });
        })
        .catch(() => {
          // เก็บไว้ในเครื่องก่อน
        });
    }
  };

  const handleDeleteCustomPhrase = (id: string) => {
    const next = customPhrases.filter((p) => p.id !== id);
    setCustomPhrases(next);
    saveCustomPhrases(next);
    if (settings.appToken.trim()) {
      void deletePhraseRemote(settings, id).catch(() => {});
    }
  };

  // ข้อมูลหมวดหมู่และประโยคทั้งหมดมาจาก Cloudflare D1 (แคชในเครื่องเผื่อตอนออฟไลน์)
  const allCategories = customCategories;
  const allPhrases = customPhrases;
  // หน้าหลักแสดง 5 ประโยคแรก (ปักหมุดมาก่อน) + การ์ดที่ 6 "ดูประโยคทั้งหมด"
  const featuredPhrases = [
    ...allPhrases.filter((p) => p.pinned),
    ...allPhrases.filter((p) => !p.pinned),
  ].slice(0, 5);

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F5F7] text-[#1D1D1F]">
      <SplashScreen />
      {/* Minimal Apple-style Top Bar */}
      <header className="safe-top sticky top-0 z-30 border-b border-black/[0.06] bg-[#F5F5F7]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 pb-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D1D1F] text-white shadow-xs sm:h-9 sm:w-9">
              <Coffee className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight tracking-tight sm:text-lg">
                Cafe Translate
              </h1>
              <p className="hidden truncate text-xs text-[#6E6E73] min-[380px]:block">
                แปลภาษาหน้าร้าน ไทย • EN • RU
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              data-tour="history-btn"
              onClick={() => setShowHistory(true)}
              className="h-9 gap-1.5 px-2.5 text-xs hover:border-black/20 sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <History className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              ประวัติ
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-tour="settings-btn"
              onClick={() => setShowSettings(true)}
              className="h-9 gap-1.5 px-2.5 text-xs hover:border-black/20 sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <Settings className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              ตั้งค่า
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-3.5 px-3 pt-3.5 pb-44 sm:space-y-4 sm:px-6 sm:pt-4">
        {/* Onboarding Banner if Shop Code Not Configured */}
        {!settings.appToken.trim() && (
          <Card className="border-[#0071E3]/25 bg-[#0071E3]/[0.06] p-4 transition-all">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-base font-bold text-[#1D1D1F]">
                  กรอกรหัสเข้าใช้งานร้านครั้งแรก
                </p>
                <p className="text-sm text-[#6E6E73]">
                  ใส่ครั้งเดียว ระบบจะจำไว้ให้ใช้งานได้ทันทีตลอดไป
                </p>
              </div>
              <Button size="sm" onClick={() => setShowSettings(true)}>
                เปิดหน้าตั้งค่า
              </Button>
            </div>
          </Card>
        )}

        {/* Language Segmented Control with Smooth iOS Sliding Pill */}
        <section data-tour="lang-switch" className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#1D1D1F] sm:text-base">
            ลูกค้าพูดภาษา
          </span>
          <div className="relative grid shrink-0 grid-cols-2 rounded-full bg-black/[0.06] p-1">
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                settings.otherLang === 'ru' && 'translate-x-full',
              )}
            />
            <button
              type="button"
              onClick={() => handleOtherLangChange('en')}
              className={cn(
                'relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-center text-sm font-semibold transition-colors duration-200 sm:px-5 sm:py-2 sm:text-base',
                settings.otherLang === 'en'
                  ? 'text-[#1D1D1F]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]',
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => handleOtherLangChange('ru')}
              className={cn(
                'relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-center text-sm font-semibold transition-colors duration-200 sm:px-5 sm:py-2 sm:text-base',
                settings.otherLang === 'ru'
                  ? 'text-[#1D1D1F]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]',
              )}
            >
              Русский
            </button>
          </div>
        </section>

        {/* Error Alert */}
        {errorMsg && (
          <div className="animate-fade-in flex items-center justify-between gap-2 rounded-2xl bg-[#FF3B30]/10 px-4 py-3 text-sm font-semibold text-[#FF3B30]">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              aria-label="ปิดแจ้งเตือน"
              className="cursor-pointer rounded-full p-1 transition-colors hover:bg-[#FF3B30]/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Dual Translation Cards (Responsive 1 col mobile / 2 col desktop) */}
        <section data-tour="translation-cards" className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Card 1: Original (Editable - pauses/stops mic immediately) */}
          <Card data-tour="original-card" className="flex flex-col justify-between p-4 transition-shadow duration-200 hover:shadow-md sm:p-5">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Badge>ต้นฉบับ • {langLabel(sourceLang)}</Badge>
                {original && !editingOriginal && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={startEditingOriginal}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#0071E3] transition-colors hover:text-[#0077ED]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sessionTextRef.current = '';
                        sessionLangRef.current = '';
                        setOriginal('');
                        setTranslated('');
                        setSourceLang('');
                      }}
                      className="cursor-pointer text-xs font-semibold text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
                    >
                      ล้าง
                    </button>
                  </div>
                )}
              </div>

              {editingOriginal ? (
                <form onSubmit={submitEditedOriginal} className="space-y-2.5">
                  <textarea
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    autoFocus
                    className="w-full resize-none rounded-2xl border border-[#0071E3] bg-[#F5F5F7] p-3 text-lg font-medium text-[#1D1D1F] focus:bg-white focus:outline-none"
                    placeholder="แก้ไขข้อความต้นฉบับ..."
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={cancelEditingOriginal}
                      className="h-9 px-3.5 text-sm"
                    >
                      ยกเลิก
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={processing || !editDraft.trim()}
                      className="h-9 gap-1 px-4 text-sm"
                    >
                      <Check className="h-4 w-4" />
                      แปลใหม่
                    </Button>
                  </div>
                </form>
              ) : (
                <p
                  className={cn(
                    'min-h-[2.75rem] text-xl font-medium leading-snug tracking-tight transition-opacity duration-200 sm:text-2xl',
                    original ? 'text-[#1D1D1F]' : 'text-[#86868B]',
                  )}
                >
                  {original || 'พูดภาษาไทย อังกฤษ หรือรัสเซียได้เลย...'}
                </p>
              )}
            </div>
          </Card>

          {/* Card 2: Translated (Hero Output for Customer) */}
          <Card data-tour="translated-card" className="flex flex-col justify-between border-[#0071E3]/15 p-4 transition-shadow duration-200 hover:shadow-md sm:p-5">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Badge className="bg-[#0071E3]/10 text-[#0071E3]">
                  คำแปล • {langLabel(targetLang)}
                </Badge>
                {processing && (
                  <span className="text-xs font-semibold text-[#0071E3]">
                    กำลังแปล...
                  </span>
                )}
              </div>

              {processing && !translated ? (
                <div className="min-h-[3.25rem] space-y-2.5 py-1">
                  <Skeleton className="h-6 w-4/5 rounded-lg bg-[#0071E3]/15 sm:h-8" />
                  <Skeleton className="h-6 w-3/5 rounded-lg bg-[#0071E3]/10 sm:h-8" />
                </div>
              ) : (
                <p
                  className={cn(
                    'min-h-[3.25rem] text-2xl font-bold leading-snug tracking-tight sm:text-4xl',
                    translated ? 'text-[#1D1D1F]' : 'text-[#86868B]',
                  )}
                >
                  {translated || 'คำแปลตัวใหญ่จะขึ้นตรงนี้'}
                </p>
              )}
            </div>

            <div data-tour="card-actions" className="mt-4 grid grid-cols-2 gap-2">
              {isSpeaking ? (
                <Button
                  variant="destructive"
                  onClick={stopSpeaking}
                  className="h-11 gap-1.5 px-2.5 text-sm sm:h-12 sm:px-4 sm:text-base"
                >
                  <Square className="h-4 w-4 shrink-0 fill-current" />
                  <span className="truncate">หยุดเสียง</span>
                </Button>
              ) : (
                <Button
                  variant="default"
                  onClick={() => {
                    unlockTts();
                    speakWithEchoGuard(translated, targetLang);
                  }}
                  disabled={!translated}
                  className="h-11 gap-1.5 px-2.5 text-sm sm:h-12 sm:px-4 sm:text-base"
                >
                  <Volume2 className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                  <span className="truncate">อ่านออกเสียง</span>
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => setShowFullscreen(true)}
                disabled={!translated}
                className="h-11 gap-1.5 px-2.5 text-sm sm:h-12 sm:px-4 sm:text-base"
              >
                <Maximize2 className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                <span className="truncate">ยื่นให้ลูกค้าดู</span>
              </Button>
            </div>
          </Card>
        </section>

        {/* Fallback Text Input (Smooth Accordion for Noisy Cafe Moments) */}
        <section>
          <button
            type="button"
            data-tour="keyboard-toggle"
            onClick={() => setShowKeyboard((s) => !s)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-black/[0.06] bg-white px-4 py-3 text-sm font-semibold text-[#6E6E73] transition-all duration-200 hover:border-black/15 hover:text-[#1D1D1F] hover:shadow-xs sm:text-base"
          >
            <Keyboard className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
            <span className="truncate">
              {showKeyboard ? 'ซ่อนช่องพิมพ์ข้อความ' : 'พิมพ์ข้อความแปล (เวลาเสียงดัง)'}
            </span>
          </button>

          <div
            className={cn(
              'grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
              showKeyboard
                ? 'mt-2.5 grid-rows-[1fr] opacity-100'
                : 'mt-0 grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <Card data-tour="keyboard-form" className="p-3">
                <form onSubmit={handleManualTranslate} className="flex gap-2">
                  <Input
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="พิมพ์ภาษาไทย อังกฤษ หรือรัสเซีย..."
                    maxLength={2000}
                  />
                  <Button
                    type="submit"
                    disabled={processing || !manualText.trim()}
                    className="shrink-0 px-4 sm:px-5"
                  >
                    <Send className="h-4 w-4 sm:h-5 sm:w-5" />
                    แปล
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </section>

        {/* Quick Cafe Phrases: 5 Cards + 6th "View All" Card (2 per row on mobile, 3 per row on desktop) */}
        <section data-tour="quick-phrases" className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
                ประโยคที่ใช้บ่อย
              </h2>
              <p className="text-xs text-[#6E6E73] sm:text-sm">
                แตะเพื่อขึ้นจอใหญ่พร้อมอ่านออกเสียง
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              data-tour="add-phrase-btn"
              onClick={() => {
                setAddPhraseDefaultCat(undefined);
                setShowAddPhrase(true);
              }}
              className="h-9 shrink-0 gap-1 px-3 text-xs hover:border-black/20 sm:h-10 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              เพิ่มประโยค
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {loadingPhrases && allPhrases.length === 0 ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex min-h-[104px] flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-3.5"
                >
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-5/6 rounded-lg" />
                    <Skeleton className="h-4 w-2/3 rounded-lg" />
                  </div>
                  <Skeleton className="mt-3 h-3 w-1/2 rounded-lg" />
                </div>
              ))
            ) : (
              <>
                {featuredPhrases.map((phrase) => (
                  <button
                    key={phrase.id}
                    type="button"
                    onClick={() => handleSelectPhrase(phrase)}
                    className="flex min-h-[104px] cursor-pointer flex-col justify-between rounded-2xl border border-black/[0.06] bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0071E3]/40 hover:shadow-md active:scale-[0.98]"
                  >
                    <p className="text-sm font-semibold leading-snug text-[#1D1D1F] sm:text-base line-clamp-2">
                      {phrase.th}
                    </p>
                    <p className="mt-2 text-xs text-[#6E6E73] line-clamp-1 sm:text-sm">
                      {phraseTextFor(phrase, settings.otherLang)}
                    </p>
                  </button>
                ))}

                {/* 6th Card: Open Full Categorized Phrase Library */}
                <button
                  type="button"
                  data-tour="all-phrases-btn"
                  onClick={() => setShowPhrasesLibrary(true)}
                  className="flex min-h-[104px] cursor-pointer flex-col justify-between rounded-2xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0071E3]/[0.11] hover:shadow-md active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between text-[#0071E3]">
                    <span className="text-sm font-bold sm:text-base">
                      ดูประโยคทั้งหมด
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#0071E3]/80 sm:text-sm">
                    {allPhrases.length} ประโยค • {allCategories.length} หมวดหมู่
                  </p>
                </button>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Thumb-Zone Fixed Bottom Mic Dock */}
      <footer data-tour="mic-dock" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.07] bg-white/92 backdrop-blur-lg">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-2 px-4 pt-3">
          <p className="text-center text-sm font-medium text-[#6E6E73]">
            {status}
          </p>

          <button
            type="button"
            onClick={listening ? stopListening : () => void startListening()}
            className={cn(
              'relative flex h-16 w-full max-w-sm cursor-pointer items-center justify-center gap-3 rounded-full text-xl font-bold text-white shadow-md transition-all duration-200 hover:shadow-lg active:scale-[0.98]',
              listening
                ? 'bg-[#FF3B30] hover:bg-[#E0352B] mic-recording-pulse'
                : 'bg-[#0071E3] hover:bg-[#0077ED]',
            )}
          >
            {listening ? (
              <>
                <Square className="h-6 w-6 fill-current" />
                <span>กำลังฟัง... แตะเพื่อหยุด</span>
                <span
                  className="ml-1 inline-block h-3 w-3 rounded-full bg-white transition-transform"
                  style={{
                    transform: `scale(${0.75 + Math.min(0.85, micLevel)})`,
                  }}
                />
              </>
            ) : (
              <>
                <Mic className="h-7 w-7" />
                <span>แตะเพื่อพูด</span>
              </>
            )}
          </button>
        </div>
      </footer>

      {/* Modals & Sheets */}
      <FullscreenDisplay
        open={showFullscreen}
        onClose={() => setShowFullscreen(false)}
        original={original}
        translated={translated}
        sourceLang={sourceLang}
        targetLang={targetLang}
        isSpeaking={isSpeaking}
        onSpeak={() => {
          unlockTts();
          speakWithEchoGuard(translated, targetLang);
        }}
      />

      <HistorySheet
        open={showHistory}
        onClose={() => setShowHistory(false)}
        settings={settings}
        localHistory={localHistory}
        onLocalHistoryCleared={() => setLocalHistory([])}
      />

      <SettingsDialog
        open={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        isSpeaking={isSpeaking}
        onSave={updateSettings}
      />

      <PhrasesLibrarySheet
        open={showPhrasesLibrary}
        onClose={() => setShowPhrasesLibrary(false)}
        categories={allCategories}
        phrases={allPhrases}
        otherLang={settings.otherLang}
        loading={loadingPhrases}
        onSelectPhrase={handleSelectPhrase}
        onAddCategory={handleAddCategory}
        onDeleteCategory={handleDeleteCategory}
        onOpenAddPhrase={(catId) => {
          setAddPhraseDefaultCat(catId);
          setShowAddPhrase(true);
        }}
        onDeletePhrase={handleDeleteCustomPhrase}
      />

      <AddPhraseDialog
        open={showAddPhrase}
        onClose={() => setShowAddPhrase(false)}
        settings={settings}
        categories={allCategories}
        defaultCategoryId={addPhraseDefaultCat}
        onSave={handleAddCustomPhrase}
      />

      {IS_DEMO_MODE && (
        <DemoTour
          actions={{
            openKeyboard: () => setShowKeyboard(true),
            closeModals: () => {
              setShowFullscreen(false);
              setShowHistory(false);
              setShowSettings(false);
              setShowPhrasesLibrary(false);
              setShowAddPhrase(false);
            },
            openPhrasesLibrary: () => setShowPhrasesLibrary(true),
            openAddPhrase: () => setShowAddPhrase(true),
            openHistory: () => setShowHistory(true),
            openSettings: () => setShowSettings(true),
          }}
        />
      )}
    </div>
  );
}
export default App;
