import { cn } from '@/lib/utils';

export function Switch({
  checked,
  onCheckedChange,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]',
        checked ? 'bg-[#34C759]' : 'bg-black/15',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200',
          checked ? 'translate-x-6.5' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}
