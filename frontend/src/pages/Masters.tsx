import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowDown, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Eye, GitCompareArrows, History as HistoryIcon, Layers, Network, Search, ShieldCheck, Users, UsersRound, X } from 'lucide-react'
import { api, type ListedMaster, type MasterFilter, type MasterSort } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Failed, Loading, Page } from '../components/bits'
import { Tooltip } from '../components/ui/tooltip'
import { formatDob, place } from '../lib/format'
import { cn } from '../lib/utils'

const PAGE = 25

// nine digits, alone or with dashes or spaces: an SSN, kept out of the
// page's address (and the browser's history), as the server keeps it out
// of the audit
const ssnLike = (q: string) => /^[\d\s-]+$/.test(q.trim()) && q.replace(/\D/g, '').length === 9

const SORTS: { value: MasterSort; label: string }[] = [
  { value: 'records', label: 'Most records' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'born', label: 'Oldest first' },
]

const select = 'h-9 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300'

function age(dob: string | null): number | null {
  if (!dob) return null
  const [y, m, d] = dob.split('-').map(Number)
  const now = new Date()
  let a = now.getFullYear() - y
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) a -= 1
  return a >= 0 && a < 130 ? a : null
}

const TONES = ['bg-brand-50 text-brand-700', 'bg-emerald-50 text-emerald-700', 'bg-amber-50 text-amber-700', 'bg-sky-50 text-sky-700', 'bg-rose-50 text-rose-700', 'bg-violet-50 text-violet-700']

function Initials({ name, id }: { name: string; id: number }) {
  const letters = name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
  return (
    <span aria-hidden className={cn('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold', TONES[id % TONES.length])}>
      {letters}
    </span>
  )
}

// A tile over the list: a count, and the filter it stands for, on or off.
function Tile({ label, hint, value, icon, tone, on, onClick, sticky }: {
  label: string; hint: string; value: number | undefined; icon: React.ReactNode; tone: string; on: boolean; onClick: () => void; sticky?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'rounded-xl border bg-surface p-3 text-left sm:p-4 shadow-card transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300',
        on ? 'border-brand-400 ring-1 ring-brand-300' : 'border-border hover:border-brand-200',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-secondary">{label}</p>
          <p className="mt-1 text-xl font-semibold sm:mt-1.5 sm:text-2xl tabular-nums text-ink">{value === undefined ? '—' : value.toLocaleString()}</p>
          <p className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">{on && !sticky ? 'Showing these · click again for all' : hint}</p>
        </div>
        <span className={cn('rounded-lg p-2', tone)}>{icon}</span>
      </div>
    </button>
  )
}

// The three things people most often want from a row, as in Verity's
// golden records: the person, the records that make them up, and how they
// came together.
const ACTIONS = [
  { label: 'View golden record', icon: Eye, to: (id: number) => `/masters/${id}` },
  { label: 'Source records', icon: Network, to: (id: number) => `/masters/${id}/tree` },
  { label: 'Merge history', icon: HistoryIcon, to: (id: number) => `/merges?q=${encodeURIComponent(`#${id}`)}` },
] as const

// One grid for the header and every row, so the columns line up
const GRID = 'sm:grid sm:grid-cols-[minmax(0,2.4fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1fr)_6.75rem] sm:items-center sm:gap-4'

function Actions({ m, name }: { m: ListedMaster; name: string }) {
  return (
    <div className="relative z-10 flex items-center justify-end gap-0.5 transition-opacity sm:opacity-60 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
      {ACTIONS.map(({ label, icon: Icon, to }) => (
        <Tooltip key={label} content={label} side="top">
          <Link
            to={to(m.id)}
            aria-label={`${label}: ${name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-brand-700 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <Icon className="h-4 w-4" aria-hidden />
          </Link>
        </Tooltip>
      ))}
    </div>
  )
}

// How many records make the person, and, on hover, which sources sent them
function RecordCount({ m }: { m: ListedMaster }) {
  const from = m.sources.map((s) => (s.records > 1 ? `${s.source} ×${s.records}` : s.source)).join(', ')
  return (
    <Tooltip content={<>From {from}</>} side="top">
      <span className="relative z-10 inline-flex cursor-default items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-ink-secondary">
        {m.records} {m.records === 1 ? 'record' : 'records'}
        {m.sources.length > 1 && <span className="text-ink-muted">· {m.sources.length} sources</span>}
      </span>
    </Tooltip>
  )
}

function SortHead({ label, value, sort, onSort, hint }: { label: string; value: MasterSort; sort: MasterSort; onSort: (s: MasterSort) => void; hint: string }) {
  const on = sort === value
  return (
    <button
      type="button"
      onClick={() => onSort(value)}
      aria-pressed={on}
      title={`Sort: ${hint}`}
      className={cn('inline-flex items-center gap-1 text-left uppercase tracking-wider transition-colors hover:text-ink', on && 'text-brand-700')}
    >
      {label}
      {on ? <ArrowDown className="h-3 w-3" aria-hidden /> : <ChevronsUpDown className="h-3 w-3 opacity-40" aria-hidden />}
    </button>
  )
}

function Header({ sort, onSort }: { sort: MasterSort; onSort: (s: MasterSort) => void }) {
  return (
    <div className={cn('hidden border-b border-border bg-surface-subtle px-5 py-2.5 text-[11px] font-semibold text-ink-muted', GRID)}>
      <SortHead label="Name" value="name" sort={sort} onSort={onSort} hint="name A–Z" />
      <SortHead label="Born" value="born" sort={sort} onSort={onSort} hint="oldest first" />
      <span className="uppercase tracking-wider">Lives in</span>
      <SortHead label="Records" value="records" sort={sort} onSort={onSort} hint="most records first" />
      <span className="text-right uppercase tracking-wider">Actions</span>
    </div>
  )
}

function Row({ m }: { m: ListedMaster }) {
  const name = m.name || 'No name'
  const years = age(m.dob)
  const where = m.city_state ? place(m.city_state) : null
  const born = m.dob ? formatDob(m.dob) : null
  return (
    <li className={cn('group relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-surface-subtle focus-within:bg-surface-subtle sm:px-5', GRID)}>
      {/* the whole row opens the person; the count and actions sit above it */}
      <Link to={`/masters/${m.id}`} aria-label={`${name}, master #${m.id}`} className="absolute inset-0 focus:outline-none" />
      <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">
        <Initials name={name} id={m.id} />
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-medium text-ink group-hover:text-brand-700">{name}</span>
            <span className="flex-shrink-0 font-mono text-[11px] text-ink-muted">#{m.id}</span>
          </div>
          <div className="mt-0.5 truncate text-xs text-ink-secondary sm:hidden">
            {[born ? `Born ${born}${years !== null ? ` · ${years} yrs` : ''}` : 'No birth date', where].filter(Boolean).join(' · ')}
          </div>
        </div>
      </div>
      <div className="hidden text-sm text-ink sm:block">
        {born ?? <span className="text-ink-muted">—</span>}
        {years !== null && <span className="ml-1.5 text-xs text-ink-muted">{years} yrs</span>}
      </div>
      <div className="hidden truncate text-sm text-ink-secondary sm:block">{where ?? <span className="text-ink-muted">—</span>}</div>
      <div className="pl-[3.25rem] sm:pl-0"><RecordCount m={m} /></div>
      <div className="ml-auto sm:ml-0"><Actions m={m} name={name} /></div>
    </li>
  )
}

export default function Masters() {
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') ?? '') as MasterFilter
  const source = params.get('source') ?? ''
  const sort = (params.get('sort') ?? 'records') as MasterSort
  const pageNo = Math.max(1, Number(params.get('page') ?? '1') || 1)
  // a search lives in the address, but an SSN only here
  const [typed, setTyped] = useState(params.get('q') ?? '')
  const [q, setQ] = useState(typed)

  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page')
    setParams(next, { replace: true })
  }

  // the search waits until typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      if (typed === q) return
      setQ(typed)
      set({ q: ssnLike(typed) ? '' : typed.trim() })
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed])

  const tiles = useQuery({ queryKey: ['masters', 'tiles'], queryFn: api.masterTiles })
  const sources = useQuery({ queryKey: ['summary'], queryFn: api.summary })
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['masters', 'find', q, filter, source, sort, pageNo],
    queryFn: () => api.findMasters({ q, filter, source, sort, limit: PAGE, offset: (pageNo - 1) * PAGE }),
    placeholderData: keepPreviousData,
  })

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))
  const toggle = (f: MasterFilter) => set({ filter: filter === f ? '' : f })
  const anything = q.trim() || filter || source
  const clear = () => { setTyped(''); setQ(''); setParams({}, { replace: true }) }
  const said = data?.said ?? ''

  return (
    <Page
      title="Master records"
      subtitle="One golden record per person, built from every record that is theirs."
      actions={
        <a href={api.exportUrl} download className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-subtle">
          <Download className="h-4 w-4" /> Export CSV
        </a>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="All people" hint="Every master record" value={tiles.data?.all} icon={<Users className="h-5 w-5" />} tone="bg-brand-50 text-brand-600"
          on={filter === ''} sticky onClick={() => set({ filter: '' })} />
        <Tile label="From several sources" hint="Records joined from 2+ sources" value={tiles.data?.several} icon={<Layers className="h-5 w-5" />}
          tone="bg-emerald-50 text-emerald-600" on={filter === 'several'} onClick={() => toggle('several')} />
        <Tile label="With open problems" hint="A data-quality problem to deal with" value={tiles.data?.problems} icon={<AlertTriangle className="h-5 w-5" />}
          tone="bg-amber-50 text-amber-600" on={filter === 'problems'} onClick={() => toggle('problems')} />
        <Tile label="Waiting for review" hint="A pair in the Review queue" value={tiles.data?.review} icon={<GitCompareArrows className="h-5 w-5" />}
          tone="bg-sky-50 text-sky-600" on={filter === 'review'} onClick={() => toggle('review')} />
        <Tile label="Possible twins" hint="One birth date, last name and household; no steward has said" value={tiles.data?.twins} icon={<UsersRound className="h-5 w-5" />}
          tone="bg-violet-50 text-violet-600" on={filter === 'twins'} onClick={() => toggle('twins')} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Name, birth date, record or member id, MBI, HICN, SSN"
            aria-label="Search the master records"
            className="pl-9 pr-9"
            autoFocus
          />
          {typed && (
            <button type="button" onClick={() => setTyped('')} aria-label="Clear the search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <select className={cn(select, 'flex-1 sm:flex-none')} value={source} onChange={(e) => set({ source: e.target.value })} aria-label="Source">
            <option value="">All sources</option>
            {(sources.data?.by_source ?? []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
          </select>
          <select className={cn(select, 'flex-1 sm:hidden')} value={sort} onChange={(e) => set({ sort: e.target.value === 'records' ? '' : e.target.value })} aria-label="Sort">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>
      {said && (
        <p className="-mt-2 flex items-center gap-1.5 text-xs text-ink-secondary">
          {said === 'SSN' ? (
            <><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Searching by SSN. It is matched securely and is never shown, kept in the page address or logged.</>
          ) : said.startsWith('birth date ') ? (
            <>Showing people born {formatDob(said.slice('birth date '.length))}.</>
          ) : (
            <>Searching for {said}.</>
          )}
        </p>
      )}

      {error ? (
        <Failed error={error} />
      ) : isLoading || !data ? (
        <Loading />
      ) : (
        <Card className="overflow-hidden">
          {data.masters.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <Search className="h-8 w-8 text-ink-muted" />
              <p className="font-medium text-ink">No one matches</p>
              <p className="max-w-sm text-sm text-ink-secondary">
                {anything ? 'Try another spelling, a birth date or an id, or clear the filters.' : 'Load a file or add a record, and the people will appear here.'}
              </p>
              {anything && <Button variant="outline" size="sm" className="mt-2" onClick={clear}>Clear filters</Button>}
            </div>
          ) : (
            <>
              <Header sort={sort} onSort={(s) => set({ sort: s === 'records' ? '' : s })} />
              <ul className="divide-y divide-border">
                {data.masters.map((m) => <Row key={m.id} m={m} />)}
              </ul>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-ink-secondary sm:px-5">
            <span>
              {data.total.toLocaleString()} {data.total === 1 ? 'person' : 'people'}
              {anything && <button type="button" onClick={clear} className="ml-2 text-brand-700 hover:underline">Clear filters</button>}
              {isFetching && <span className="ml-2 text-ink-muted">updating…</span>}
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={pageNo <= 1} onClick={() => set({ page: String(pageNo - 1) })} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="tabular-nums">Page {pageNo} of {pages}</span>
                <Button variant="outline" size="sm" disabled={pageNo >= pages} onClick={() => set({ page: String(pageNo + 1) })} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}
    </Page>
  )
}
