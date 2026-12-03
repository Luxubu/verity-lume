import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronLeft, ChevronRight, Keyboard, Split } from 'lucide-react'
import { api, type Evidence, type Person, type Review, type ReviewOrder } from '../api/client'
import { ConfirmReason, type Side as MergeSide } from '../components/ConfirmReason'
import { Card } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { useToast } from '../components/ui/toast'
import { Failed, Likelihood, Loading, MasterLink, Page, RuleChip, ScoreBar, SourceChip } from '../components/bits'
import { Tooltip } from '../components/ui/tooltip'
import { formatDob, fullName, place, titleCase } from '../lib/format'
import { cn } from '../lib/utils'
import { useSession } from '../auth'

const PAGE = 10

const ROWS: { key: keyof Person; label: string; show: (v: string | null) => string }[] = [
  { key: 'first_name', label: 'First name', show: (v) => titleCase(v) || '—' },
  { key: 'last_name', label: 'Last name', show: (v) => titleCase(v) || '—' },
  { key: 'dob', label: 'Born', show: formatDob },
  { key: 'address', label: 'Address', show: (v) => titleCase(v) || '—' },
  { key: 'city_state', label: 'City', show: place },
  { key: 'zip', label: 'ZIP', show: (v) => v ?? '—' },
]

function Side({ p, master }: { p: Person; master: number }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <SourceChip source={p.source} />
        <span className="truncate font-mono text-[11px] text-ink-muted">{p.id.split('-').slice(1).join('-')}</span>
      </div>
      <span className="text-xs text-ink-muted whitespace-nowrap">
        master <MasterLink id={master} />
      </span>
    </div>
  )
}

// What weighed for and against the pair being one person, the strongest first.
function EvidenceRow({ evidence }: { evidence: Evidence[] }) {
  const shown = evidence.filter((e) => Math.abs(e.weight) >= 0.5)
  if (shown.length === 0) return null
  return (
    <div className="col-span-3 flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2 sm:px-5">
      <Tooltip content="Each field's part in the likelihood, in bits: each bit for doubles the odds the two are one person, each bit against halves them">
        <span className="mr-1 text-xs text-ink-muted">Why</span>
      </Tooltip>
      {shown.map((e) => (
        <span
          key={e.field}
          className={cn(
            'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] tabular-nums',
            e.weight > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700',
          )}
        >
          <span className="font-medium">{e.weight > 0 ? '+' : '−'}{Math.abs(e.weight).toFixed(1)}</span>
          {e.field} {e.level}
        </span>
      ))}
    </div>
  )
}

function ReviewCard({ r, active, onDecide, busy }: { r: Review; active: boolean; onDecide: (d: 'merge' | 'separate') => void; busy: boolean }) {
  const { mayDecide } = useSession()
  return (
    <Card className={cn('overflow-hidden transition-shadow', active && 'ring-2 ring-brand-400 shadow-card-hover')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <Likelihood value={r.likelihood} />
          <RuleChip code={r.rule} />
          <ScoreBar score={r.score} />
        </div>
        <span className="text-xs text-ink-muted">
          {fullName(r.a.first_name, r.a.last_name)} · review #{r.id}
        </span>
      </div>
      <div className="overflow-x-auto">
      <div className="grid min-w-[520px] grid-cols-[auto_1fr_1fr] text-sm">
        <div className="col-span-3 grid grid-cols-subgrid border-b border-border bg-surface-subtle px-4 py-2 sm:px-5">
          <span />
          <Side p={r.a} master={r.master_a} />
          <div className="pl-4"><Side p={r.b} master={r.master_b} /></div>
        </div>
        {ROWS.map((row) => {
          const a = r.a[row.key] as string | null
          const b = r.b[row.key] as string | null
          const differ = a !== b
          return (
            <div key={row.key} className="col-span-3 grid grid-cols-subgrid items-baseline border-b border-border/60 px-4 py-1.5 last:border-0 sm:px-5">
              <span className="pr-4 text-xs text-ink-muted whitespace-nowrap">{row.label}</span>
              <span className={cn('break-words', differ && 'rounded bg-amber-50 px-1 font-medium text-amber-800')}>{row.show(a)}</span>
              <span className={cn('break-words pl-4', differ && 'font-medium text-amber-800')}>
                <span className={cn(differ && 'rounded bg-amber-50 px-1')}>{row.show(b)}</span>
              </span>
            </div>
          )
        })}
        <EvidenceRow evidence={r.evidence} />
        <div className="col-span-3 flex flex-wrap items-center gap-2 border-t border-border bg-surface-subtle px-4 py-3 sm:px-5">
          {!r.a.has_ssn || !r.b.has_ssn ? (
            <span className="mr-auto text-xs text-ink-muted">{!r.a.has_ssn && !r.b.has_ssn ? 'Neither has' : 'One has no'} SSN on file</span>
          ) : (
            <span className="mr-auto text-xs text-ink-muted">
              {r.evidence.some((e) => e.field === 'SSN' && e.level === 'same') ? 'Both have the same SSN' : 'Both have SSNs, and they differ'}
            </span>
          )}
          {!mayDecide ? (
            <span className="text-xs text-ink-muted">A viewer reads; a steward decides.</span>
          ) : (<>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onDecide('separate')}>
            <Split className="w-3.5 h-3.5" /> Two people
          </Button>
          <Button size="sm" disabled={busy} onClick={() => onDecide('merge')} className="bg-emerald-600 hover:bg-emerald-700">
            <Check className="w-3.5 h-3.5" /> The same person
          </Button>
          </>)}
        </div>
      </div>
      </div>
    </Card>
  )
}

// a side of the pair, as the confirmation shows it
const sideOf = (p: Person, master: number): MergeSide => ({
  master,
  name: fullName(p.first_name, p.last_name),
  lines: [`Born ${formatDob(p.dob)}`, [titleCase(p.address), place(p.city_state)].filter((v) => v && v !== '—').join(', ') || 'No address', p.id],
})

export default function Reviews() {
  const [pageNo, setPageNo] = useState(1)
  const [order, setOrder] = useState<ReviewOrder>('likeliest')
  const [active, setActive] = useState(0)
  // the review a merge is being confirmed for
  const [asking, setAsking] = useState<Review | null>(null)
  const { mayDecide } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const { data, error, isLoading } = useQuery({
    queryKey: ['reviews', order, pageNo],
    queryFn: () => api.reviews(PAGE, (pageNo - 1) * PAGE, order),
    placeholderData: keepPreviousData,
  })
  const decide = useMutation({
    mutationFn: (id: number) => api.keepApart(id),
    onSuccess: (res) => {
      toast({ title: 'Kept apart', description: res.result })
      client.invalidateQueries()
    },
    onError: (e) => toast({ title: 'Not decided', description: e instanceof Error ? e.message : String(e), variant: 'destructive' }),
  })
  const merge = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => api.merge(id, reason),
    onSuccess: (res) => {
      setAsking(null)
      toast({ title: 'Merged', description: res.result })
      client.invalidateQueries()
    },
  })
  const ask = (r: Review) => {
    merge.reset()
    setAsking(r)
  }
  const reviews = data?.reviews ?? []
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))

  // j and k move between reviews; m asks to merge, s keeps apart
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || asking || decide.isPending || !mayDecide) return
      const r = reviews[active]
      if (e.key === 'j') setActive((i) => Math.min(i + 1, reviews.length - 1))
      else if (e.key === 'k') setActive((i) => Math.max(i - 1, 0))
      else if (r && e.key === 'm') {
        // or the m is typed as the reason
        e.preventDefault()
        ask(r)
      }
      else if (r && e.key === 's') decide.mutate(r.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reviews, active, asking, decide, mayDecide])
  useEffect(() => setActive((i) => Math.min(i, Math.max(reviews.length - 1, 0))), [reviews.length])

  return (
    <Page
      title="Review queue"
      subtitle={order === 'likeliest'
        ? 'Pairs a rule found alike, under a rule that may not merge on its own. The likeliest to be one person first.'
        : 'Pairs a rule found alike, under a rule that may not merge on its own. The least likely to be one person first.'}
      actions={
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-md ring-1 ring-inset ring-border" role="group" aria-label="Order">
            {([['likeliest', 'Likeliest first', ArrowDownWideNarrow], ['unlikeliest', 'Least likely first', ArrowUpNarrowWide]] as const).map(([o, label, Icon]) => (
              <button
                key={o}
                type="button"
                aria-pressed={order === o}
                onClick={() => { setOrder(o); setPageNo(1); setActive(0) }}
                className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 text-xs first:rounded-l-md last:rounded-r-md',
                  order === o ? 'bg-brand-50 font-medium text-brand-700' : 'text-ink-secondary hover:bg-surface-subtle')}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Keyboard className="w-3.5 h-3.5" /> j / k to move, m to merge, s to keep apart
          </span>
        </div>
      }
    >
      {error ? (
        <Failed error={error} />
      ) : isLoading ? (
        <Loading />
      ) : reviews.length === 0 ? (
        <Card className="py-16 text-center text-sm text-ink-muted">Nothing waits for a steward.</Card>
      ) : (
        <>
          <div className="space-y-4">
            {reviews.map((r, i) => (
              <div key={r.id} onMouseEnter={() => setActive(i)}>
                <ReviewCard r={r} active={i === active} busy={decide.isPending} onDecide={(d) => (d === 'merge' ? ask(r) : decide.mutate(r.id))} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-sm text-ink-secondary">
            <span>{(data?.total ?? 0).toLocaleString()} waiting</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)} aria-label="Previous page"><ChevronLeft className="w-4 h-4" /></Button>
              <span className="tabular-nums">{pageNo} / {pages}</span>
              <Button variant="outline" size="sm" disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)} aria-label="Next page"><ChevronRight className="w-4 h-4" /></Button>
            </div>
          </div>
        </>
      )}
      {asking && (
        <ConfirmReason
          title="Confirm merge"
          subtitle={`Review #${asking.id}`}
          what={asking.master_a === asking.master_b
            ? `Both records are in master #${asking.master_a} already.`
            : `Every record of master #${Math.max(asking.master_a, asking.master_b)} will move into master #${Math.min(asking.master_a, asking.master_b)}. It can be undone from the master's history or its merge tree.`}
          sides={asking.master_a < asking.master_b
            ? { goes: sideOf(asking.b, asking.master_b), stays: sideOf(asking.a, asking.master_a) }
            : { goes: sideOf(asking.a, asking.master_a), stays: sideOf(asking.b, asking.master_b) }}
          example="Describe why these are the same person…"
          confirm="Confirm merge"
          merge
          pending={merge.isPending}
          error={merge.error}
          onConfirm={(reason) => merge.mutate({ id: asking.id, reason })}
          onClose={() => setAsking(null)}
        />
      )}
    </Page>
  )
}
