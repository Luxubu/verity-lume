import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Search, ShieldOff, X } from 'lucide-react'
import { api, DQ_FIELDS, type Problem, type ProblemSearch } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Chips, Failed, Loading, Page, SourceChip } from '../components/bits'
import { FindingTag, fieldWords } from '../components/quality'
import { titleCase } from '../lib/format'
import { cn } from '../lib/utils'

const PAGE = 50

const KINDS = [
  { value: '', label: 'All' },
  { value: 'problem', label: 'Problems' },
  { value: 'fixed', label: 'Fixed automatically' },
] as const

const SEVERITIES = [
  { value: '', label: 'Any' },
  { value: 'fatal', label: 'Hold' },
  { value: 'warn', label: 'Flag' },
  { value: 'info', label: 'Note' },
] as const

const WHERES = [
  { value: '', label: 'Anywhere' },
  { value: 'false', label: 'Records kept' },
  { value: 'true', label: 'Rows held' },
] as const

const SELECT = 'h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300 sm:flex-none'

// Where a problem is: its record and the record's master, or the row held
// and its batch.
function Where({ p }: { p: Problem }) {
  if (p.record === null) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <SourceChip source={p.source} />
        {p.batch !== null ? (
          <Link to={`/batches/${p.batch}`} className="font-medium text-danger-700 hover:underline">
            Held: line {p.line} of batch #{p.batch}
          </Link>
        ) : (
          <span className="font-medium text-danger-700">Held</span>
        )}
      </span>
    )
  }
  const [source, ...rest] = p.record.split('-')
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {p.master !== null ? (
        <Link to={`/masters/${p.master}`} className="font-medium text-brand-600 hover:text-brand-700 hover:underline">
          {titleCase(p.name ?? '') || 'No name'}
        </Link>
      ) : (
        <span className="font-medium text-ink">{titleCase(p.name ?? '') || 'No name'}</span>
      )}
      <SourceChip source={source} />
      <span className="break-all font-mono text-[11px] text-ink-muted">{rest.join('-')}</span>
      {p.master !== null && <span className="text-xs text-ink-muted">in master #{p.master}</span>}
    </span>
  )
}

export default function Problems() {
  const [params, setParams] = useSearchParams()
  const look: ProblemSearch = {
    q: params.get('q') ?? '',
    source: params.get('source') ?? '',
    field: params.get('field') ?? '',
    rule: params.get('rule') ?? '',
    severity: (params.get('severity') ?? '') as ProblemSearch['severity'],
    kind: (params.get('kind') ?? '') as ProblemSearch['kind'],
    held: (params.get('held') ?? '') as ProblemSearch['held'],
  }
  const pageNo = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [typed, setTyped] = useState(look.q)
  const sent = useRef(look.q)

  // the look as it is now, with one part changed, from its first page
  const set = (change: Partial<ProblemSearch>) => {
    const next: Record<string, string> = { ...look, ...change }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '')))
  }

  useEffect(() => {
    if (look.q !== sent.current) {
      sent.current = look.q
      setTyped(look.q)
    }
  }, [look.q])

  // a search waits until typing stops, and takes the place of the one before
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

  const summary = useQuery({ queryKey: ['quality-summary', ''], queryFn: () => api.qualitySummary(''), staleTime: 60_000 })
  const rules = useQuery({ queryKey: ['quality-rules'], queryFn: api.qualityRules, staleTime: 60_000 })
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['problems', look, pageNo],
    queryFn: () => api.problems(look, PAGE, (pageNo - 1) * PAGE),
    placeholderData: keepPreviousData,
  })

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))
  const narrowed = Object.values(look).some((v) => v !== '')
  const go = (p: number) => {
    setParams({ ...Object.fromEntries(params), page: String(p) })
    document.querySelector('main')?.scrollTo({ top: 0 })
  }
  const sources = summary.data?.sources.map((s) => s.source) ?? []
  const rules_ = rules.data ?? []

  return (
    <Page title="Problems" subtitle="Each problem the data-quality rules found, and each value they fixed, the latest first.">
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Search by name, record id, #master or rule"
              aria-label="Search the problems"
              className="pl-9"
              autoFocus
            />
          </div>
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
        <div className="flex flex-wrap gap-2">
          <select value={look.source} onChange={(e) => set({ source: e.target.value })} aria-label="Source" className={SELECT}>
            <option value="">Every source</option>
            {look.source !== '' && !sources.includes(look.source) && <option value={look.source}>{look.source}</option>}
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select value={look.field} onChange={(e) => set({ field: e.target.value })} aria-label="Field" className={SELECT}>
            <option value="">Every field</option>
            {DQ_FIELDS.map((f) => (
              <option key={f} value={f}>
                {fieldWords(f)}
              </option>
            ))}
          </select>
          <select value={look.rule} onChange={(e) => set({ rule: e.target.value })} aria-label="Rule" className={SELECT}>
            <option value="">Every rule</option>
            {look.rule !== '' && !rules_.some((r) => r.name === look.rule) && <option value={look.rule}>{look.rule}</option>}
            {rules_.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name} ({r.count.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Chips label="Show" options={KINDS} value={look.kind} onChange={(v) => set({ kind: v })} />
          <Chips label="What it does" options={SEVERITIES} value={look.severity} onChange={(v) => set({ severity: v })} />
          <Chips label="Where" options={WHERES} value={look.held} onChange={(v) => set({ held: v })} />
        </div>
      </Card>

      {error ? (
        <Failed error={error} />
      ) : isLoading ? (
        <Loading />
      ) : (
        <Card className="overflow-hidden">
          {data?.problems.length ? (
            <ul className="divide-y divide-border">
              {data.problems.map((p) => (
                <li key={p.id} className="flex flex-col gap-1.5 px-4 py-3 text-sm sm:flex-row sm:items-start sm:gap-3 sm:px-6">
                  <div className="flex flex-shrink-0 items-center gap-2 sm:w-36">
                    <FindingTag finding={p} />
                    <span className="font-medium text-ink">{fieldWords(p.field)}</span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-ink-secondary">{p.message}</p>
                    <p className="text-xs text-ink-muted">
                      <Where p={p} />
                    </p>
                  </div>
                  <div className="flex flex-shrink-0 flex-col gap-1 text-xs text-ink-muted sm:items-end">
                    {p.set_aside && (
                      <span className="inline-flex items-center gap-1 font-medium text-warning-700">
                        <ShieldOff className="h-3 w-3" /> set aside: not matched on
                      </span>
                    )}
                    <span className={cn('font-mono text-[11px]')}>{p.rule}</span>
                    <span>{new Date(p.found_ms).toLocaleString()}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-6 py-12 text-center text-sm text-ink-muted">
              {narrowed ? 'Nothing found. Try fewer words, or another source, field or rule.' : 'No problems found: the rules found nothing wrong yet.'}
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
