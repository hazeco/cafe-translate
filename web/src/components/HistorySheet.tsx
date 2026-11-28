import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker, TimePicker } from '@/components/ui/date-time-picker';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { deleteHistoryRemote, fetchHistory } from '@/lib/api';
import { type AppSettings, clearLocalHistory } from '@/lib/storage';
import { speakText } from '@/lib/tts';
import {
  cn,
  formatThaiTime,
  type HistoryItem,
  type HistoryRange,
  langLabel,
  todayIsoDate,
} from '@/lib/utils';

const PAGE_SIZE = 20;

const RANGE_OPTIONS: Array<{ value: HistoryRange; label: string }> = [
  { value: 'day', label: 'วันนี้' },
  { value: 'week', label: 'สัปดาห์นี้' },
  { value: 'month', label: 'เดือนนี้' },
  { value: 'year', label: 'ปีนี้' },
  { value: 'custom', label: 'กำหนดวันและเวลา' },
];

function filterLocalByRange(
  items: HistoryItem[],
  range: HistoryRange,
  fromDateTime: string,
  toDateTime: string,
): HistoryItem[] {
  const now = new Date();
  let start = 0;
  let end = Date.now() + 86_400_000;

  if (range === 'day') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  } else if (range === 'week') {
    const dow = now.getDay();
    const diff = dow === 0 ? 6 : dow - 1;
    start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - diff,
    ).getTime();
  } else if (range === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  } else if (range === 'year') {
    start = new Date(now.getFullYear(), 0, 1).getTime();
  } else if (range === 'custom' && fromDateTime && toDateTime) {
    start = new Date(fromDateTime).getTime();
    end = new Date(`${toDateTime}:59.999`).getTime();
  }

  return items.filter((it) => it.createdAt >= start && it.createdAt <= end);
}

export function HistorySheet({
  open,
  onClose,
  settings,
  localHistory,
  onLocalHistoryCleared,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  localHistory: HistoryItem[];
  onLocalHistoryCleared: () => void;
}) {
  const [range, setRange] = useState<HistoryRange>('day');
  const [fromDate, setFromDate] = useState(todayIsoDate());
  const [fromTime, setFromTime] = useState('00:00');
  const [toDate, setToDate] = useState(todayIsoDate());
  const [toTime, setToTime] = useState('23:59');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // In-app delete confirmation state (no harsh browser window.confirm)
  const [confirmItem, setConfirmItem] = useState<HistoryItem | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearAllChecked, setClearAllChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const loadHistory = useCallback(
    async (
      selectedRange: HistoryRange,
      fDate: string,
      fTime: string,
      tDate: string,
      tTime: string,
      pageNum: number,
    ) => {
      setError('');
      const fromDt = `${fDate}T${fTime || '00:00'}`;
      const toDt = `${tDate}T${tTime || '23:59'}`;

      if (selectedRange === 'custom') {
        if (!fDate || !tDate) {
          setError('กรุณาเลือกวันที่เริ่มต้นและวันที่สิ้นสุด');
          return;
        }
        if (fromDt > toDt) {
          setError('วันและเวลาเริ่มต้นต้องไม่มากกว่าวันและเวลาสิ้นสุด');
          return;
        }
      }

      const offset = (pageNum - 1) * PAGE_SIZE;

      if (!settings.appToken.trim()) {
        const filtered = filterLocalByRange(
          localHistory,
          selectedRange,
          fromDt,
          toDt,
        );
        setTotal(filtered.length);
        setItems(filtered.slice(offset, offset + PAGE_SIZE));
        return;
      }

      setLoading(true);
      try {
        const res = await fetchHistory(settings, {
          range: selectedRange,
          from: selectedRange === 'custom' ? fromDt : undefined,
          to: selectedRange === 'custom' ? toDt : undefined,
          limit: PAGE_SIZE,
          offset,
        });
        if (res.dbEnabled) {
          setItems(res.items);
          setTotal(res.total);
        } else {
          const filtered = filterLocalByRange(
            localHistory,
            selectedRange,
            fromDt,
            toDt,
          );
          setTotal(filtered.length);
          setItems(filtered.slice(offset, offset + PAGE_SIZE));
        }
      } catch {
        const filtered = filterLocalByRange(
          localHistory,
          selectedRange,
          fromDt,
          toDt,
        );
        setTotal(filtered.length);
        setItems(filtered.slice(offset, offset + PAGE_SIZE));
        setError('เชื่อมต่อประวัติออนไลน์ไม่ได้ชั่วคราว แสดงประวัติที่เก็บไว้ในเครื่องแทน');
      } finally {
        setLoading(false);
      }
    },
    [localHistory, settings],
  );

  useEffect(() => {
    if (open) {
      void loadHistory(range, fromDate, fromTime, toDate, toTime, page);
    }
  }, [open, range, fromDate, fromTime, toDate, toTime, page, loadHistory]);

  const handleRangeChange = (next: HistoryRange) => {
    setRange(next);
    setPage(1);
  };

  const executeDeleteOne = async () => {
    if (!confirmItem) return;
    setDeleting(true);
    try {
      if (typeof confirmItem.id === 'number' && settings.appToken.trim()) {
        await deleteHistoryRemote(settings, { id: confirmItem.id });
      }
      setItems((prev) => prev.filter((x) => x.id !== confirmItem.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setConfirmItem(null);
    } catch {
      setError('ลบรายการไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setDeleting(false);
    }
  };

  const executeClearAll = async () => {
    if (!clearAllChecked) return;
    setDeleting(true);
    try {
      clearLocalHistory();
      onLocalHistoryCleared();
      if (settings.appToken.trim()) {
        try {
          await deleteHistoryRemote(settings, { all: true });
        } catch {
          // ignore if offline
        }
      }
      setItems([]);
      setTotal(0);
      setPage(1);
      setConfirmClearAll(false);
      setClearAllChecked(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="ประวัติการสนทนา"
      subtitle={`ทั้งหมด ${total} รายการ`}
      className="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Range Filter Pills */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F5F5F7] p-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleRangeChange(opt.value)}
              className={cn(
                'flex-1 cursor-pointer whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-all',
                range === opt.value
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Custom Date & Time Range Picker (shadcn-style Calendar + Time Popovers) */}
        {range === 'custom' && (
          <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F5F5F7] p-3 sm:grid-cols-2 sm:p-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#6E6E73]">
                ตั้งแต่วันที่และเวลา
              </label>
              <div className="grid grid-cols-[1fr_92px] gap-1.5">
                <DatePicker
                  value={fromDate}
                  max={toDate || undefined}
                  ariaLabel="เลือกวันที่เริ่มต้น"
                  onChange={(next) => {
                    setFromDate(next);
                    setPage(1);
                  }}
                />
                <TimePicker
                  value={fromTime}
                  ariaLabel="เลือกเวลาเริ่มต้น"
                  onChange={(next) => {
                    setFromTime(next);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#6E6E73]">
                ถึงวันที่และเวลา
              </label>
              <div className="grid grid-cols-[1fr_92px] gap-1.5">
                <DatePicker
                  value={toDate}
                  min={fromDate || undefined}
                  ariaLabel="เลือกวันที่สิ้นสุด"
                  onChange={(next) => {
                    setToDate(next);
                    setPage(1);
                  }}
                />
                <TimePicker
                  value={toTime}
                  ariaLabel="เลือกเวลาสิ้นสุด"
                  onChange={(next) => {
                    setToTime(next);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-2xl bg-[#FF3B30]/10 px-4 py-2.5 text-sm font-medium text-[#FF3B30]">
            {error}
          </p>
        )}

        {/* Single-Item Delete Confirmation */}
        {confirmItem && (
          <div className="animate-fade-in space-y-3 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
              <div className="text-sm">
                <p className="font-bold text-[#1D1D1F]">ยืนยันการลบรายการนี้?</p>
                <p className="mt-0.5 text-[#6E6E73] line-clamp-2">
                  “{confirmItem.original}” → “{confirmItem.translated}”
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmItem(null)}
                disabled={deleting}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void executeDeleteOne()}
                disabled={deleting}
              >
                {deleting ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </Button>
            </div>
          </div>
        )}

        {/* Clear-All 2-Step Confirmation */}
        {confirmClearAll && (
          <div className="animate-fade-in space-y-3 rounded-2xl border border-[#FF3B30]/30 bg-[#FF3B30]/[0.07] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
              <div className="text-sm">
                <p className="font-bold text-[#FF3B30]">
                  ล้างประวัติการสนทนาทั้งหมด
                </p>
                <p className="mt-0.5 text-[#6E6E73]">
                  เมื่อลบแล้วจะไม่สามารถกู้คืนประวัติย้อนหลังได้
                </p>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-sm font-medium text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={clearAllChecked}
                onChange={(e) => setClearAllChecked(e.target.checked)}
                className="h-4 w-4 accent-[#FF3B30]"
              />
              ยืนยันว่าต้องการลบประวัติทั้งหมดอย่างถาวร
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setConfirmClearAll(false);
                  setClearAllChecked(false);
                }}
                disabled={deleting}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void executeClearAll()}
                disabled={!clearAllChecked || deleting}
              >
                {deleting ? 'กำลังล้างประวัติ...' : 'ลบทั้งหมดถาวร'}
              </Button>
            </div>
          </div>
        )}

        {/* List Content */}
        {loading ? (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/70 p-4"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-3.5 w-16 rounded-lg" />
                </div>
                <Skeleton className="h-4 w-3/4 rounded-lg" />
                <Skeleton className="h-5 w-5/6 rounded-lg" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F5F7] py-12 text-center text-base text-[#6E6E73]">
            ยังไม่มีประวัติการสนทนาในช่วงเวลานี้
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {items.map((item) => (
              <div
                key={String(item.id)}
                className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/65 p-4 transition-all hover:border-black/15 hover:bg-white hover:shadow-xs"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Badge className="bg-white">
                    {langLabel(item.sourceLang)} → {langLabel(item.targetLang)}
                  </Badge>
                  <span className="text-xs text-[#6E6E73]">
                    {formatThaiTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-base text-[#6E6E73]">{item.original}</p>
                <div className="mt-2 flex items-start justify-between gap-2">
                  <p className="text-lg font-bold text-[#1D1D1F]">
                    {item.translated}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speakText(item.translated, item.targetLang)}
                      aria-label="อ่านออกเสียง"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#0071E3] shadow-2xs transition-all hover:bg-[#0071E3] hover:text-white active:scale-95"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClearAll(false);
                        setConfirmItem(item);
                      }}
                      aria-label="ลบรายการนี้"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#FF3B30]/12 text-[#FF3B30] transition-all hover:bg-[#FF3B30] hover:text-white active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F5F5F7] px-3 py-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="h-9 px-3"
            >
              <ChevronLeft className="h-4 w-4" />
              ก่อนหน้า
            </Button>
            <span className="text-sm font-semibold text-[#1D1D1F]">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="h-9 px-3"
            >
              ถัดไป
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Clear All Button */}
        {total > 0 && !confirmClearAll && (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setConfirmItem(null);
                setConfirmClearAll(true);
              }}
              className="w-full border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] text-[#FF3B30] hover:bg-[#FF3B30] hover:text-white"
            >
              <Trash2 className="h-4 w-4" />
              ล้างประวัติทั้งหมด
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
