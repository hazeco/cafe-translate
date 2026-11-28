import {
  Check,
  ChevronDown,
  FolderPlus,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import {
  customCategorySchema,
  type PhraseCategory,
  phraseTextFor,
  type QuickPhrase,
} from '@/lib/phrases';
import { cn, type LangCode } from '@/lib/utils';

export function PhrasesLibrarySheet({
  open,
  onClose,
  categories,
  phrases,
  otherLang,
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
  onSelectPhrase: (phrase: QuickPhrase) => void;
  onAddCategory: (name: string) => void;
  onDeleteCategory: (id: string) => void;
  onOpenAddPhrase: (categoryId?: string) => void;
  onDeletePhrase: (id: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catError, setCatError] = useState('');

  const selectedCategoryObj = categories.find((c) => c.id === selectedCat);
  const activeFilterLabel = selectedCategoryObj
    ? selectedCategoryObj.name
    : 'ทั้งหมด';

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

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="ประโยคที่ใช้บ่อยทั้งหมด"
      subtitle="แตะประโยคที่ต้องการเพื่อขึ้นจอใหญ่พร้อมอ่านออกเสียงทันที"
      className="max-w-2xl"
    >
      <div className="space-y-3.5">
        {/* Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาประโยค..."
            className="h-11 pl-10"
          />
        </div>

        {/* Clean Single-Row Filter + Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              className={cn(
                'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-all active:scale-95',
                selectedCat !== 'all' || filterOpen
                  ? 'border-[#0071E3]/30 bg-[#0071E3]/10 text-[#0071E3]'
                  : 'border-black/10 bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]',
              )}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span className="max-w-[140px] truncate">
                หมวด: {activeFilterLabel}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 transition-transform duration-300',
                  filterOpen && 'rotate-180',
                )}
              />
            </button>

            {selectedCat !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                aria-label="ล้างตัวกรองหมวดหมู่"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] transition-colors hover:bg-[#E5E5EA] hover:text-[#1D1D1F]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setAddingCat((s) => !s);
                setFilterOpen(true);
              }}
              className="h-10 px-3 text-xs sm:text-sm"
            >
              <FolderPlus className="h-4 w-4 shrink-0" />
              เพิ่มหมวด
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                onOpenAddPhrase(selectedCat === 'all' ? undefined : selectedCat)
              }
              className="h-10 px-3.5 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              เพิ่มประโยค
            </Button>
          </div>
        </div>

        {/* Smooth Accordion Category Filter Drawer */}
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
            filterOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F5F5F7] p-3">
              {/* Inline Add Custom Category Form */}
              {addingCat && (
                <form
                  onSubmit={handleCreateCategory}
                  className="space-y-2 rounded-xl bg-white p-2.5"
                >
                  <div className="flex gap-2">
                    <Input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="ชื่อหมวดใหม่ เช่น เบเกอรี่, โปรโมชั่น"
                      maxLength={40}
                      className="h-10"
                    />
                    <Button type="submit" size="sm" className="h-10 shrink-0 px-4">
                      บันทึก
                    </Button>
                  </div>
                  {catError && (
                    <p className="text-xs font-semibold text-[#FF3B30]">
                      {catError}
                    </p>
                  )}
                </form>
              )}

              {/* Uniform 2-column Category Grid */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCat('all');
                    setFilterOpen(false);
                  }}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-all',
                    selectedCat === 'all'
                      ? 'bg-[#1D1D1F] text-white shadow-xs'
                      : 'bg-white text-[#1D1D1F] hover:bg-black/[0.04]',
                  )}
                >
                  <span className="truncate">ทั้งหมด ({phrases.length})</span>
                  {selectedCat === 'all' && <Check className="h-4 w-4 shrink-0" />}
                </button>

                {categories.map((cat) => {
                  const count = phrases.filter(
                    (p) => p.categoryId === cat.id,
                  ).length;
                  const active = selectedCat === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={cn(
                        'flex items-center rounded-xl transition-all',
                        active
                          ? 'bg-[#0071E3] text-white shadow-xs'
                          : 'bg-white text-[#1D1D1F] hover:bg-black/[0.04]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCat(cat.id);
                          setFilterOpen(false);
                        }}
                        className="flex flex-1 min-w-0 cursor-pointer items-center justify-between gap-1.5 px-3 py-2.5 text-left text-sm font-semibold"
                      >
                        <span className="truncate">
                          {cat.name} ({count})
                        </span>
                        {active && !cat.custom && (
                          <Check className="h-4 w-4 shrink-0" />
                        )}
                      </button>
                      {cat.custom && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCategory(cat.id);
                            if (selectedCat === cat.id) setSelectedCat('all');
                          }}
                          aria-label={`ลบหมวด ${cat.name}`}
                          className={cn(
                            'mr-1.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors',
                            active
                              ? 'text-white/90 hover:bg-white/20'
                              : 'text-[#FF3B30] hover:bg-[#FF3B30]/12',
                          )}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Phrase Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F5F7] py-10 text-center text-sm text-[#6E6E73]">
            ไม่พบประโยคในหมวดนี้ กด “เพิ่มประโยค” เพื่อสร้างประโยคใหม่ได้เลย
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filtered.map((phrase) => (
              <div
                key={phrase.id}
                className="flex items-center rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/65 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0071E3]/40 hover:bg-white hover:shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectPhrase(phrase);
                    onClose();
                  }}
                  className="flex-1 cursor-pointer px-4 py-3.5 text-left"
                >
                  <p className="text-base font-semibold leading-snug text-[#1D1D1F]">
                    {phrase.th}
                  </p>
                  <p className="mt-1 text-sm text-[#6E6E73]">
                    {phraseTextFor(phrase, otherLang)}
                  </p>
                </button>
                {phrase.custom && (
                  <button
                    type="button"
                    onClick={() => onDeletePhrase(phrase.id)}
                    aria-label="ลบประโยคนี้"
                    className="mr-2.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FF3B30]/10 text-[#FF3B30] transition-colors hover:bg-[#FF3B30] hover:text-white active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
