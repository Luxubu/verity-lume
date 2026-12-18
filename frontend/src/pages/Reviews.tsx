import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, BookA, Check, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleHelp, CircleMinus, CircleX, EqualApproximately, IdCard, Keyboard, Split, UsersRound } from 'lucide-react'
import { api, type Evidence, type Person, type Review, type ReviewOrder, type TwinVerdict } from '../api/client'
import { ConfirmReason, type Side as MergeSide } from '../components/ConfirmReason'
import { Card } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { useToast } from '../components/ui/toast'
import { Failed, Likelihood, Loading, MasterLink, Page, RuleChip, ScoreBar, SourceChip } from '../components/bits'
import { Tooltip } from '../components/ui/tooltip'
import { formatAddress, formatDob, fullName, place, titleCase } from '../lib/format'
import { cn } from '../lib/utils'
import { compareSsn, compareValues, levelOf, tally, withNickname, type Verdict, type Weighed } from '../lib/compare'
import { useSession } from '../auth'

const PAGE = 10

type Row = {
  label: string
  a: string | null
  b: string | null
  show: (v: string | null) => string
  verdict: Verdict | 'unknown'
  // what the mark's tooltip says, where it says more than the verdict's
  why?: string
  // a line under the two values, where how they compare needs saying
  note?: string
}

const plain = (v: string | null) => v ?? '—'

// The rows a pair is compared on: who they are, then the ids that anchor a
// match. An id row is shown only when one side has it.
function rowsOf(r: Review): Row[] {
  const ev = r.evidence
  const row = (label: string, a: string | null, b: string | null, show: Row['show'], field?: Weighed, fuzzy = true): Row =>
    ({ label, a, b, show, verdict: compareValues(a, b, field && levelOf(ev, field), fuzzy) })
  const ssn = compareSsn(r.a, r.b, ev)
  const onFile = (has: boolean) => (has ? 'On file' : null)
  const first = row('First name', r.a.first_name, r.b.first_name, (v) => titleCase(v) || '—', 'first name')
  first.verdict = withNickname(first.verdict as Verdict, r.nickname)
  if (first.verdict === 'nickname' && r.nickname)
    first.why = `${titleCase(r.nickname.nick)} is short for ${titleCase(r.nickname.full)}, by the nickname table`
  // the service compares two addresses by their USPS parts, and says how
  const address = row('Address', r.a.address, r.b.address, (v) => formatAddress(v) || '—', 'address')
  if (r.address_check) {
    address.verdict = r.address_check.verdict
    address.why = r.address_check.why
    if (r.address_check.why !== 'The same address') address.note = r.address_check.why
  }
  const rows: Row[] = [
    first,
    row('Last name', r.a.last_name, r.b.last_name, (v) => titleCase(v) || '—', 'last name'),
    row('Born', r.a.dob, r.b.dob, formatDob, 'birth date'),
    { label: 'SSN', a: onFile(r.a.has_ssn), b: onFile(r.b.has_ssn), show: plain, verdict: ssn },
    address,
    row('City', r.a.city_state, r.b.city_state, place, 'city'),
    row('ZIP', r.a.zip, r.b.zip, plain, 'ZIP', false),
  ]
  const ids: [string, keyof Person['ids'], Weighed?][] = [
    ['MBI', 'mbi', 'MBI'], ['HICN', 'hicn', 'HICN'], ['Carrier', 'carrier'],
    ['Account', 'account'], ['Group', 'group'], ['Member id', 'member_id'],
  ]
  for (const [label, key, field] of ids) {
    const a = r.a.ids?.[key] ?? null
    const b = r.b.ids?.[key] ?? null
    if (a || b) rows.push(row(label, a, b, plain, field, false))
  }
  // how to reach them: shown for the steward to read, never matched on
  const contact: [string, string | null | undefined, string | null | undefined, (v: string) => string][] = [
    ['Phone', r.a.phone, r.b.phone, (v) => (v === r.a.phone ? r.a.phone_shown : r.b.phone_shown) ?? v],
    ['Email', r.a.email, r.b.email, (v) => v],
    ['Language', r.a.language, r.b.language, (v) => (v === r.a.language ? r.a.language_name : r.b.language_name) ?? v],
  ]
  for (const [label, a, b, show] of contact) {
    if (!a && !b) continue
    const c = row(label, a ?? null, b ?? null, (v) => (v ? show(v) : '—'), undefined, false)
    c.why = `${MARKS[c.verdict].why}. Shown to help you decide: the rules never match on it`
    rows.push(c)
  }
  return rows
}

const MARKS: Record<Verdict | 'unknown', { icon: typeof CircleCheck; word: string; tone: string; cell: string; why: string }> = {
  same: { icon: CircleCheck, word: 'Same', tone: 'text-emerald-600', cell: '', why: 'The two are the same' },
  close: { icon: EqualApproximately, word: 'Close', tone: 'text-amber-600', cell: 'bg-amber-50 text-amber-900',
    why: 'Nearly the same: a letter or a digit apart, a common spelling or a slip, such as Jon and John' },
  nickname: { icon: BookA, word: 'Nickname', tone: 'text-sky-700', cell: 'bg-sky-50 text-sky-900',
    why: 'One is a nickname of the other, by the nickname table, such as Bob and Robert' },
  different: { icon: CircleX, word: 'Differs', tone: 'text-rose-600', cell: 'bg-rose-50 text-rose-800', why: 'The two differ' },
  'one-missing': { icon: CircleMinus, word: 'One side', tone: 'text-ink-muted', cell: '',
    why: 'Only one record has this, so it says nothing either way' },
  none: { icon: CircleDashed, word: 'Neither', tone: 'text-ink-muted/60', cell: '', why: 'Neither record has this' },
  unknown: { icon: CircleHelp, word: 'Both on file', tone: 'text-ink-muted', cell: '',
    why: 'Both have one; SSNs are kept only as a fingerprint, and this pair was weighed before the comparison was kept' },
}

function Mark({ verdict, why }: { verdict: Verdict | 'unknown'; why?: string }) {
  const m = MARKS[verdict]
  const Icon = m.icon
  return (
    <Tooltip content={why ?? m.why}>
      <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium', m.tone)}>
        <Icon className="w-4 h-4 shrink-0" aria-hidden />
        <span className="sr-only sm:not-sr-only">{m.word}</span>
      </span>
    </Tooltip>
  )
}

// The pair at a glance: how many fields are the same, close or different.
function TallyBar({ rows }: { rows: Row[] }) {
  const t = tally(rows.map((r) => r.verdict))
  const parts: [number, Verdict, string][] = [
    [t.same, 'same', 'same'], [t.close, 'close', 'close'], [t.nickname, 'nickname', t.nickname === 1 ? 'nickname' : 'nicknames'], [t.different, 'different', t.different === 1 ? 'differs' : 'differ'],
    [t.missing, 'one-missing', 'on one side only'],
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-label="How the two compare">
      {parts.filter(([n]) => n > 0).map(([n, v, word]) => {
        const Icon = MARKS[v].icon
        return (
          <span key={v} className={cn('inline-flex items-center gap-1 font-medium', MARKS[v].tone)}>
            <Icon className="w-3.5 h-3.5" aria-hidden /> {n} {word}
          </span>
        )
      })}
    </div>
  )
}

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
    <div className="col-span-4 flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2 sm:px-5">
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
  const rows = rowsOf(r)
  return (
    <Card className={cn('overflow-hidden transition-shadow', active && 'ring-2 ring-brand-400 shadow-card-hover')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <Likelihood value={r.likelihood} />
          <RuleChip code={r.rule} />
          <ScoreBar score={r.score} />
          {r.after_change && (
            <span
              className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700"
              title="A steward changed one of these records, and it now matches the other. A change never merges records on its own."
            >
              {r.after_change === 'correction' ? 'Matched after a correction' : 'Matched after a problem was accepted'}
            </span>
          )}
          {r.rule.endsWith('_NAME') && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
              title="An SSN or MBI and a birth date alone merge only with the same first name. Twins, or a child on a parent's SSN, can share them."
            >
              <IdCard className="h-3.5 w-3.5" /> Same {r.rule.startsWith('SOW_04') ? 'MBI' : 'SSN'}, different first name
            </span>
          )}
          {r.twins && <TwinBadge why={r.twins} verdict={r.twin_verdict} />}
        </div>
        <span className="text-xs text-ink-muted">
          {fullName(r.a.first_name, r.a.last_name)} · review #{r.id}
        </span>
      </div>
      <div className="border-b border-border px-4 py-2 sm:px-5">
        <TallyBar rows={rows} />
      </div>
      <div className="overflow-x-auto">
      <div className="grid min-w-[440px] sm:min-w-[600px] grid-cols-[auto_auto_1fr_1fr] text-sm">
        <div className="col-span-4 grid grid-cols-subgrid border-b border-border bg-surface-subtle px-4 py-2 sm:px-5">
          <span />
          <span />
          <Side p={r.a} master={r.master_a} />
          <div className="pl-4"><Side p={r.b} master={r.master_b} /></div>
        </div>
        {rows.map((row) => {
          const m = MARKS[row.verdict]
          const marked = row.verdict === 'close' || row.verdict === 'nickname' || row.verdict === 'different'
          return (
            <div key={row.label} className="col-span-4 grid grid-cols-subgrid items-center border-b border-border/60 px-4 py-1.5 last:border-0 sm:px-5">
              <span className="pr-2 sm:pr-4 text-xs text-ink-muted whitespace-nowrap">{row.label}</span>
              <span className="pr-2 sm:pr-4"><Mark verdict={row.verdict} why={row.why} /></span>
              <span className="break-words"><span className={cn(marked && 'rounded px-1 font-medium', m.cell)}>{row.show(row.a)}</span></span>
              <span className="break-words pl-4"><span className={cn(marked && 'rounded px-1 font-medium', m.cell)}>{row.show(row.b)}</span></span>
              {row.note && <span className="col-start-3 col-span-2 pt-0.5 text-xs text-ink-muted">{row.note}</span>}
            </div>
          )
        })}
        <EvidenceRow evidence={r.evidence} />
        <div className="col-span-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-subtle px-4 py-3 sm:px-5">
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

// What each mark means, once, above the queue.
// two records that look like twins: why, and a steward's word if there is one
function TwinBadge({ why, verdict }: { why: string; verdict: TwinVerdict | null }) {
  const word = verdict === 'twins' ? 'Twins' : verdict === 'not twins' ? 'Not twins' : 'Possible twins'
  return (
    <Tooltip content={<span className="block max-w-xs">{why}{verdict ? `. A steward said: ${verdict}.` : '. Check before merging: twins share a birth date, a last name and a home.'}</span>}>
      <span
        tabIndex={0}
        className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
          verdict === 'not twins' ? 'bg-surface-subtle text-ink-secondary' : 'bg-violet-50 text-violet-700')}
      >
        <UsersRound className="h-3.5 w-3.5" /> {word}
      </span>
    </Tooltip>
  )
}

function Legend() {
  const shown: Verdict[] = ['same', 'close', 'nickname', 'different', 'one-missing']
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
      {shown.map((v) => {
        const Icon = MARKS[v].icon
        return (
          <span key={v} className="inline-flex items-center gap-1">
            <Icon className={cn('w-3.5 h-3.5', MARKS[v].tone)} aria-hidden />
            <span className="font-medium">{MARKS[v].word}</span>
            <span className="text-ink-muted">
              {v === 'same' ? 'identical' : v === 'close' ? 'a letter or digit apart, e.g. Jon / John' : v === 'nickname' ? 'by the nickname table, e.g. Bob / Robert' : v === 'different' ? 'not alike' : 'only one record has it'}
            </span>
          </span>
        )
      })}
    </div>
  )
}

// a side of the pair, as the confirmation shows it
const sideOf = (p: Person, master: number): MergeSide => ({
  master,
  name: fullName(p.first_name, p.last_name),
  lines: [`Born ${formatDob(p.dob)}`, [formatAddress(p.address), place(p.city_state)].filter((v) => v && v !== '—').join(', ') || 'No address', p.id],
})

export default function Reviews() {
  const [pageNo, setPageNo] = useState(1)
  const [order, setOrder] = useState<ReviewOrder>('likeliest')
  const [twinsOnly, setTwinsOnly] = useState(false)
  const [active, setActive] = useState(0)
  // the review a merge is being confirmed for
  const [asking, setAsking] = useState<Review | null>(null)
  const { mayDecide } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const { data, error, isLoading } = useQuery({
    queryKey: ['reviews', order, pageNo, twinsOnly],
    queryFn: () => api.reviews(PAGE, (pageNo - 1) * PAGE, order, twinsOnly),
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
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={twinsOnly}
            onClick={() => { setTwinsOnly((t) => !t); setPageNo(1); setActive(0) }}
            title="Only pairs with one birth date, last name and household, and two first names"
            className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ring-1 ring-inset',
              twinsOnly ? 'bg-violet-50 font-medium text-violet-700 ring-violet-200' : 'text-ink-secondary ring-border hover:bg-surface-subtle')}
          >
            <UsersRound className="w-3.5 h-3.5" /> Possible twins
          </button>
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
            <Legend />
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
