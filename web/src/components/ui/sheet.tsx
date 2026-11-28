import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const CLOSE_ANIMATION_MS = 300;
const DISMISS_DISTANCE_PX = 90;
const DISMISS_VELOCITY_PX_MS = 0.45;

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const pointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setDragY(0);
      setDragging(false);
      // รอ 1 frame เพื่อให้ CSS transition ขาเข้าทำงานนุ่มๆ
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf1);
    }
    setVisible(false);
    const timer = setTimeout(() => {
      setMounted(false);
      setDragY(0);
    }, CLOSE_ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mounted, onClose]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // ไม่ดักจับถ้าคลิกปุ่มปิดด้านใน
    if ((e.target as HTMLElement).closest('button')) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const delta = e.clientY - startYRef.current;
    // ลากลงได้เต็มที่ ลากขึ้นมีแรงต้านเบาๆ เหมือน iOS
    setDragY(delta > 0 ? delta : delta * 0.12);
  }, []);

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== e.pointerId) return;
      pointerIdRef.current = null;
      setDragging(false);
      const delta = e.clientY - startYRef.current;
      const elapsed = Math.max(1, performance.now() - startTimeRef.current);
      const velocity = delta / elapsed;

      if (delta >= DISMISS_DISTANCE_PX || (delta > 35 && velocity >= DISMISS_VELOCITY_PX_MS)) {
        setVisible(false);
        onClose();
      } else {
        setDragY(0);
      }
    },
    [onClose],
  );

  if (!mounted) return null;

  const backdropProgress = visible ? Math.max(0, 1 - Math.max(0, dragY) / 340) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      onClick={onClose}
      style={{
        backgroundColor: `rgba(0, 0, 0, ${0.38 * backdropProgress})`,
        backdropFilter: backdropProgress > 0.05 ? `blur(${Math.round(3 * backdropProgress)}px)` : 'none',
        transition: dragging
          ? 'none'
          : `background-color ${CLOSE_ANIMATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1), backdrop-filter ${CLOSE_ANIMATION_MS}ms ease`,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: visible
            ? `translate3d(0, ${dragY}px, 0) scale(1)`
            : 'translate3d(0, 100%, 0) scale(0.98)',
          opacity: visible ? 1 : 0,
          transition: dragging
            ? 'none'
            : `transform ${CLOSE_ANIMATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1), opacity ${CLOSE_ANIMATION_MS - 60}ms ease`,
        }}
        className={cn(
          'flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl will-change-transform sm:rounded-[28px]',
          className,
        )}
      >
        {/* Draggable Fixed Header (Grabber + Title + Close) */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="shrink-0 touch-none select-none border-b border-black/[0.06] bg-white px-5 pt-3 pb-3.5 cursor-grab active:cursor-grabbing sm:px-6 sm:pt-4"
        >
          <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-black/18 transition-colors hover:bg-black/30" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-sm text-[#6E6E73]">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] transition-all duration-200 hover:bg-[#E5E5EA] active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Smooth Scrollable Body */}
        <div className="safe-bottom flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
      </div>
    </div>
  );
}
