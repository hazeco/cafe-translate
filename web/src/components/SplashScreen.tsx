import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export function SplashScreen({ onDone }: { onDone?: () => void }) {
  const [fading, setFading] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 800);
    const hideTimer = setTimeout(() => {
      setHidden(true);
      onDone?.();
    }, 1150);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [onDone]);

  if (hidden) return null;

  return (
    <div
      aria-hidden={fading}
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F5F5F7] px-6 transition-opacity duration-350 ease-out',
        fading ? 'pointer-events-none opacity-0' : 'opacity-100',
      )}
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-[26px] bg-white shadow-[0_12px_32px_rgba(0,113,227,0.16)] ring-1 ring-black/[0.06]">
          <img
            src="/icon-192.png"
            alt="Cafe Translate"
            className="h-20 w-20 object-contain"
          />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            Cafe Translate
          </h1>
          <p className="text-sm font-medium text-[#6E6E73]">
            แอพแปลภาษาหน้าร้าน • ไทย / EN / RU
          </p>
        </div>
        <div className="mt-2 h-1 w-24 overflow-hidden rounded-full bg-black/[0.08]">
          <div className="h-full w-1/2 animate-[pulse_1s_ease-in-out_infinite] rounded-full bg-[#0071E3]" />
        </div>
      </div>
    </div>
  );
}
