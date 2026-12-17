import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Pencil, Search, ShieldOff, Wrench, X } from 'lucide-react'
import { api, DQ_FIELDS, type Problem, type ProblemSearch } from '../api/client'
import { AcceptProblem, Advice, ReopenProblem } from '../components/ProblemActions'
import { CorrectRecord } from '../components/CorrectRecord'
import { useSession } from '../auth'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Chips, Failed, Loading, Page, SourceChip } from '../components/bits'
import { FindingTag, fieldWords } from '../components/quality'
import { titleCase } from '../lib/format'
import { cn } from '../lib/utils'

const PAGE = 50

// what a problem is now; open, the ones still to deal with, first
const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'corrected', label: 'Corrected' },
  { value: 'fixed', label: 'Fixed automatically' },
  { value: 'all', label: 'All' },
] as const
type StatusChip = (typeof STATUSES)[number]['value']

const EMPTY: Record<StatusChip, string> = {
  open: 'No open problems: every one has been dealt with.',
  accepted: 'No problem has been accepted as none yet.',
  corrected: 'No problem has been taken away by a correction yet.',
  fixed: 'No value has been fixed as it was kept.',
  all: 'No problems found: the rules found nothing wrong yet.',
}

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

// How a problem was dealt with, or the buttons to deal with it.
function Dealt({ p, mayDecide, onAccept, onCorrect }: { p: Problem; mayDecide: boolean; onAccept: () => void; onCorrect: () => void }) {
  if (p.status === 'accepted') {
    return (
      <div className="flex flex-col gap-1.5 sm:items-end">
        <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-xs font-medium text-success-700">
          <CheckCircle2 className="h-3 w-3" /> Accepted by {p.decided_by}
        </span>
        {p.reason && <span className="max-w-xs break-words text-xs italic text-ink-secondary sm:text-right">“{p.reason}”</span>}
        {mayDecide && <ReopenProblem problem={p} />}
      </div>
    )
  }
  if (p.status === 'corrected') {
    return (
      <div className="flex flex-col gap-1.5 sm:items-end">
        <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-xs font-medium text-success-700">
          <Wrench className="h-3 w-3" /> Corrected{p.decided_by ? ` by ${p.decided_by}` : ''}
        </span>
        {p.reason && <span className="max-w-xs break-words text-xs italic text-ink-secondary sm:text-right">“{p.reason}”</span>}
      </div>
    )
  }
  if (p.status !== 'open' || p.record === null || !mayDecide) return null
  return (
    <div className="flex flex-wrap gap-1.5 sm:justify-end">
      <Button size="sm" onClick={onCorrect}>
        <Pencil className="h-3.5 w-3.5" /> Correct
      </Button>
      <Button variant="outline" size="sm" onClick={onAccept}>
        <CheckCircle2 className="h-3.5 w-3.5" /> Not a problem
      </Button>
    </div>
  )
}

export default function Problems() {
  const [params, setParams] = useSearchParams()
  const { user } = useSession()
  const mayDecide = user.role !== 'viewer'
  const [accepting, setAccepting] = useState<Problem | null>(null)
  const [correcting, setCorrecting] = useState<Problem | null>(null)
  const statusChip = (params.get('status') ?? 'open') as StatusChip
  const look: ProblemSearch = {
    q: params.get('q') ?? '',
    source: params.get('source') ?? '',
    field: params.get('field') ?? '',
    rule: params.get('rule') ?? '',
    severity: (params.get('severity') ?? '') as ProblemSearch['severity'],
    kind: (params.get('kind') ?? '') as ProblemSearch['kind'],
    held: (params.get('held') ?? '') as ProblemSearch['held'],
    status: statusChip === 'all' ? '' : statusChip,
  }
  const pageNo = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [typed, setTyped] = useState(look.q)
  const sent = useRef(look.q)

  // the look as it is now, with one part changed, from its first page; open
  // is what a look shows unless it says otherwise, and `all` every one
  const set = (change: Partial<ProblemSearch> & { chip?: StatusChip }) => {
    const { chip, ...rest } = change
    const next: Record<string, string> = { ...look, ...rest, status: '' }
    const out = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== ''))
    const st = chip ?? statusChip
    if (st !== 'open') out.status = st
    setParams(out)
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
  const narrowed = Object.entries(look).some(([k, v]) => k !== 'status' && v !== '')
  const go = (p: number) => {
    setParams({ ...Object.fromEntries(params), page: String(p) })
    document.querySelector('main')?.scrollTo({ top: 0 })
  }
  const sources = summary.data?.sources.map((s) => s.source) ?? []
  const rules_ = rules.data ?? []

  return (
    <Page
      title="Problems"
      subtitle="What the data-quality rules found, the latest first, and what to do about each. Deal with a problem by correcting the record, or by accepting it as no problem."
      actions={
        mayDecide ? (
          <a href={api.problemsCsvUrl(look)} download className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-all hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
            <Download className="h-4 w-4" /> Download{look.source ? ` for ${look.source}` : ''}
          </a>
        ) : undefined
      }
    >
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
          <Chips label="Show" options={STATUSES} value={statusChip} onChange={(v) => set({ chip: v, kind: '' })} />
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
                    {p.status === 'open' && p.kind === 'problem' && <Advice text={p.advice} />}
                  </div>
                  <div className="flex flex-shrink-0 flex-col gap-1.5 text-xs text-ink-muted sm:items-end">
                    <Dealt p={p} mayDecide={mayDecide} onAccept={() => setAccepting(p)} onCorrect={() => setCorrecting(p)} />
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
              {narrowed ? 'Nothing found. Try fewer words, or another source, field or rule.' : EMPTY[statusChip]}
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
      {accepting && <AcceptProblem problem={accepting} onClose={() => setAccepting(null)} />}
      {correcting?.record && <CorrectRecord record={correcting.record} field={correcting.field} onClose={() => setCorrecting(null)} />}
    </Page>
  )
}
