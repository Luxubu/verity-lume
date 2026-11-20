import React from 'react'
import { cn } from '../../lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost' | 'destructive' | 'secondary'
  size?: 'sm' | 'md' | 'lg'
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'md', ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400',
        {
          'bg-brand-600 text-white hover:bg-brand-700 shadow-sm':         variant === 'default',
          'border border-border text-ink-secondary hover:bg-surface-muted hover:text-ink': variant === 'outline',
          'text-ink-secondary hover:bg-surface-muted hover:text-ink':     variant === 'ghost',
          'bg-danger-600 text-white hover:bg-danger-700 shadow-sm':       variant === 'destructive',
          'bg-surface-muted text-ink hover:bg-border':                    variant === 'secondary',
          'px-2.5 py-1.5 text-xs gap-1.5': size === 'sm',
          'px-4 py-2 text-sm gap-2':       size === 'md',
          'px-5 py-2.5 text-sm gap-2':     size === 'lg',
        },
        className,
      )}
      {...props}
    />
  ),
)
Button.displayName = 'Button'
