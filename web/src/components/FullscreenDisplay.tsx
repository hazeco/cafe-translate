import { RotateCw, Square, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { stopSpeaking } from '@/lib/tts';
import { cn, type LangCode, langLabel } from '@/lib/utils';

const ANIM_MS = 260;

export function FullscreenDisplay({
  open,
  onClose,
  original,
  translated,
  sourceLang,
  targetLang,
  isSpeaking,
  onSpeak,
}: {
  open: boolean;
  onClose: () => void;
  original: string;
  translated: string;
  sourceLang: LangCode | '';
  targetLang: LangCode;
  isSpeaking: boolean;
  onSpeak: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = setTimeout(() => setMounted(false), ANIM_MS);
    return () => clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;

  return (
    <div
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1)' : 'scale(0.97)',
        transition: `opacity ${ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1), transform ${ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
      }}
      className="fixed inset-0 z-50 flex flex-col bg-white safe-top safe-bottom will-change-transform"
    >
      <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setFlipped((prev) => !prev)}
        >
          <RotateCw
            className={cn(
              'h-4 w-4 transition-transform duration-300',
              flipped && 'rotate-180',
            )}
          />
          {flipped ? 'กลับหัวปกติ' : 'พลิกจอ 180° ให้ลูกค้า'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X className="h-5 w-5" />
          ปิด
        </Button>
      </div>

      <div
        className={cn(
          'flex flex-1 flex-col items-center justify-center gap-6 px-7 py-8 text-center transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]',
          flipped && 'rotate-180',
        )}
      >
        <span className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-sm font-semibold text-[#6E6E73]">
          {langLabel(targetLang)}
        </span>

        <p className="max-w-3xl text-4xl font-bold leading-snug tracking-tight text-[#1D1D1F] sm:text-5xl md:text-6xl">
          {translated || '...'}
        </p>

        {original && (
          <p className="max-w-xl text-xl text-[#6E6E73]">
            {sourceLang ? `(${langLabel(sourceLang)}) ` : ''}
            {original}
          </p>
        )}

        <div className="pt-4">
          {isSpeaking ? (
            <Button
              size="lg"
              variant="destructive"
              onClick={stopSpeaking}
              className="h-16 px-8 text-xl"
            >
              <Square className="h-5 w-5 fill-current" />
              หยุดเสียง
            </Button>
          ) : (
            <Button
              size="lg"
              onClick={onSpeak}
              disabled={!translated}
              className="h-16 px-8 text-xl"
            >
              <Volume2 className="h-6 w-6" />
              อ่านออกเสียง
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
