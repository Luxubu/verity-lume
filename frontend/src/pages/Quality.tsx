import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, CheckCircle2, Inbox, ShieldOff, Wand2 } from 'lucide-react'
import { api, type QualityField, type QualitySource, type TopProblem } from '../api/client'
import { Card } from '../components/ui/card'
import { Chips, Failed, Loading, Page, SourceChip } from '../components/bits'
import { FindingTag, fieldWords } from '../components/quality'
import { cn } from '../lib/utils'

// a share as a whole percent, and never 100% while one is missing, nor 0%
// while one is there
export function share(n: number, of: number): string {
  if (of === 0) return '—'
  const p = (n / of) * 100
  const shown = n === of ? 100 : n === 0 ? 0 : Math.min(99, Math.max(1, Math.round(p)))
  return `${shown}%`
}

// the problems page, looking for these
export function problemsLink(look: Record<string, string>): string {
  const p = new URLSearchParams(Object.entries(look).filter(([, v]) => v !== ''))
  const q = p.toString()
  return `/quality/problems${q ? `?${q}` : ''}`
}

function Bar({ n, of, tone }: { n: number; of: number; tone: string }) {
  const width = of === 0 ? 0 : (n / of) * 100
  return (
    <div className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
      <div className={cn('h-full rounded-full', tone)} style={{ width: `${width}%` }} />
    </div>
  )
}

// a share, its bar's colour by how good it is
const toneOf = (n: number, of: number) => (of === 0 || n / of >= 0.95 ? 'bg-emerald-500' : n / of >= 0.8 ? 'bg-amber-500' : 'bg-rose-500')

function Tile({ label, value, hint, icon, tone, to }: { label: string; value: string; hint: string; icon: React.ReactNode; tone: string; to?: string }) {
  const body = (
    <div className={cn('h-full rounded-xl border border-border bg-surface p-5 shadow-card transition-colors', to && 'hover:border-brand-300')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{value}</p>
          <p className="mt-1 text-xs text-ink-secondary">{hint}</p>
        </div>
        <div className={cn('rounded-lg p-2', tone)}>{icon}</div>
      </div>
    </div>
  )
  return to ? (
    <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 rounded-xl">
      {body}
    </Link>
  ) : (
    body
  )
}

function Sources({ rows, chosen }: { rows: QualitySource[]; chosen: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-4 py-3 sm:px-6">
        <h2 className="text-sm font-semibold text-ink">By source</h2>
        <p className="text-xs text-ink-secondary">The share of each source's records no rule found a problem in.</p>
      </div>
      <ul className="divide-y divide-border">
        {rows.map((s) => (
          <li key={s.source} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[9rem_minmax(8rem,1fr)_7rem_minmax(0,16rem)] sm:px-6', chosen === s.source && 'bg-brand-50/40')}>
            <div className="flex items-center gap-2">
              <SourceChip source={s.source} />
              <span className="text-xs text-ink-muted tabular-nums">{s.records.toLocaleString()}</span>
            </div>
            <div className="order-last col-span-2 flex items-center gap-3 sm:order-none sm:col-span-1">
              <Bar n={s.clean} of={s.records} tone={toneOf(s.clean, s.records)} />
              <span className="w-10 text-right text-xs font-medium tabular-nums text-ink">{share(s.clean, s.records)}</span>
            </div>
            <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs text-ink-secondary">
              {s.flagged > 0 && (
                <Link className="hover:underline" to={problemsLink({ source: s.source, kind: 'problem', severity: 'warn', held: 'false' })}>
                  {s.flagged.toLocaleString()} flagged
                </Link>
              )}
              {s.held > 0 && (
                <Link className="font-medium text-danger-700 hover:underline" to={problemsLink({ source: s.source, held: 'true' })}>
                  {s.held.toLocaleString()} held
                </Link>
              )}
              {s.flagged === 0 && s.held === 0 && <span className="text-emerald-700">no problems</span>}
            </div>
            <div className="hidden min-w-0 truncate text-xs text-ink-muted sm:block">
              {s.top_rule ? (
                <Link className="hover:underline" to={problemsLink({ source: s.source, rule: s.top_rule })} title={s.top_rule}>
                  most found: {s.top_rule} ({s.top_count.toLocaleString()})
                </Link>
              ) : (
                '—'
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Fields({ rows, source }: { rows: QualityField[]; source: string }) {
  const shown = rows.filter((f) => f.filled > 0 || f.problems > 0)
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-4 py-3 sm:px-6">
        <h2 className="text-sm font-semibold text-ink">By field{source && <> in <SourceChip source={source} /></>}</h2>
        <p className="text-xs text-ink-secondary">How many records have a value in each field, and how many of those values pass every rule.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-2 font-semibold sm:px-6">Field</th>
              <th className="px-3 py-2 font-semibold">Has a value</th>
              <th className="px-3 py-2 font-semibold">Valid</th>
              <th className="px-4 py-2 text-right font-semibold sm:px-6">Problems</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((f) => (
              <tr key={f.field}>
                <td className="whitespace-nowrap px-4 py-2.5 font-medium text-ink sm:px-6">{fieldWords(f.field)}</td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Bar n={f.filled} of={f.records} tone="bg-brand-500" />
                    <span className="w-10 text-right text-xs tabular-nums text-ink-secondary">{share(f.filled, f.records)}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Bar n={f.valid} of={f.filled} tone={toneOf(f.valid, f.filled)} />
                    <span className="w-10 text-right text-xs tabular-nums text-ink-secondary">{share(f.valid, f.filled)}</span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums sm:px-6">
                  {f.problems > 0 ? (
                    <Link className="font-medium text-brand-600 hover:underline" to={problemsLink({ field: f.field, source, kind: 'problem', held: 'false' })}>
                      {f.problems.toLocaleString()}
                    </Link>
                  ) : (
                    <span className="text-ink-muted">0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Top({ rows, source }: { rows: TopProblem[]; source: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-4 py-3 sm:px-6">
        <h2 className="text-sm font-semibold text-ink">Found most</h2>
        <p className="text-xs text-ink-secondary">The rules that found the most problems. Tap one to see each record.</p>
      </div>
      {rows.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-ink-muted sm:px-6">
          <CheckCircle2 className="h-4 w-4 text-success-600" /> No problems found.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((t) => (
            <li key={t.rule}>
              <Link to={problemsLink({ rule: t.rule, source })} className="flex items-start gap-3 px-4 py-3 text-sm hover:bg-surface-subtle sm:px-6">
                <FindingTag finding={{ kind: 'problem', severity: t.severity }} />
                <div className="min-w-0 flex-1">
                  <p className="text-ink">
                    <span className="font-medium">{fieldWords(t.field)}</span> <span className="text-ink-secondary">· {t.says}</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">{t.rule}</p>
                </div>
                <span className="whitespace-nowrap text-right text-xs tabular-nums text-ink-secondary">
                  {t.records > 0 && <>{t.records.toLocaleString()} record{t.records === 1 ? '' : 's'}</>}
                  {t.records > 0 && t.held > 0 && <br />}
                  {t.held > 0 && <span className="text-danger-700">{t.held.toLocaleString()} held</span>}
                </span>
                <ArrowRight className="mt-0.5 h-4 w-4 flex-shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function Quality() {
  const [params, setParams] = useSearchParams()
  const source = params.get('source') ?? ''
  // every source, for the choices, whichever is chosen
  const all = useQuery({ queryKey: ['quality-summary', ''], queryFn: () => api.qualitySummary('') })
  const { data, error, isLoading } = useQuery({
    queryKey: ['quality-summary', source],
    queryFn: () => api.qualitySummary(source),
    placeholderData: keepPreviousData,
  })
  const sources = all.data?.sources.map((s) => s.source) ?? []
  const options = [{ value: '', label: 'All sources' }, ...sources.map((s) => ({ value: s, label: s }))]
  const t = data?.tiles

  return (
    <Page title="Data quality" subtitle="How clean the records are, by source and by field, and what the rules found most.">
      {error ? (
        <Failed error={error} />
      ) : isLoading || !data || !t ? (
        <Loading />
      ) : t.records === 0 && t.held === 0 ? (
        <Card className="px-6 py-12 text-center text-sm text-ink-muted">
          No records yet: what the rules find shows here once records are loaded or added.
        </Card>
      ) : (
        <>
          {sources.length > 1 && (
            <Card className="p-3 sm:p-4">
              <Chips label="Source" options={options} value={source} onChange={(v) => setParams(v ? { source: v } : {})} />
            </Card>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile
              label="Clean"
              value={share(t.clean, t.records)}
              hint={`${t.clean.toLocaleString()} of ${t.records.toLocaleString()} records with no problem`}
              icon={<CheckCircle2 className="h-4 w-4" />}
              tone="bg-emerald-50 text-emerald-600"
            />
            <Tile
              label="Need fixing"
              value={t.held.toLocaleString()}
              hint={t.held === 0 ? 'No rows held' : 'Rows held in quarantine, kept out until a steward fixes or drops them'}
              icon={<Inbox className="h-4 w-4" />}
              tone={t.held === 0 ? 'bg-slate-100 text-slate-600' : 'bg-danger-50 text-danger-700'}
              to={t.held > 0 ? problemsLink({ held: 'true', source }) : undefined}
            />
            <Tile
              label="Flagged"
              value={t.flagged.toLocaleString()}
              hint={t.set_aside > 0 ? `Kept, with a problem; ${t.set_aside.toLocaleString()} with an id set aside, not matched on` : 'Records kept, with a problem to look at'}
              icon={t.set_aside > 0 ? <ShieldOff className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              tone="bg-amber-50 text-amber-600"
              to={t.flagged > 0 ? problemsLink({ kind: 'problem', severity: 'warn', held: 'false', source }) : undefined}
            />
            <Tile
              label="Fixed automatically"
              value={t.fixed.toLocaleString()}
              hint="Values read right as they were kept, such as a ZIP given back its leading zero"
              icon={<Wand2 className="h-4 w-4" />}
              tone="bg-brand-50 text-brand-600"
              to={t.fixed > 0 ? problemsLink({ status: 'fixed', source }) : undefined}
            />
          </div>
          <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm text-ink-secondary sm:px-6">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Dealt with</span>
            <Link className="hover:underline" to={problemsLink({ status: 'corrected', source })}>
              <span className="font-semibold tabular-nums text-ink">{t.corrected.toLocaleString()}</span> corrected
            </Link>
            <Link className="hover:underline" to={problemsLink({ status: 'accepted', source })}>
              <span className="font-semibold tabular-nums text-ink">{t.accepted.toLocaleString()}</span> accepted as no problem
            </Link>
            <span>
              {t.oldest_open_days === null ? (
                'No problem is open'
              ) : (
                <>
                  Oldest open problem: <span className="font-semibold tabular-nums text-ink">{t.oldest_open_days === 0 ? 'today' : `${t.oldest_open_days} day${t.oldest_open_days === 1 ? '' : 's'}`}</span>
                </>
              )}
            </span>
          </Card>
          <Sources rows={all.data?.sources ?? data.sources} chosen={source} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Fields rows={data.fields} source={source} />
            <Top rows={data.top} source={source} />
          </div>
        </>
      )}
    </Page>
  )
}
