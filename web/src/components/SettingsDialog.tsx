import {
  Activity,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { checkHealth, fetchUsage, type UsageResponse } from '@/lib/api';
import { type AppSettings, settingsSchema } from '@/lib/storage';
import { listVoicesForLang, speakText, stopSpeaking, unlockTts } from '@/lib/tts';
import { cn, type LangCode, type MicSensitivity } from '@/lib/utils';

function formatCountdownThai(resetAtMs: number): string {
  const diffMs = Math.max(0, resetAtMs - Date.now());
  const totalMins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) return `อีก ${hours} ชม. ${mins} นาที`;
  return `อีก ${mins} นาที`;
}

function formatResetClock(resetAtMs: number): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(resetAtMs));
  } catch {
    return '07:00';
  }
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  isSpeaking,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  isSpeaking: boolean;
  onSave: (next: AppSettings) => void;
}) {
  const [apiBaseUrl, setApiBaseUrl] = useState(settings.apiBaseUrl);
  const [appToken, setAppToken] = useState(settings.appToken);
  const [autoSpeak, setAutoSpeak] = useState(settings.autoSpeak);
  const [micSensitivity, setMicSensitivity] = useState<MicSensitivity>(
    settings.micSensitivity,
  );
  const [voiceEn, setVoiceEn] = useState(settings.voiceEn ?? '');
  const [voiceRu, setVoiceRu] = useState(settings.voiceRu ?? '');
  const [voiceTh, setVoiceTh] = useState(settings.voiceTh ?? '');
  const [showToken, setShowToken] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [clipNotice, setClipNotice] = useState('');
  const [previewLang, setPreviewLang] = useState<LangCode | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [error, setError] = useState('');

  const loadUsage = useCallback(async (targetSettings: AppSettings) => {
    if (!targetSettings.appToken.trim()) {
      setUsage(null);
      return;
    }
    setLoadingUsage(true);
    try {
      const data = await fetchUsage(targetSettings);
      setUsage(data);
    } catch {
      setUsage(null);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setApiBaseUrl(settings.apiBaseUrl);
      setAppToken(settings.appToken);
      setAutoSpeak(settings.autoSpeak);
      setMicSensitivity(settings.micSensitivity);
      setVoiceEn(settings.voiceEn ?? '');
      setVoiceRu(settings.voiceRu ?? '');
      setVoiceTh(settings.voiceTh ?? '');
      setError('');
      setTestResult('');
      setClipNotice('');
      setPreviewLang(null);
      setShowAdvanced(false);
      void loadUsage(settings);
    }
  }, [open, settings, loadUsage]);

  useEffect(() => {
    if (!isSpeaking) {
      setPreviewLang(null);
    }
  }, [isSpeaking]);

  const showTempNotice = (msg: string) => {
    setClipNotice(msg);
    setTimeout(() => {
      setClipNotice((prev) => (prev === msg ? '' : prev));
    }, 2500);
  };

  const handlePasteToken = async () => {
    setError('');
    try {
      const clip = await navigator.clipboard.readText();
      const cleaned = clip.replace(/\s+/g, '');
      if (cleaned) {
        setAppToken(cleaned);
        showTempNotice('วางรหัสเรียบร้อยแล้ว');
      } else {
        setError('ไม่พบข้อความในคลิปบอร์ด');
      }
    } catch {
      setError('ไม่สามารถวางจากคลิปบอร์ดได้ กรุณาแตะค้างที่ช่องแล้วกดวางเองครับ');
    }
  };

  const handleCopyToken = async () => {
    setError('');
    const cleaned = appToken.replace(/\s+/g, '');
    if (!cleaned) {
      setError('ยังไม่มีรหัสให้คัดลอก');
      return;
    }
    try {
      await navigator.clipboard.writeText(cleaned);
      showTempNotice('คัดลอกรหัสเรียบร้อยแล้ว');
    } catch {
      setError('ไม่สามารถคัดลอกได้ กรุณาเลือกข้อความแล้วคัดลอกเองครับ');
    }
  };

  const handleTest = async () => {
    setError('');
    setTestResult('');
    setTesting(true);
    try {
      await checkHealth(apiBaseUrl);
      setTestResult('เชื่อมต่อระบบเรียบร้อย พร้อมใช้งานครับ');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const next: AppSettings = {
      apiBaseUrl: apiBaseUrl.trim().replace(/\/+$/, ''),
      appToken: appToken.replace(/\s+/g, ''),
      autoSpeak,
      micSensitivity,
      otherLang: settings.otherLang,
      voiceEn,
      voiceRu,
      voiceTh,
    };

    const parsed = settingsSchema.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'กรุณาตรวจสอบข้อมูลให้ครบถ้วน');
      return;
    }

    onSave(next);
    onClose();
  };

  const usagePercent = usage
    ? Math.min(100, Math.round((usage.usedToday / Math.max(1, usage.dailyLimit)) * 100))
    : 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="ตั้งค่าร้าน"
      subtitle="ตั้งค่าครั้งแรกครั้งเดียว ระบบจะจำไว้ในเครื่องนี้"
    >
      <form onSubmit={handleSave} className="space-y-5">
        {/* Shop Passphrase / Key */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F]">
            <ShieldCheck className="h-4 w-4 text-[#0071E3]" />
            รหัสเข้าใช้งานร้าน
          </label>
          <div className="relative">
            <Input
              type={showToken ? 'text' : 'password'}
              value={appToken}
              onChange={(e) => {
                setAppToken(e.target.value.replace(/\s+/g, ''));
                setError('');
              }}
              placeholder="กรอกรหัสเข้าใช้งานร้าน"
              autoComplete="off"
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowToken((s) => !s)}
              aria-label={showToken ? 'ซ่อนรหัส' : 'แสดงรหัส'}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-2 text-[#6E6E73] transition-colors hover:bg-black/5 hover:text-[#1D1D1F]"
            >
              {showToken ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handlePasteToken()}
              className="h-9 flex-1 rounded-xl text-xs sm:text-sm"
            >
              <ClipboardPaste className="h-4 w-4" />
              วางรหัส
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleCopyToken()}
              disabled={!appToken.trim()}
              className="h-9 flex-1 rounded-xl text-xs sm:text-sm"
            >
              <Copy className="h-4 w-4" />
              คัดลอกรหัส
            </Button>
          </div>
          {clipNotice && (
            <p className="animate-fade-in flex items-center gap-1.5 rounded-xl bg-[#34C759]/12 px-3 py-2 text-xs font-semibold text-[#1E7E34]">
              <Check className="h-4 w-4 shrink-0" />
              {clipNotice}
            </p>
          )}
        </div>

        {/* Daily Usage & Reset Time Card */}
        <div className="space-y-2.5 rounded-2xl bg-[#F5F5F7] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F]">
              <Activity className="h-4 w-4 text-[#0071E3]" />
              การใช้งานวันนี้ (โควตาฟรี)
            </div>
            <button
              type="button"
              onClick={() =>
                void loadUsage({
                  ...settings,
                  apiBaseUrl: apiBaseUrl.trim().replace(/\/+$/, ''),
                  appToken: appToken.replace(/\s+/g, ''),
                })
              }
              disabled={loadingUsage}
              aria-label="รีเฟรชข้อมูลการใช้งาน"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[#6E6E73] transition-colors hover:text-[#1D1D1F] disabled:opacity-50"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', loadingUsage && 'animate-spin')}
              />
            </button>
          </div>

          {usage ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm text-[#6E6E73]">
                  แปลไปแล้ววันนี้{' '}
                  <span className="text-lg font-bold text-[#1D1D1F]">
                    {usage.usedToday.toLocaleString()}
                  </span>{' '}
                  ครั้ง
                </p>
                <span className="text-xs font-semibold text-[#6E6E73]">
                  เหลือประมาณ {usage.remaining.toLocaleString()} /{' '}
                  {usage.dailyLimit.toLocaleString()}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    usagePercent >= 85
                      ? 'bg-[#FF3B30]'
                      : usagePercent >= 60
                        ? 'bg-[#FF9500]'
                        : 'bg-[#34C759]',
                  )}
                  style={{ width: `${Math.max(usage.usedToday > 0 ? 4 : 0, usagePercent)}%` }}
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  รีเซ็ตโควตาทุกวันเวลา {formatResetClock(usage.dailyResetAt)} น. (
                  {formatCountdownThai(usage.dailyResetAt)})
                </span>
              </div>
            </>
          ) : loadingUsage ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28 rounded-lg" />
                <Skeleton className="h-3.5 w-24 rounded-lg" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-3 w-48 rounded-lg" />
            </div>
          ) : (
            <p className="text-xs text-[#6E6E73]">
              กรอกรหัสเข้าใช้งานร้านและกดรีเฟรชเพื่อดูจำนวนการใช้งานวันนี้
            </p>
          )}
        </div>

        {/* Auto-Speak Toggle (Default ON) */}
        <div className="space-y-2 rounded-2xl bg-[#F5F5F7] px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-base font-semibold text-[#1D1D1F]">
                แปลแล้วอ่านออกเสียงทันที (แนะนำ)
              </p>
              <p className="text-xs text-[#6E6E73]">
                ใช้เสียงในเครื่อง ฟรี ไม่มีค่าใช้จ่าย
              </p>
            </div>
            <Switch
              checked={autoSpeak}
              onCheckedChange={setAutoSpeak}
              ariaLabel="แปลแล้วอ่านออกเสียงทันที"
            />
          </div>
          <p className="text-xs text-[#86868B]">
            * บน iPhone หากไม่ได้ยินเสียง กรุณาเปิดสวิตช์เสียงด้านข้างเครื่องไว้ด้วยนะครับ
          </p>
        </div>

        {/* Mic Noise Gate / Sensitivity (3 levels for open-air cafe) */}
        <div className="space-y-2 rounded-2xl bg-[#F5F5F7] p-4">
          <p className="text-sm font-semibold text-[#1D1D1F]">
            ตัดเสียงรอบข้าง (ความไวไมโครโฟน)
          </p>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.06] p-1">
            {(
              [
                { value: 'quiet', label: 'ร้านเงียบ' },
                { value: 'normal', label: 'ปกติ (แนะนำ)' },
                { value: 'noisy', label: 'ลมแรง/เสียงดัง' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMicSensitivity(opt.value)}
                className={cn(
                  'cursor-pointer rounded-lg px-2 py-2 text-xs font-semibold transition-all',
                  micSensitivity === opt.value
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#6E6E73]">
            ถ้าหน้าร้านมีลมทะเลหรือเสียงเครื่องชงกาแฟดัง ให้เลือก “ลมแรง/เสียงดัง”
          </p>
        </div>

        {/* Voice Selector with Custom Apple/shadcn Select */}
        <div className="space-y-2.5 rounded-2xl bg-[#F5F5F7] p-4">
          <p className="text-sm font-semibold text-[#1D1D1F]">
            เลือกเสียงอ่านออกเสียง
          </p>
          {[
            {
              label: 'English',
              lang: 'en' as const,
              value: voiceEn,
              setValue: setVoiceEn,
              sample: 'Welcome! What would you like to drink today?',
            },
            {
              label: 'Русский',
              lang: 'ru' as const,
              value: voiceRu,
              setValue: setVoiceRu,
              sample: 'Добро пожаловать! Что вы будете пить?',
            },
            {
              label: 'ภาษาไทย',
              lang: 'th' as const,
              value: voiceTh,
              setValue: setVoiceTh,
              sample: 'ยินดีต้อนรับค่ะ รับเครื่องดื่มอะไรดีคะ',
            },
          ].map((row) => {
            const voices = listVoicesForLang(row.lang);
            const isThisPlaying = isSpeaking && previewLang === row.lang;
            const options = [
              { value: '', label: 'อัตโนมัติ (แนะนำ)' },
              ...voices.map((v) => ({ value: v.name, label: v.name })),
            ];
            return (
              <div key={row.lang} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-xs font-semibold text-[#6E6E73]">
                  {row.label}
                </span>
                <Select
                  value={row.value}
                  onChange={row.setValue}
                  options={options}
                  ariaLabel={`เลือกเสียง ${row.label}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (isThisPlaying) {
                      stopSpeaking();
                      setPreviewLang(null);
                      return;
                    }
                    unlockTts();
                    setPreviewLang(row.lang);
                    speakText(row.sample, row.lang, {
                      voiceName: row.value,
                      onEnd: () =>
                        setPreviewLang((cur) => (cur === row.lang ? null : cur)),
                    });
                  }}
                  aria-label={
                    isThisPlaying ? 'หยุดเสียงตัวอย่าง' : `ลองฟังเสียง ${row.label}`
                  }
                  className={cn(
                    'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-all active:scale-95',
                    isThisPlaying
                      ? 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#FF3B30] hover:bg-[#FF3B30] hover:text-white'
                      : 'border-black/10 bg-white text-[#0071E3] hover:bg-[#0071E3] hover:text-white',
                  )}
                >
                  {isThisPlaying ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Collapsible Advanced Connection Section (Smooth Accordion) */}
        <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white">
          <button
            type="button"
            onClick={() => setShowAdvanced((s) => !s)}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-semibold text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
          >
            <span>ตั้งค่าการเชื่อมต่อระบบ (สำหรับผู้ดูแล)</span>
            <ChevronDown
              className={cn(
                'h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                showAdvanced && 'rotate-180',
              )}
            />
          </button>

          <div
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
              showAdvanced
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <div className="space-y-3 border-t border-black/[0.06] px-4 py-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#6E6E73]">
                    ที่อยู่เซิร์ฟเวอร์ของร้าน
                  </label>
                  <Input
                    type="url"
                    value={apiBaseUrl}
                    onChange={(e) => setApiBaseUrl(e.target.value)}
                    placeholder="https://cafe-translate-api.xxx.workers.dev"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleTest()}
                  disabled={testing}
                  className="w-full"
                >
                  {testing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      กำลังตรวจสอบการเชื่อมต่อ...
                    </>
                  ) : (
                    'ตรวจสอบการเชื่อมต่อ'
                  )}
                </Button>
                {testResult && (
                  <p className="flex items-center gap-1.5 rounded-2xl bg-[#34C759]/12 px-3.5 py-2 text-sm font-medium text-[#1E7E34]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {testResult}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <p className="rounded-2xl bg-[#FF3B30]/10 px-4 py-2.5 text-sm font-medium text-[#FF3B30]">
            {error}
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={onClose}
          >
            ยกเลิก
          </Button>
          <Button type="submit" className="flex-1">
            บันทึกการตั้งค่า
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
