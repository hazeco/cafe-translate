import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  customCategorySchema,
  type PhraseCategory,
  phraseTextFor,
  type QuickPhrase,
} from '@/lib/phrases';
import { cn, type LangCode } from '@/lib/utils';

const PAGE_SIZE = 10;

export function PhrasesLibrarySheet({
  open,
  onClose,
  categories,
  phrases,
  otherLang,
  loading = false,
  onSelectPhrase,
  onAddCategory,
  onDeleteCategory,
  onOpenAddPhrase,
  onDeletePhrase,
}: {
  open: boolean;
  onClose: () => void;
  categories: PhraseCategory[];
  phrases: QuickPhrase[];
  otherLang: LangCode;
  loading?: boolean;
  onSelectPhrase: (phrase: QuickPhrase) => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (id: string) => void;
  onOpenAddPhrase: (categoryId?: string) => void;
  onDeletePhrase: (id: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [manageMode, setManageMode] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catError, setCatError] = useState('');

  // In-app delete confirmation state (no accidental 1-tap deletion)
  const [confirmPhrase, setConfirmPhrase] = useState<QuickPhrase | null>(null);
  const [confirmCategory, setConfirmCategory] = useState<PhraseCategory | null>(
    null,
  );

  useEffect(() => {
    if (!open) {
      setManageMode(false);
      setAddingCat(false);
      setCatError('');
      setConfirmPhrase(null);
      setConfirmCategory(null);
    }
  }, [open]);

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    const parsed = customCategorySchema.safeParse(newCatName);
    if (!parsed.success) {
      setCatError(parsed.error.issues[0]?.message ?? 'ชื่อหมวดหมู่ไม่ถูกต้อง');
      return;
    }
    const exists = categories.some(
      (c) => c.name.toLowerCase() === parsed.data.toLowerCase(),
    );
    if (exists) {
      setCatError('มีหมวดหมู่นี้อยู่แล้วครับ');
      return;
    }
    onAddCategory(parsed.data);
    setNewCatName('');
    setAddingCat(false);
  };

  const filtered = phrases.filter((p) => {
    if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.th.toLowerCase().includes(q) ||
      p.en.toLowerCase().includes(q) ||
      p.ru.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPhrases = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const hasCustomItems =
    phrases.some((p) => p.custom) || categories.some((c) => c.custom);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="ประโยคที่ใช้บ่อยทั้งหมด"
      subtitle="แตะประโยคที่ต้องการเพื่อขึ้นจอใหญ่พร้อมอ่านออกเสียงทันที"
      className="max-w-2xl"
    >
      <div className="space-y-3">
        {/* Delete Phrase Confirmation Card */}
        {confirmPhrase && (
          <div className="animate-fade-in space-y-3 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-[#1D1D1F]">
                  ยืนยันการลบประโยคนี้?
                </p>
                <p className="truncate text-xs text-[#6E6E73]">
                  “{confirmPhrase.th}”
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => setConfirmPhrase(null)}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="flex-1"
                onClick={() => {
                  onDeletePhrase(confirmPhrase.id);
                  setConfirmPhrase(null);
                }}
              >
                ยืนยันลบ
              </Button>
            </div>
          </div>
        )}

        {/* Delete Category Confirmation Card */}
        {confirmCategory && (
          <div className="animate-fade-in space-y-3 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-[#1D1D1F]">
                  ยืนยันการลบหมวดหมู่ “{confirmCategory.name}”?
                </p>
                <p className="text-xs text-[#6E6E73]">
                  หมวดหมู่นี้จะถูกลบออกจากรายการตัวกรองอย่างถาวร
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => setConfirmCategory(null)}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="flex-1"
                onClick={() => {
                  onDeleteCategory(confirmCategory.id);
                  if (selectedCat === confirmCategory.id) {
                    setSelectedCat('all');
                    setPage(1);
                  }
                  setConfirmCategory(null);
                }}
              >
                ยืนยันลบหมวด
              </Button>
            </div>
          </div>
        )}

        {/* Row 1: Search Bar + Manage Mode Pill */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหาประโยค..."
              className="h-10 pl-10 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-[#86868B] hover:bg-black/5 hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hasCustomItems && (
            <button
              type="button"
              onClick={() => setManageMode((m) => !m)}
              className={cn(
                'inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95 sm:text-sm',
                manageMode
                  ? 'bg-[#0071E3] text-white shadow-xs'
                  : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]',
              )}
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" />
              <span>{manageMode ? 'เสร็จสิ้น' : 'จัดการ'}</span>
            </button>
          )}
        </div>

        {/* Row 2: Horizontal Scrollable Category Pills (Apple Blue Active, Zero Black) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => {
              setSelectedCat('all');
              setPage(1);
            }}
            className={cn(
              'inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95 sm:text-sm',
              selectedCat === 'all'
                ? 'bg-[#0071E3] text-white shadow-xs'
                : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]',
            )}
          >
            <span>ทั้งหมด</span>
            <span
              className={cn(
                'text-[11px]',
                selectedCat === 'all' ? 'text-white/85' : 'text-[#6E6E73]',
              )}
            >
              {phrases.length}
            </span>
          </button>

          {categories.map((cat) => {
            const count = phrases.filter((p) => p.categoryId === cat.id).length;
            const active = selectedCat === cat.id;
            return (
              <div
                key={cat.id}
                className={cn(
                  'inline-flex h-9 shrink-0 items-center rounded-full transition-all',
                  active
                    ? 'bg-[#0071E3] text-white shadow-xs'
                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E5E5EA]',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCat(cat.id);
                    setPage(1);
                  }}
                  className={cn(
                    'flex h-full cursor-pointer items-center gap-1.5 text-xs font-semibold sm:text-sm',
                    manageMode && cat.custom ? 'pl-3.5 pr-1.5' : 'px-3.5',
                  )}
                >
                  <span className="whitespace-nowrap">{cat.name}</span>
                  <span
                    className={cn(
                      'text-[11px]',
                      active ? 'text-white/85' : 'text-[#6E6E73]',
                    )}
                  >
                    {count}
                  </span>
                </button>
                {manageMode && cat.custom && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmPhrase(null);
                      setConfirmCategory(cat);
                    }}
                    aria-label={`ลบหมวด ${cat.name}`}
                    className={cn(
                      'mr-1.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors',
                      active
                        ? 'text-white/90 hover:bg-white/20'
                        : 'text-[#FF3B30] hover:bg-[#FF3B30]/15',
                    )}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Row 3: Clean Equal-Width Action Pills */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setAddingCat((s) => !s);
              setCatError('');
            }}
            className="h-10 w-full rounded-full text-xs sm:text-sm"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            เพิ่มหมวดหมู่
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              onOpenAddPhrase(selectedCat === 'all' ? undefined : selectedCat)
            }
            className="h-10 w-full rounded-full text-xs sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" />
            เพิ่มประโยค
          </Button>
        </div>

        {/* Inline Add Custom Category Form */}
        {addingCat && (
          <form
            onSubmit={handleCreateCategory}
            className="animate-fade-in space-y-2 rounded-2xl border border-black/[0.06] bg-[#F5F5F7] p-3"
          >
            <div className="flex gap-2">
              <Input
                value={newCatName}
                onChange={(e) => {
                  setNewCatName(e.target.value);
                  setCatError('');
                }}
                placeholder="ชื่อหมวดใหม่ เช่น เบเกอรี่, โปรโมชั่น"
                maxLength={40}
                className="h-10 bg-white"
              />
              <Button type="submit" size="sm" className="h-10 shrink-0 px-4">
                บันทึก
              </Button>
            </div>
            {catError && (
              <p className="text-xs font-semibold text-[#FF3B30]">{catError}</p>
            )}
          </form>
        )}

        {/* Phrase Grid: Always 2 per row (grid-cols-2), No Trash Icon on Card Face unless Manage Mode */}
        {loading && phrases.length === 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex min-h-[96px] flex-col justify-between rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/70 p-3 sm:p-3.5"
              >
                <div className="space-y-2">
                  <Skeleton className="h-4 w-5/6 rounded-lg" />
                  <Skeleton className="h-4 w-2/3 rounded-lg" />
                </div>
                <Skeleton className="mt-3 h-3 w-1/2 rounded-lg" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F5F7] py-10 text-center text-sm text-[#6E6E73]">
            ไม่พบประโยคในหมวดนี้ กด “เพิ่มประโยค” เพื่อสร้างประโยคใหม่ได้เลย
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {pagedPhrases.map((phrase) => (
              <div
                key={phrase.id}
                className="relative flex min-h-[96px] flex-col justify-between rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/70 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0071E3]/40 hover:bg-white hover:shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (manageMode) return;
                    onSelectPhrase(phrase);
                    onClose();
                  }}
                  className={cn(
                    'flex h-full w-full flex-col justify-between p-3 text-left sm:p-3.5',
                    manageMode ? 'cursor-default pr-9' : 'cursor-pointer',
                  )}
                >
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-[#1D1D1F] sm:text-base">
                    {phrase.th}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs text-[#6E6E73] sm:text-sm">
                    {phraseTextFor(phrase, otherLang)}
                  </p>
                </button>

                {manageMode && phrase.custom && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCategory(null);
                      setConfirmPhrase(phrase);
                    }}
                    aria-label="ลบประโยคนี้"
                    className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#FF3B30]/12 text-[#FF3B30] transition-colors hover:bg-[#FF3B30] hover:text-white active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Apple-style Pagination Controls */}
        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F5F5F7] px-3 py-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="h-9 px-3"
            >
              <ChevronLeft className="h-4 w-4" />
              ก่อนหน้า
            </Button>
            <span className="text-xs font-semibold text-[#1D1D1F] sm:text-sm">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="h-9 px-3"
            >
              ถัดไป
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
