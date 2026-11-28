import type * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'flex h-12 w-full rounded-2xl border border-black/10 bg-[#F5F5F7] px-4 text-base text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none transition-colors disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
