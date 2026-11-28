import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatThaiDisplayDate(iso: string): string {
  const { year, month, day } = parseIsoDate(iso);
  return `${day} ${THAI_MONTHS_SHORT[month] ?? ''} ${year + 543}`;
}

export function DatePicker({
  value,
  onChange,
  min,
  max,
  ariaLabel,
}: {
  value: string;
  onChange: (nextIso: string) => void;
  min?: string;
  max?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const parsed = parseIsoDate(value);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      const p = parseIsoDate(value);
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const cells: Array<number | null> = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-10 w-full cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 text-left text-xs font-semibold text-[#1D1D1F] transition-all hover:border-black/25 sm:text-sm',
          open
            ? 'border-[#0071E3] ring-2 ring-[#0071E3]/15'
            : 'border-black/10',
        )}
      >
        <Calendar className="h-4 w-4 shrink-0 text-[#0071E3]" />
        <span className="truncate">{formatThaiDisplayDate(value)}</span>
      </button>

      {open && (
        <div className="animate-fade-in absolute left-0 z-50 mt-1.5 w-[272px] rounded-2xl border border-black/[0.08] bg-white p-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.16)]">
          {/* Month / Year Header */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="เดือนก่อนหน้า"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold text-[#1D1D1F]">
              {THAI_MONTHS[viewMonth]} {viewYear + 543}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="เดือนถัดไป"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold text-[#86868B]">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, idx) => {
              if (day === null) {
                return <span key={`empty-${idx}`} className="h-8" />;
              }
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isSelected = iso === value;
              const isToday = iso === todayIso;
              const isDisabled =
                (Boolean(min) && iso < (min as string)) ||
                (Boolean(max) && iso > (max as string));

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-xs font-semibold transition-all',
                    isSelected
                      ? 'bg-[#0071E3] text-white shadow-xs'
                      : isToday
                        ? 'bg-[#0071E3]/12 text-[#0071E3] hover:bg-[#0071E3]/20'
                        : 'text-[#1D1D1F] hover:bg-[#F5F5F7]',
                    isDisabled && 'pointer-events-none opacity-30',
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Today */}
          <div className="mt-2.5 flex justify-end border-t border-black/[0.06] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[#0071E3] transition-colors hover:bg-[#0071E3]/10"
            >
              เลือกวันนี้
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = [
  '00',
  '05',
  '10',
  '15',
  '20',
  '25',
  '30',
  '35',
  '40',
  '45',
  '50',
  '55',
  '59',
];
const TIME_PRESETS = ['00:00', '08:00', '12:00', '18:00', '23:59'];

export function TimePicker({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (nextTime: string) => void;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [selHour, selMin] = (value || '00:00').split(':');
  const currentHour = selHour || '00';
  const currentMin = selMin || '00';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border bg-white px-2.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:border-black/25 sm:text-sm',
          open
            ? 'border-[#0071E3] ring-2 ring-[#0071E3]/15'
            : 'border-black/10',
        )}
      >
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
        <span>{value || '00:00'}</span>
      </button>

      {open && (
        <div className="animate-fade-in absolute right-0 z-50 mt-1.5 w-[224px] rounded-2xl border border-black/[0.08] bg-white p-3 shadow-[0_14px_36px_rgba(0,0,0,0.16)]">
          {/* Quick Time Presets */}
          <div className="mb-2.5 flex flex-wrap gap-1">
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onChange(preset);
                  setOpen(false);
                }}
                className={cn(
                  'cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
                  value === preset
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]',
                )}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* 2-Column Hour / Minute Scroll Lists */}
          <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2">
            <div>
              <p className="mb-1 text-center text-[11px] font-semibold text-[#86868B]">
                ชั่วโมง
              </p>
              <div className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5">
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onChange(`${h}:${currentMin}`)}
                    className={cn(
                      'w-full cursor-pointer rounded-lg py-1.5 text-center text-xs font-semibold transition-colors',
                      currentHour === h
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#1D1D1F] hover:bg-[#F5F5F7]',
                    )}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 text-center text-[11px] font-semibold text-[#86868B]">
                นาที
              </p>
              <div className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5">
                {MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onChange(`${currentHour}:${m}`);
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full cursor-pointer rounded-lg py-1.5 text-center text-xs font-semibold transition-colors',
                      currentMin === m
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#1D1D1F] hover:bg-[#F5F5F7]',
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
