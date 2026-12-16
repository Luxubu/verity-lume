import { useEffect } from 'react'
import { X } from 'lucide-react'

// A dialog over the page, as Verity's user screens open them: a title, what
// it is about, a body, and the buttons at its foot. Escape, the cross or a
// click outside closes it.
export function Modal({ title, subtitle, onClose, children, footer, wide }: {
  title: string
  // a wider dialog, for a form with more in it
  wide?: boolean
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
        // not a double click's second, whose first opened it: nor may it take
        // the focus from the body
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => { if (e.detail < 2) onClose() }}
      />
      <div className={`relative z-10 flex max-h-full w-full ${wide ? 'max-w-2xl' : 'max-w-md'} flex-col rounded-2xl bg-surface shadow-modal`}>
        <div className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-border px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-sm text-ink-muted">{subtitle}</p>}
          </div>
          <button className="text-ink-muted transition-colors hover:text-ink" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-shrink-0 flex-wrap justify-end gap-2 border-t border-border px-6 py-4 [&>button]:whitespace-nowrap">{footer}</div>}
      </div>
    </div>
  )
}
