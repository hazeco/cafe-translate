import { Loader2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { translateText } from '@/lib/api';
import {
  customPhraseSchema,
  type PhraseCategory,
  type QuickPhrase,
} from '@/lib/phrases';
import type { AppSettings } from '@/lib/storage';

export function AddPhraseDialog({
  open,
  onClose,
  settings,
  categories,
  defaultCategoryId,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  categories: PhraseCategory[];
  defaultCategoryId?: string;
  onSave: (phrase: QuickPhrase) => void;
}) {
  const [categoryId, setCategoryId] = useState(
    defaultCategoryId || categories[0]?.id || 'greeting',
  );
  const [th, setTh] = useState('');
  const [en, setEn] = useState('');
  const [ru, setRu] = useState('');
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCategoryId(defaultCategoryId || categories[0]?.id || 'greeting');
      setError('');
    }
  }, [open, defaultCategoryId, categories]);

  const handleAutoTranslate = async () => {
    setError('');
    const trimmed = th.trim();
    if (!trimmed) {
      setError('กรุณาพิมพ์ข้อความภาษาไทยก่อนกดแปลอัตโนมัติ');
      return;
    }
    if (trimmed.length > 200) {
      setError('ข้อความภาษาไทยยาวเกิน 200 ตัวอักษร');
      return;
    }

    setTranslating(true);
    try {
      const [enRes, ruRes] = await Promise.all([
        translateText(settings, trimmed, 'en', false),
        translateText(settings, trimmed, 'ru', false),
      ]);
      setEn(enRes.translated);
      setRu(ruRes.translated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'แปลอัตโนมัติไม่สำเร็จ');
    } finally {
      setTranslating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = customPhraseSchema.safeParse({ categoryId, th, en, ru });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'กรุณากรอกข้อมูลให้ครบ');
      return;
    }

    onSave({
      id: `custom-${Date.now()}`,
      categoryId: parsed.data.categoryId,
      th: parsed.data.th,
      en: parsed.data.en,
      ru: parsed.data.ru,
      custom: true,
    });
    setTh('');
    setEn('');
    setRu('');
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="เพิ่มประโยคที่ใช้บ่อย"
      subtitle="เลือกหมวดหมู่ พิมพ์ภาษาไทย แล้วให้ระบบแปลเป็นอังกฤษและรัสเซียให้อัตโนมัติ"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-[#1D1D1F]">หมวดหมู่</label>
          <Select
            value={categoryId}
            onChange={setCategoryId}
            ariaLabel="เลือกหมวดหมู่"
            options={categories.map((cat) => ({
              value: cat.id,
              label: cat.name,
            }))}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-[#1D1D1F]">
            ข้อความภาษาไทย
          </label>
          <Input
            value={th}
            onChange={(e) => {
              setTh(e.target.value);
              setError('');
            }}
            placeholder="เช่น เมนูนี้หมดแล้วค่ะ รับอย่างอื่นแทนไหมคะ"
            maxLength={200}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAutoTranslate}
            disabled={translating || !th.trim()}
            className="mt-1.5 w-full"
          >
            {translating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                กำลังแปลเป็น English และ Русский...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#0071E3]" />
                แปลเป็น English &amp; Русский อัตโนมัติ
              </>
            )}
          </Button>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-[#1D1D1F]">
            English (แก้ไขได้ก่อนบันทึก)
          </label>
          <Input
            value={en}
            onChange={(e) => {
              setEn(e.target.value);
              setError('');
            }}
            placeholder="This item is sold out..."
            maxLength={250}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-[#1D1D1F]">
            Русский (แก้ไขได้ก่อนบันทึก)
          </label>
          <Input
            value={ru}
            onChange={(e) => {
              setRu(e.target.value);
              setError('');
            }}
            placeholder="Это блюдо закончилось..."
            maxLength={250}
          />
        </div>

        {error && (
          <p className="rounded-2xl bg-[#FF3B30]/10 px-4 py-2.5 text-sm font-medium text-[#FF3B30]">
            {error}
          </p>
        )}

        <div className="flex gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={onClose}
          >
            ยกเลิก
          </Button>
          <Button type="submit" className="flex-1">
            บันทึกประโยค
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
