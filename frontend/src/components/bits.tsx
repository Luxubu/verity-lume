import { Link } from 'react-router-dom'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'
import { SOURCE_COLORS, ago, dateTime, percent, ruleParts } from '../lib/format'
import { Tooltip } from './ui/tooltip'

export function Page({ title, subtitle, actions, wide, children }: { title: string; subtitle?: string; actions?: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`mx-auto ${wide ? 'max-w-none' : 'max-w-7xl'} p-4 sm:p-6 lg:p-8 space-y-6`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-12 justify-center text-sm text-ink-muted">
      <Loader2 className="w-4 h-4 animate-spin" /> {label}…
    </div>
  )
}

export function Failed({ error }: { error: unknown }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700">
      <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
      <span>{error instanceof Error ? error.message : String(error)}</span>
    </div>
  )
}

export function SourceChip({ source }: { source: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset', SOURCE_COLORS[source] ?? 'bg-slate-50 text-slate-600 ring-slate-200')}>
      {source}
    </span>
  )
}

export function RuleChip({ code }: { code: string }) {
  const { number, words } = ruleParts(code)
  return (
    <Tooltip content={<span className="font-mono">{code}</span>}>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
        {number !== null && <span className="font-semibold">Rule {number}</span>}
        <span className="text-brand-600/80">{words}</span>
      </span>
    </Tooltip>
  )
}

export function ScoreBar({ score }: { score: number }) {
  const tone = score >= 0.95 ? 'bg-emerald-500' : score >= 0.8 ? 'bg-amber-500' : 'bg-slate-400'
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 rounded-full bg-surface-muted overflow-hidden">
        <div className={cn('h-full rounded-full', tone)} style={{ width: percent(Math.min(score, 1)) }} />
      </div>
      <span className="text-xs tabular-nums text-ink-secondary">{percent(score)}</span>
    </div>
  )
}

// How likely a review's two records are one person, as the load's model has it.
export function Likelihood({ value }: { value: number | null }) {
  if (value === null) return null
  const shown = value >= 0.995 ? '>99%' : value <= 0.005 ? '<1%' : `${Math.round(value * 100)}%`
  const tone = value >= 0.9 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : value >= 0.5 ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-rose-50 text-rose-700 ring-rose-200'
  return (
    <Tooltip content="How likely the two are one person, from how often one person's records agree in each field, learned from this load">
      <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset tabular-nums', tone)}>
        {shown} one person
      </span>
    </Tooltip>
  )
}

export function MasterLink({ id, children }: { id: number; children?: React.ReactNode }) {
  return (
    <Link to={`/masters/${id}`} className="font-medium text-brand-600 hover:text-brand-700 hover:underline">
      {children ?? `#${id}`}
    </Link>
  )
}

export function Stat({ label, value, hint, icon, tone = 'brand' }: { label: string; value: React.ReactNode; hint?: string; icon: React.ReactNode; tone?: 'brand' | 'emerald' | 'amber' | 'slate' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    slate: 'bg-slate-100 text-slate-600',
  }
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{value}</p>
          {hint && <p className="mt-1 text-xs text-ink-secondary">{hint}</p>}
        </div>
        <div className={cn('rounded-lg p-2', tones[tone])}>{icon}</div>
      </div>
    </div>
  )
}

// A row of choices, one of them chosen: a filter's.
export function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div
      className="flex w-full items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:w-auto sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label={label}
    >
      <span className="mr-1 flex-shrink-0 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors sm:px-3',
            value === o.value ? 'bg-brand-600 text-white ring-brand-600' : 'bg-surface text-ink-secondary ring-border hover:bg-surface-subtle',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// A time as people read it, "Dec 17, 2026, 7:19 PM"; how long ago on hover
export function When({ ms, className }: { ms: number; className?: string }) {
  return (
    <time dateTime={new Date(ms).toISOString()} title={ago(ms)} className={className}>
      {dateTime(ms)}
    </time>
  )
}
