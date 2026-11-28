import type * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-semibold tracking-wide text-[#6E6E73]',
        className,
      )}
      {...props}
    />
  );
}
