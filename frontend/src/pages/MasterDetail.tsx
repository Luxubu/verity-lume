import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarDays, CheckCircle2, GitMerge, Languages, Mail, MapPin, Network, Phone, Scissors, Pencil, ShieldCheck, ShieldOff, Undo2, UserPlus } from 'lucide-react'
import { MergedNote, useFollowMerged } from '@/components/MergedNote'
import { api, type ContactKind, type Master, type MasterDetail as Detail, type MergeEvent, type Person, type SetAside } from '../api/client'
import { ConfirmReason } from '../components/ConfirmReason'
import { Button } from '../components/ui/button'
import { useToast } from '../components/ui/toast'
import { useSession } from '../auth'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page, RuleChip, SourceChip, When } from '../components/bits'
import { formatAddress, formatDob, fullName, percent, place, titleCase } from '../lib/format'
import { cn } from '../lib/utils'
import { Findings } from '../components/quality'
import { CorrectRecord, Corrections } from '../components/CorrectRecord'
import { Tooltip } from '../components/ui/tooltip'
import { ContactCard } from '../components/Contacts'
import { AddressButton, AddressPanel } from '../components/AddressPanel'
import { TwinsNote } from '../components/Twins'

// A record's health-plan ids, where it has any, on one small line; an id a
// rule found wrong is set aside, shown struck through: matched on by no rule.
function IdLine({ ids, aside }: { ids: Person['ids']; aside: SetAside }) {
  const mbi = ids.mbi ?? aside.mbi ?? null
  const hicn = ids.hicn ?? aside.hicn ?? null
  const plan = (['carrier', 'account', 'group', 'member_id'] as const).map((k) => ({ k, v: ids[k] ?? aside[k] ?? null })).filter((x) => x.v)
  const off = (k: keyof SetAside) => k in aside
  const part = (k: keyof SetAside, text: string) =>
    off(k) ? (
      <Tooltip key={k} content="Set aside: a data-quality rule found it wrong, so no rule matches on it">
        <span className="text-warning-700 line-through decoration-warning-600">{text}</span>
      </Tooltip>
    ) : (
      <span key={k}>{text}</span>
    )
  const parts: React.ReactNode[] = []
  if (mbi) parts.push(part('mbi', `MBI ${mbi}`))
  if (hicn) parts.push(part('hicn', `HICN ${hicn}`))
  if (plan.length)
    parts.push(
      <span key="plan">
        {plan.map((x, i) => (
          <span key={x.k}>
            {i > 0 && ' / '}
            {part(x.k, x.v as string)}
          </span>
        ))}
      </span>,
    )
  if (!parts.length) return null
  return (
    <div className="mt-0.5 break-all font-mono text-[11px] font-normal text-ink-muted">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {p}
        </span>
      ))}
    </div>
  )
}

// A record's phone, email and language, where it has any, on one small line.
function ContactLine({ p }: { p: Person }) {
  const parts = [p.phone_shown, p.email, p.language_name].filter(Boolean)
  if (!parts.length) return null
  return <div className="mt-0.5 break-all text-[11px] font-normal text-ink-muted">{parts.join(' · ')}</div>
}

// What the data-quality rules found in the master's records, each record's
// own: a problem flagged, an id set aside, a value read right as it was kept.
function Quality({ master, records, corrections }: { master: number; records: Detail['records']; corrections: Detail['corrections'] }) {
  const { mayDecide } = useSession()
  const [correcting, setCorrecting] = useState<{ record: string; field?: string } | null>(null)
  const found = records.filter((r) => r.problems.length > 0)
  const problems = found.reduce((n, r) => n + r.problems.filter((p) => p.kind === 'problem' && p.status === 'open').length, 0)
  return (
    <Card id="quality" className="scroll-mt-20 overflow-hidden lg:col-span-2">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          Data quality
          {problems > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700">
              <AlertTriangle className="h-3 w-3" /> {problems} problem{problems === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-xs font-medium text-success-700">
              <CheckCircle2 className="h-3 w-3" /> No problems
            </span>
          )}
        </CardTitle>
        {found.length > 0 && (
          <Link to={`/quality/problems?q=%23${master}`} className="text-xs font-medium text-brand-600 hover:underline">
            See them with the other problems
          </Link>
        )}
      </CardHeader>
      {found.length === 0 ? (
        <CardContent className="text-sm text-ink-muted">The data-quality rules found nothing wrong in its records.</CardContent>
      ) : (
        <ul className="divide-y divide-border">
          {found.map(({ record: r, problems: ps, set_aside }) => (
            <li key={r.id} className="space-y-2 px-4 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <SourceChip source={r.source} />
                <span className="font-medium text-ink">{fullName(r.first_name, r.last_name)}</span>
                <span className="font-mono text-[11px] text-ink-muted">{r.id.split('-').slice(1).join('-')}</span>
                {mayDecide && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto"
                    onClick={() => setCorrecting({ record: r.id, field: ps.find((p) => p.kind === 'problem' && p.status === 'open')?.field })}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Correct
                  </Button>
                )}
              </div>
              <Findings problems={ps} setAside={set_aside} />
            </li>
          ))}
        </ul>
      )}
      {corrections.length > 0 && (
        <CardContent className="border-t border-border">
          <Corrections corrections={corrections} mayDecide={mayDecide} />
        </CardContent>
      )}
      {correcting && <CorrectRecord record={correcting.record} field={correcting.field} onClose={() => setCorrecting(null)} />}
    </Card>
  )
}

// Asks, then undoes a joining, and says what became of it: `ask` opens the
// confirmation, which `dialog` is.
type Leaving = { people: Person[]; from: Master; records: number }

function useUndo(master: number) {
  const [asking, setAsking] = useState<{ event: number; what: string; leaving?: Leaving } | null>(null)
  const client = useQueryClient()
  const { toast } = useToast()
  const undo = useMutation({
    mutationFn: ({ event, reason }: { event: number; reason: string }) => api.undo(event, reason),
    onSuccess: (done) => {
      setAsking(null)
      toast({ title: 'Undone', description: done.how })
      client.invalidateQueries({ queryKey: ['master', master] })
      client.invalidateQueries({ queryKey: ['master-history', master] })
      client.invalidateQueries({ queryKey: ['master-tree'] })
      client.invalidateQueries({ queryKey: ['summary'] })
    },
  })
  return {
    ask: (event: number, what: string, leaving?: Leaving) => {
      undo.reset()
      setAsking({ event, what, leaving })
    },
    dialog: asking && (
      <ConfirmReason
        title="Undo merge"
        subtitle={`Merge #${asking.event}`}
        what={asking.what}
        leaving={asking.leaving}
        example="e.g. The records belong to different people."
        confirm="Confirm undo"
        merge={false}
        pending={undo.isPending}
        error={undo.error}
        onConfirm={(reason) => undo.mutate({ event: asking.event, reason })}
        onClose={() => setAsking(null)}
      />
    ),
  }
}

function MasterLinkTo({ id }: { id: number | null }) {
  return <Link to={`/masters/${id}`} className="font-medium text-brand-600 hover:underline">#{id}</Link>
}

// One event, in words.
function Said({ e, here }: { e: MergeEvent; here: number }) {
  const who = <span className="font-medium text-ink">{e.by}</span>
  const rule = e.rule ? (
    <>
      {' '}by <span className="break-all font-mono text-xs">{e.rule}</span>
      {e.score !== null && <> ({percent(e.score)})</>}
    </>
  ) : null
  if (e.kind === 'auto') {
    return <span><span className="break-all font-mono text-xs">{e.records[0]}</span> joined{rule}, sent by {who}</span>
  }
  if (e.kind === 'steward') {
    const other = e.kept === here ? e.gone : e.kept
    return (
      <span>
        {e.kept === here ? 'Took in' : 'Went into'} master <MasterLinkTo id={other} /> ({e.records.length} record{e.records.length === 1 ? '' : 's'}){rule}, decided by {who}
      </span>
    )
  }
  return (
    <span>
      Undone by {who}: <span className="break-all font-mono text-xs">{e.records.join(", ")}</span>{' '}
      {e.gone === here ? 'came back here' : <>went to master <MasterLinkTo id={e.gone} /></>}
    </span>
  )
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

function History({ master, detail }: { master: number; detail: Detail }) {
  const { mayDecide } = useSession()
  const undo = useUndo(master)
  const { data, error, isLoading } = useQuery({ queryKey: ['master-history', master], queryFn: () => api.masterHistory(master) })
  return (
    <Card className="overflow-hidden lg:col-span-3">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Merge history</CardTitle>
        <span className="text-xs text-ink-muted">Each time records came together here, and each time that was undone, the latest first.</span>
      </CardHeader>
      {error ? (
        <CardContent><Failed error={error} /></CardContent>
      ) : isLoading ? (
        <Loading />
      ) : !data?.length ? (
        <CardContent className="text-sm text-ink-muted">Nothing has joined it: it is one record, the first of its master.</CardContent>
      ) : (
        <ul className="divide-y divide-border">
          {data.map((e) => (
            <li key={e.id} className={cn('flex flex-wrap items-center gap-3 px-6 py-3 text-sm text-ink-secondary', e.reversed_by !== null && 'opacity-60')}>
              <span className={cn('flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full', KIND_TONE[e.kind])}>{KIND_ICON[e.kind]}</span>
              <span className="min-w-0 flex-1">
                <Said e={e} here={master} />
                {e.reason && <span className="block break-words italic text-ink">“{e.reason}”</span>}
                <span className="block text-xs text-ink-muted">
                  #{e.id} · {new Date(e.at_ms).toLocaleString()}
                  {e.reversed_by !== null && <> · undone by #{e.reversed_by}</>}
                </span>
              </span>
              {mayDecide && e.kind === 'steward' && e.kept === master && e.reversed_by === null && (
                <Button variant="outline" size="sm" onClick={() => undo.ask(e.id, `This takes ${e.records.length} record${e.records.length === 1 ? '' : 's'} out of master #${master}, back to master #${e.gone}, and opens its review again.`, { people: detail.records.filter((r) => e.records.includes(r.record.id)).map((r) => r.record), from: detail.master, records: detail.records.length })}>
                  <Undo2 className="h-3.5 w-3.5" /> Undo the merge
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {undo.dialog}
    </Card>
  )
}

// The person as they are now, at the top of their page: who they are, where
// to reach them, and whether anything needs doing. Each value is the
// primary one, as the Contact card below chooses it.
function age(dob: string | null): number | null {
  if (!dob) return null
  const d = new Date(`${dob}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  let y = now.getFullYear() - d.getFullYear()
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) y--
  return y
}

const HERO_FIELDS: { kind: ContactKind; label: string; icon: typeof MapPin }[] = [
  { kind: 'address', label: 'Address', icon: MapPin },
  { kind: 'phone', label: 'Phone', icon: Phone },
  { kind: 'email', label: 'Email', icon: Mail },
  { kind: 'language', label: 'Language', icon: Languages },
]

function Hero({ data }: { data: Detail }) {
  const { master, records } = data
  const contacts = useQuery({ queryKey: ['contacts', master.id], queryFn: () => api.contacts(master.id) })
  const name = master.name || 'No name'
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'
  const sources = [...new Set(records.map((r) => r.record.source))].sort()
  const problems = records.reduce((n, r) => n + r.problems.filter((p) => p.kind === 'problem' && p.status === 'open').length, 0)
  const years = age(master.dob)
  const primary = (k: ContactKind) => contacts.data?.items.find((i) => i.kind === k && i.primary)
  const fallback = (k: ContactKind) =>
    k === 'address' && master.address ? `${formatAddress(master.address)}, ${place(master.city_state)} ${master.zip ?? ''}`.trim() : null
  return (
    <Card className="overflow-hidden lg:col-span-3">
      <div className="h-1.5 bg-gradient-to-r from-brand-500 to-violet-500" />
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-600 text-xl font-semibold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h2 className="text-xl font-semibold leading-tight text-ink">{name}</h2>
              <span className="font-mono text-xs text-ink-muted">#{master.id}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <Tooltip content={sources.join(', ')}>
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-medium text-ink-secondary">
                  {master.records} record{master.records === 1 ? '' : 's'} from {sources.length} source{sources.length === 1 ? '' : 's'}
                </span>
              </Tooltip>
              {problems > 0 ? (
                <a href="#quality" className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2.5 py-0.5 font-medium text-warning-700 hover:underline">
                  <AlertTriangle className="h-3 w-3" /> {problems} open problem{problems === 1 ? '' : 's'}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2.5 py-0.5 font-medium text-success-700">
                  <CheckCircle2 className="h-3 w-3" /> No problems
                </span>
              )}
            </div>
          </div>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-xl bg-surface-subtle px-4 py-3">
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <CalendarDays className="h-3.5 w-3.5" /> Born
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {master.dob ? formatDob(master.dob) : '—'}
              {years !== null && <span className="ml-1.5 font-normal text-ink-secondary">{years} yrs</span>}
            </dd>
          </div>
          {HERO_FIELDS.map(({ kind, label, icon: Icon }) => {
            const item = primary(kind)
            const shown = item?.shown ?? (contacts.isLoading ? null : fallback(kind))
            return (
              <div key={kind} className={cn('rounded-xl bg-surface-subtle px-4 py-3', kind === 'address' && 'sm:col-span-2 xl:col-span-1')}>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <Icon className="h-3.5 w-3.5" /> {label}
                </dt>
                <dd className={cn('mt-1 break-words text-sm', shown ? 'font-semibold text-ink' : 'text-ink-muted')}>
                  {contacts.isLoading ? '…' : shown ?? 'None on file'}
                </dd>
                {item && item.sources.length > 0 && (
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted">from {item.sources.join(', ')}</p>
                )}
              </div>
            )
          })}
        </dl>
      </div>
    </Card>
  )
}

// A heading between the person as they are and where they came from
function Divider({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 pt-2 lg:col-span-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{children}</h2>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

const masterPath = (n: number) => `/masters/${n}`

export default function MasterDetail() {
  const id = Number(useParams().id)
  const { data, error, isLoading } = useQuery({ queryKey: ['master', id], queryFn: () => api.master(id), enabled: Number.isFinite(id) })
  const { mayDecide } = useSession()
  const undo = useUndo(id)
  // the record whose address's cleansing is open
  const [addressPanel, setAddressOf] = useState<Person | null>(null)
  useFollowMerged(data?.merged_from, masterPath)
  if (isLoading || data?.merged_from) return <Loading />
  if (error || !data) return <Page title={`Master #${id}`}><Failed error={error ?? 'No such master'} /></Page>

  const { master, records, chosen } = data
  const people = records.map((r) => r.record)
  const nameOf = (p: Person) => fullName(p.first_name, p.last_name)
  const addressOf = (a: string | null, cs: string | null, z: string | null) => (a ? `${a}|${cs ?? ''}|${z ?? ''}` : null)
  // each kind of field of the master's record, how many of its records say
  // the same, and how it was chosen
  const groups = [
    { key: 'name' as const, label: 'Name', value: master.name || '—', agree: people.filter((p) => nameOf(p) === master.name).length },
    { key: 'dob' as const, label: 'Born', value: formatDob(master.dob), agree: people.filter((p) => p.dob !== null && p.dob === master.dob).length },
    {
      key: 'address' as const,
      label: 'Address',
      value: master.address ? `${formatAddress(master.address)}, ${place(master.city_state)} ${master.zip ?? ''}` : '—',
      agree: people.filter((p) => p.address !== null && addressOf(p.address, p.city_state, p.zip) === addressOf(master.address, master.city_state, master.zip)).length,
    },
  ]

  return (
    <Page title="Golden record" subtitle="The person as they are now, then where it all came from."
      actions={
        <Link to={`/masters/${master.id}/tree`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-subtle">
          <Network className="h-4 w-4" /> Merge tree
        </Link>
      }
    >
      <MergedNote />
      <TwinsNote master={master.id} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Hero data={data} />
        <ContactCard master={master.id} />
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>How the golden record was chosen</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <dl className="divide-y divide-border rounded-lg border border-border">
              {groups.map((g) => (
                <div key={g.key} className="px-3 py-2.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-ink-muted">{g.label}</dt>
                    <dd className="flex items-center gap-2 text-right font-medium text-ink">
                      {g.value}
                      <span className={cn('rounded-full px-1.5 text-[10px] font-semibold tabular-nums', g.agree === people.length ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                        {g.agree}/{people.length}
                      </span>
                    </dd>
                  </div>
                  <p className="mt-0.5 text-right text-xs text-ink-muted">{chosen[g.key]}</p>
                </div>
              ))}
            </dl>
            <p className="text-xs text-ink-muted">
              Each kind of field is chosen as <Link to="/survivorship" className="text-brand-600 hover:underline">survivorship</Link> says, and shows how many of its records say the same.
            </p>
          </CardContent>
        </Card>

        <Quality master={master.id} records={records} corrections={data.corrections ?? []} />
        <Divider>History</Divider>
        <Card className="overflow-hidden lg:col-span-3">
          <CardHeader><CardTitle>Source records ({records.length})</CardTitle></CardHeader>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Source</TableHeader>
                <TableHeader>Name</TableHeader>
                <TableHeader>Born</TableHeader>
                <TableHeader>Received</TableHeader>
                <TableHeader className="hidden md:table-cell">Address</TableHeader>
                <TableHeader>SSN</TableHeader>
                <TableHeader>Joined by</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {records.map(({ record: r, joined_by, join_event, set_aside, received_ms, updated_ms }) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <SourceChip source={r.source} />
                      <span className="font-mono text-[10px] text-ink-muted">{r.id.split('-').slice(1).join('-')}</span>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium text-ink">
                    {fullName(r.first_name, r.last_name)}
                    <IdLine ids={r.ids} aside={set_aside} />
                    <ContactLine p={r} />
                    {r.address && <AddressButton p={r} onOpen={() => setAddressOf(r)} className="mt-1 text-xs font-normal text-ink-secondary md:hidden" />}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDob(r.dob)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {received_ms !== null ? <When ms={received_ms} className="text-ink" /> : <span className="text-ink-muted">—</span>}
                    {updated_ms !== null && (
                      <div className="mt-0.5 text-xs text-ink-muted">Updated <When ms={updated_ms} /></div>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-ink-secondary"><AddressButton p={r} onOpen={() => setAddressOf(r)} /></TableCell>
                  <TableCell>
                    {'ssn' in set_aside ? (
                      <Tooltip content="Set aside: a data-quality rule found the SSN wrong, so no rule matches on it">
                        <ShieldOff className="w-4 h-4 text-warning-600" aria-label="SSN set aside" />
                      </Tooltip>
                    ) : r.has_ssn ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-600" aria-label="SSN on file" />
                    ) : (
                      <ShieldOff className="w-4 h-4 text-ink-disabled" aria-label="No SSN" />
                    )}
                  </TableCell>
                  <TableCell>
                    {joined_by?.startsWith('SOW_') ? (
                      <RuleChip code={joined_by} />
                    ) : joined_by ? (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-secondary"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {joined_by}</span>
                    ) : (
                      <span className="text-xs text-ink-muted">first</span>
                    )}
                    {mayDecide && join_event !== null && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="ml-1"
                        onClick={() => undo.ask(join_event, `This takes ${r.id} out of master #${master.id}, into a master of its own, with a review for a steward.`, { people: [r], from: master, records: records.length })}
                        aria-label={`Split ${r.id} out`}
                        title="Split it out: a master of its own, for a steward to review"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {addressPanel && <AddressPanel p={addressPanel} onClose={() => setAddressOf(null)} />}
        </Card>
        <History master={master.id} detail={data} />
      </div>
      {undo.dialog}
    </Page>
  )
}
