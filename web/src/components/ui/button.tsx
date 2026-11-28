import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]',
  {
    variants: {
      variant: {
        default: 'bg-[#0071E3] text-white hover:bg-[#0077ED] shadow-xs',
        dark: 'bg-[#1D1D1F] text-white hover:bg-[#2C2C2E]',
        secondary: 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]',
        outline:
          'border border-black/10 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]',
        ghost: 'text-[#1D1D1F] hover:bg-black/5',
        destructive: 'bg-[#FF3B30] text-white hover:bg-[#E0352B]',
      },
      size: {
        default: 'h-12 px-5 text-base',
        sm: 'h-10 px-4 text-sm',
        lg: 'h-14 px-7 text-lg',
        icon: 'h-11 w-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
