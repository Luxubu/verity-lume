import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from 'react'
import * as ToastPrimitive from '@radix-ui/react-toast'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface ToastOptions {
  title: string
  description?: string
  variant?: 'default' | 'destructive'
  /** ms before auto-dismiss; destructive toasts default longer. */
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

interface ToastContextValue {
  toast: (opts: ToastOptions) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let nextId = 1

/**
 * App-wide toast layer built on the (previously installed but unused)
 * Radix toast primitives. Mount ONCE near the root; fire from anywhere
 * with `useToast().toast({...})` or, outside React (event listeners,
 * the API client), via the module-level `toastOutsideReact`.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const toast = useCallback((opts: ToastOptions) => {
    setItems((prev) => [...prev.slice(-4), { ...opts, id: nextId++ }])
  }, [])

  // Bridge for non-React callers (window error listeners, api client).
  // Registered on mount; safe because the provider is mounted exactly once.
  toastBridge = toast

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      <ToastPrimitive.Provider swipeDirection="right">
        {children}
        {items.map((t) => (
          <ToastPrimitive.Root
            key={t.id}
            duration={t.duration ?? (t.variant === 'destructive' ? 8000 : 4000)}
            onOpenChange={(open) => {
              if (!open) dismiss(t.id)
            }}
            className={cn(
              'pointer-events-auto relative flex w-full items-start gap-3 rounded-md border p-4 pr-8 shadow-lg',
              'data-[state=open]:animate-in data-[state=open]:slide-in-from-right',
              t.variant === 'destructive'
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-border bg-white text-foreground'
            )}
          >
            <div className="grid gap-1">
              <ToastPrimitive.Title className="text-sm font-semibold">
                {t.title}
              </ToastPrimitive.Title>
              {t.description && (
                <ToastPrimitive.Description className="text-sm opacity-80">
                  {t.description}
                </ToastPrimitive.Description>
              )}
            </div>
            <ToastPrimitive.Close
              aria-label="Dismiss notification"
              className="absolute right-2 top-2 rounded p-1 opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-4 right-4 z-[100] flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2 outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}

// ── Non-React bridge ─────────────────────────────────────────────────────
// The global error listeners in main.tsx run outside any component. They
// call this; it no-ops (console only) if the provider hasn't mounted yet.

let toastBridge: ((opts: ToastOptions) => void) | null = null

export function toastOutsideReact(opts: ToastOptions): void {
  if (toastBridge) {
    toastBridge(opts)
  } else {
    console.error('toast (provider not mounted):', opts.title, opts.description)
  }
}
