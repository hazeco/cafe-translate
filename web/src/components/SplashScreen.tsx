import { useCallback, useEffect, useState } from 'react';

export function SplashScreen({
  onDone,
  duration = 1800,
}: {
  onDone?: () => void;
  duration?: number;
}) {
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [hidden, setHidden] = useState(false);

  const finish = useCallback(() => {
    setHidden(true);
    onDone?.();
  }, [onDone]);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, Math.max(0, duration - 400));

    const completeTimer = setTimeout(finish, duration);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(completeTimer);
    };
  }, [duration, finish]);

  const handleSkip = () => {
    setIsFadingOut(true);
    setTimeout(finish, 180);
  };

  if (hidden) return null;

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-[9999] flex cursor-pointer select-none flex-col items-center justify-center bg-white text-[#1D1D1F] transition-opacity duration-400 ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        {/* Emblem & Brand Title */}
        <div className="mb-2 flex items-center gap-3.5 transition-transform duration-300 hover:scale-105">
          <img
            src="/icon-192.png"
            alt="Cafe Translate Logo"
            className="h-14 w-14 object-contain drop-shadow-sm"
          />
          <span className="text-3xl font-bold leading-none tracking-tight text-[#1D1D1F]">
            Cafe Translate
          </span>
        </div>

        {/* Subtitle */}
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0071E3]">
          INSTANT CAFE TRANSLATOR • TH / EN / RU
        </p>

        {/* Subtle Progress Bar */}
        <div className="mt-8 h-[2px] w-36 overflow-hidden rounded-full bg-black/[0.06]">
          <div
            className="h-full rounded-full bg-[#0071E3]"
            style={{
              animation: `splashProgress ${duration}ms linear forwards`,
            }}
          />
        </div>

        <span className="mt-4 text-[10px] text-[#86868B]">
          แตะที่ใดก็ได้เพื่อข้าม
        </span>
      </div>

      <style>{`
        @keyframes splashProgress {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>
    </div>
  );
}
