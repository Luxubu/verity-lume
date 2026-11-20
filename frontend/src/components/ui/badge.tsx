import { cn } from '../../lib/utils'

interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'error' | 'outline' | 'secondary'
  className?: string
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        {
          'bg-brand-100 text-brand-700':          variant === 'default',
          'bg-success-50 text-success-700':        variant === 'success',
          'bg-warning-50 text-warning-700':        variant === 'warning',
          'bg-danger-50 text-danger-700':          variant === 'error',
          'border border-border text-ink-secondary': variant === 'outline',
          'bg-surface-muted text-ink-secondary':   variant === 'secondary',
        },
        className,
      )}
    >
      {children}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const variant = ((): BadgeProps['variant'] => {
    switch (status) {
      case 'ACTIVE':
      case 'APPROVED':
      case 'CLEAN':
        return 'success'
      case 'PENDING':
        return 'warning'
      case 'MERGED':
      case 'DELETED':
      case 'REJECTED':
        return 'secondary'
      case 'FATAL':
        return 'error'
      case 'PERSON':
        return 'default'
      default:
        return 'outline'
    }
  })()
  return <Badge variant={variant}>{status}</Badge>
}
