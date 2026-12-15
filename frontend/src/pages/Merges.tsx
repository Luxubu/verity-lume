import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, GitMerge, Search, Undo2, UserPlus, X } from 'lucide-react'
import { api, type FoundMerge, type MergeEvent } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Failed, Loading, Page, RuleChip, SourceChip } from '../components/bits'
import { percent, ruleParts, titleCase } from '../lib/format'
import { cn } from '../lib/utils'

const PAGE = 50

const KINDS: { value: MergeEvent['kind'] | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'auto', label: 'By a rule' },
  { value: 'steward', label: 'By a steward' },
  { value: 'unmerge', label: 'Undone' },
]

const WHENS = [
  { value: '', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
] as const

// The time a `when` starts at, worked out as the search is sent: today from
// local midnight, the others back from now.
function since(when: string): number | null {
  if (when === 'today') {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  const days = when === '7d' ? 7 : when === '30d' ? 30 : 0
  return days ? Date.now() - days * 24 * 60 * 60 * 1000 : null
}

const KIND_ICON = {
  auto: <UserPlus className="h-3.5 w-3.5" />,
  steward: <GitMerge className="h-3.5 w-3.5" />,
  unmerge: <Undo2 className="h-3.5 w-3.5" />,
}

const KIND_TONE = {
  auto: 'bg-emerald-50 text-emerald-700',
  steward: 'bg-brand-50 text-brand-700',
  unmerge: 'bg-amber-50 text-amber-700',
}

// A master by its number and name: a link while it is a master, its number
// alone once a steward's merge took it in.
function MasterNamed({ id, name }: { id: number | null; name: string | null }) {
  if (id === null) return <span>a master of its own</span>
  if (name === null) return <span className="font-medium text-ink">#{id}</span>
  return (
    <Link to={`/masters/${id}`} className="font-medium text-brand-600 hover:text-brand-700 hover:underline">
      #{id} {titleCase(name)}
    </Link>
  )
}

// The records an event moved: each one's source, the rest of its id, and
// its name, the first three and how many more.
function Records({ ids, names }: { ids: string[]; names: string[] }) {
  const shown = ids.slice(0, 3)
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-middle">
      {shown.map((id, i) => {
        const [source, ...rest] = id.split('-')
        return (
          <span key={id} className="inline-flex items-center gap-1.5">
            <span className="font-medium text-ink">{titleCase(names[i] ?? '') || 'No name'}</span>
            <SourceChip source={source} />
            <span className="hidden break-all font-mono text-[11px] text-ink-muted sm:inline">{rest.join('-')}</span>
          </span>
        )
      })}
      {ids.length > shown.length && <span className="text-xs text-ink-muted">and {ids.length - shown.length} more</span>}
    </span>
  )
}

function Rule({ e }: { e: MergeEvent }) {
  if (!e.rule) return null
  return (
    <>
      {' '}by <RuleChip code={e.rule} />
      {e.score !== null && <span className="tabular-nums"> {percent(e.score)}</span>}
    </>
  )
}

// One event, in words.
function Said({ f }: { f: FoundMerge }) {
  const e = f.event
  const who = <span className="font-medium text-ink">{e.by}</span>
  const n = e.records.length
  if (e.kind === 'auto') {
    return (
      <span>
        <Records ids={e.records} names={f.names} /> joined <MasterNamed id={e.kept} name={f.kept_name} />
        <Rule e={e} />, sent by {who}
      </span>
    )
  }
  if (e.kind === 'steward') {
    return (
      <span>
        Master {e.gone !== null ? <MasterNamed id={e.gone} name={f.gone_name} /> : 'that was'} ({n} record{n === 1 ? '' : 's'}: <Records ids={e.records} names={f.names} />) went into{' '}
        <MasterNamed id={e.kept} name={f.kept_name} />
        <Rule e={e} />, decided by {who}
      </span>
    )
  }
  return (
    <span>
      <Records ids={e.records} names={f.names} /> taken out of <MasterNamed id={e.kept} name={f.kept_name} />, into{' '}
      <MasterNamed id={e.gone} name={f.gone_name} />, by {who}
    </span>
  )
}

function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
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

export default function Merges() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const kind = (params.get('kind') ?? '') as MergeEvent['kind'] | ''
  const rule = params.get('rule') ?? ''
  const when = params.get('when') ?? ''
  const pageNo = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [typed, setTyped] = useState(q)
  // what was typed when the search was last sent
  const sent = useRef(q)

  // the search as it is now, with one part changed and the first page again
  const set = (change: Record<string, string>) => {
    const next: Record<string, string> = { q, kind, rule, when, ...change }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')))
  }

  // a search the address brings, going back or forward, is shown in the box
  useEffect(() => {
    if (q !== sent.current) {
      sent.current = q
      setTyped(q)
    }
  }, [q])

  // the search waits until typing stops, and takes the place of the one
  // before it, so going back leaves the page and not a word half typed
  useEffect(() => {
    if (typed === sent.current) return
    const t = setTimeout(() => {
      sent.current = typed
      const next = new URLSearchParams(params)
      if (typed) next.set('q', typed)
      else next.delete('q')
      next.delete('page')
      setParams(next, { replace: true })
    }, 250)
    return () => clearTimeout(t)
  }, [typed, params, setParams])

  const rules = useQuery({ queryKey: ['merge-rules'], queryFn: api.mergeRules, staleTime: 60_000 })
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['merges', q, kind, rule, when, pageNo],
    queryFn: () => api.merges({ q, kind, rule, since: since(when) }, PAGE, (pageNo - 1) * PAGE),
    placeholderData: keepPreviousData,
  })

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))
  const narrowed = q !== '' || kind !== '' || rule !== '' || when !== ''
  const go = (p: number) => {
    setParams({ ...Object.fromEntries(params), page: String(p) })
    document.querySelector('main')?.scrollTo({ top: 0 })
  }
  // a rule the address names, before the rules are in or if none has it now
  const rules_ = rules.data ?? []
  const unlisted = rule !== '' && !rules_.some((r) => r.name === rule)
  const ruleLabel = (code: string) => {
    const { number, words } = ruleParts(code)
    return number !== null ? `Rule ${number} · ${words}` : code
  }

  return (
    <Page title="Merge history" subtitle="Every time records came together, and every time that was undone, the latest first.">
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Search by name, record, #number, who or why"
              aria-label="Search the merge history"
              className="pl-9"
              autoFocus
            />
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <select
              value={rule}
              onChange={(e) => set({ rule: e.target.value })}
              aria-label="Rule"
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300 sm:flex-none"
            >
              <option value="">Every rule</option>
              {unlisted && <option value={rule}>{ruleLabel(rule)}</option>}
              {rules_.map((r) => (
                <option key={r.name} value={r.name}>
                  {ruleLabel(r.name)} ({r.count.toLocaleString()})
                </option>
              ))}
            </select>
            {narrowed && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTyped('')
                  setParams({})
                }}
              >
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Chips label="Kind" options={KINDS} value={kind} onChange={(v) => set({ kind: v })} />
          <Chips label="When" options={WHENS} value={when as (typeof WHENS)[number]['value']} onChange={(v) => set({ when: v })} />
        </div>
      </Card>

      {error ? (
        <Failed error={error} />
      ) : isLoading ? (
        <Loading />
      ) : (
        <Card className="overflow-hidden">
          {data?.merges.length ? (
            <ul className="divide-y divide-border">
              {data.merges.map((f) => (
                <li key={f.event.id} className={cn('flex gap-3 px-4 py-3 text-sm text-ink-secondary sm:px-6', f.event.reversed_by !== null && 'opacity-70')}>
                  <span className={cn('mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full', KIND_TONE[f.event.kind])}>{KIND_ICON[f.event.kind]}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="leading-6">
                      <Said f={f} />
                    </p>
                    {f.event.reason && <p className="break-words italic text-ink">“{f.event.reason}”</p>}
                    <p className="text-xs text-ink-muted">
                      #{f.event.id} · {new Date(f.event.at_ms).toLocaleString()}
                      {f.event.reverses !== null && <> · undid #{f.event.reverses}</>}
                      {f.event.reversed_by !== null && <> · undone by #{f.event.reversed_by}</>}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-6 py-12 text-center text-sm text-ink-muted">
              {narrowed ? 'Nothing found. Try fewer words, or another kind, rule or time.' : 'No merges yet: they show here once records are loaded or added.'}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-ink-secondary">
            <span>
              {(data?.total ?? 0).toLocaleString()} {narrowed ? 'found' : 'in all'}
              {isFetching && <span className="ml-2 text-ink-muted">updating…</span>}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pageNo <= 1} onClick={() => go(pageNo - 1)} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="tabular-nums">
                {pageNo} / {pages}
              </span>
              <Button variant="outline" size="sm" disabled={pageNo >= pages} onClick={() => go(pageNo + 1)} aria-label="Next page">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </Page>
  )
}
