import { Fragment, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, FileUp, GitMerge, Loader2, Rows3, Sparkles, Trash2, Wrench, X } from 'lucide-react'
import { api, type Batch, type Held, type HeldRecord } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { useToast } from '../components/ui/toast'
import { Failed, Loading, Page, SourceChip, Stat } from '../components/bits'
import { Modal } from '../components/ui/modal'
import { useSession } from '../auth'
import { cn } from '../lib/utils'

function StateChip({ state }: { state: string }) {
  const tone: Record<string, string> = {
    reading: 'bg-brand-50 text-brand-700 ring-brand-200',
    done: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    failed: 'bg-danger-50 text-danger-700 ring-danger-100',
    open: 'bg-amber-50 text-amber-700 ring-amber-200',
    fixed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dropped: 'bg-slate-50 text-slate-500 ring-slate-200',
    noted: 'bg-sky-50 text-sky-700 ring-sky-200',
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', tone[state])}>
      {state === 'reading' && <Loader2 className="h-3 w-3 animate-spin" />}
      {state}
    </span>
  )
}

const when = (ms: number) => new Date(ms).toLocaleString()

export function BatchesPage() {
  const { mayDecide } = useSession()
  const navigate = useNavigate()
  const { data, error, isLoading } = useQuery({
    queryKey: ['batches'],
    queryFn: api.batches,
    refetchInterval: (q) => (q.state.data?.some((b) => b.state === 'reading') ? 1000 : false),
  })
  return (
    <Page
      title="Batches"
      subtitle="Each file loaded, how its rows went, and the rows kept out of it."
      actions={mayDecide && <Button onClick={() => navigate('/load')}><FileUp className="h-4 w-4" /> Load a file</Button>}
    >
      {error ? <Failed error={error} /> : isLoading ? <Loading /> : !data?.length ? (
        <Card><CardContent className="text-sm text-ink-muted">No file has been loaded yet.</CardContent></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>#</TableHeader><TableHeader>File</TableHeader><TableHeader>Source</TableHeader><TableHeader className="hidden md:table-cell">By</TableHeader>
                  <TableHeader>State</TableHeader><TableHeader className="text-right">Rows</TableHeader><TableHeader className="text-right">Merged</TableHeader>
                  <TableHeader className="text-right hidden sm:table-cell">New</TableHeader><TableHeader className="text-right hidden sm:table-cell">Review</TableHeader><TableHeader className="text-right">Kept out</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map((b) => {
                  const open = b.quarantined - b.fixed - b.dropped
                  return (
                    <TableRow key={b.id} className="cursor-pointer hover:bg-surface-subtle" onClick={() => navigate(`/batches/${b.id}`)}>
                      <TableCell className="font-mono text-xs text-ink-muted">{b.id}</TableCell>
                      <TableCell className="whitespace-nowrap font-medium text-ink"><Link to={`/batches/${b.id}`} className="hover:underline">{b.file_name}</Link><div className="text-xs font-normal text-ink-muted">{when(b.made_ms)}</div></TableCell>
                      <TableCell><SourceChip source={b.source} /></TableCell>
                      <TableCell className="hidden md:table-cell text-ink-secondary">{b.made_by}</TableCell>
                      <TableCell><StateChip state={b.state} /></TableCell>
                      <TableCell className="text-right tabular-nums">{b.rows.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.merged.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums hidden sm:table-cell">{b.new_masters.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums hidden sm:table-cell">{b.for_review.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular-nums">{open > 0 ? <span className="font-semibold text-amber-700">{open} open</span> : b.quarantined}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </Page>
  )
}

const FIX_FIELDS: { key: keyof HeldRecord; label: string }[] = [
  { key: 'source_object_id', label: 'Record id' },
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'dob', label: 'Born' },
  { key: 'addr_line1', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'ZIP' },
  { key: 'mbi', label: 'MBI' },
  { key: 'hicn', label: 'HICN' },
  { key: 'carrier', label: 'Carrier' },
  { key: 'account', label: 'Account' },
  { key: 'group', label: 'Group' },
  { key: 'member_id', label: 'Member id' },
]

// Whether a rule found a problem in a field of the fix form: a rule's field
// as the form names it, a name's as either part.
const failed = (h: Held, key: string) => h.fields.includes(key) || ((key === 'first_name' || key === 'last_name') && h.fields.includes('name'))

function FixRow({ h, onClose }: { h: Held; onClose: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [record, setRecord] = useState<HeldRecord>(h.record)
  const [ssn, setSsn] = useState('')
  const fix = useMutation({
    mutationFn: () => api.fix(h.id, record, ssn),
    onSuccess: (a) => {
      toast({ title: `Line ${h.line} kept`, description: a.how })
      client.invalidateQueries({ queryKey: ['batch', h.batch] })
      client.invalidateQueries({ queryKey: ['quarantine', h.batch] })
      onClose()
    },
  })
  return (
    <TableRow className="bg-surface-subtle">
      <TableCell colSpan={5}>
        <form className="space-y-4 py-2" onSubmit={(e) => { e.preventDefault(); fix.mutate() }}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FIX_FIELDS.map((f) => (
              <label key={f.key}>
                <span className={cn('mb-1 flex items-center gap-1 text-xs font-medium', failed(h, f.key) ? 'text-danger-700' : 'text-ink-secondary')}>
                  {failed(h, f.key) && <AlertTriangle className="h-3 w-3" />}
                  <span>
                    {f.label}
                    {failed(h, f.key) && <span className="font-normal">: a rule found it wrong</span>}
                  </span>
                </span>
                <Input
                  value={record[f.key] ?? ''}
                  onChange={(e) => setRecord({ ...record, [f.key]: e.target.value })}
                  aria-invalid={failed(h, f.key) || undefined}
                  className={cn(failed(h, f.key) && 'border-danger-300 bg-danger-50/40 focus:ring-danger-200')}
                />
              </label>
            ))}
            <label>
              <span className={cn('mb-1 flex items-center gap-1 text-xs font-medium', failed(h, 'ssn') ? 'text-danger-700' : 'text-ink-secondary')}>
                {failed(h, 'ssn') && <AlertTriangle className="h-3 w-3" />}
                SSN {h.has_ssn ? '(kept as its hash; blank keeps it)' : '(none kept)'}
              </span>
              <Input value={ssn} onChange={(e) => setSsn(e.target.value)} placeholder="123-45-6789" autoComplete="off" className={cn(failed(h, 'ssn') && 'border-danger-300 bg-danger-50/40')} />
            </label>
          </div>
          {fix.error && <Failed error={fix.error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}><X className="h-3.5 w-3.5" /> Cancel</Button>
            <Button type="submit" size="sm" disabled={fix.isPending}><CheckCircle2 className="h-3.5 w-3.5" /> Check and keep</Button>
          </div>
        </form>
      </TableCell>
    </TableRow>
  )
}

function Quarantine({ batch }: { batch: Batch }) {
  const { mayDecide } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const [fixing, setFixing] = useState<number | null>(null)
  const [dropping, setDropping] = useState<Held | null>(null)
  const { data, error, isLoading } = useQuery({
    // asked again whenever the batch's counts change: as it reads, and as
    // rows are fixed or dropped
    queryKey: ['quarantine', batch.id, batch.state, batch.quarantined, batch.fixed, batch.dropped],
    queryFn: () => api.quarantine(batch.id),
  })
  const drop = useMutation({
    mutationFn: (h: Held) => api.drop(h.id),
    onSuccess: (_, h) => {
      setDropping(null)
      toast({ title: `Line ${h.line} dropped` })
      client.invalidateQueries({ queryKey: ['batch', batch.id] })
      client.invalidateQueries({ queryKey: ['quarantine', batch.id] })
    },
  })
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Kept out</CardTitle>
        <span className="text-xs text-ink-muted">Rows a rule held: fix one to check it again and keep it, or drop it. Rows kept with a note say what the rule found.</span>
      </CardHeader>
      {error ? <CardContent><Failed error={error} /></CardContent> : isLoading ? <Loading /> : !data?.length ? (
        <CardContent className="text-sm text-ink-muted">Every row passed.</CardContent>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableHead>
              <TableRow><TableHeader>Line</TableHeader><TableHeader>Record</TableHeader><TableHeader>Why</TableHeader><TableHeader>State</TableHeader><TableHeader /></TableRow>
            </TableHead>
            <TableBody>
              {data.map((h) => (
                <Fragment key={h.id}>
                  <TableRow>
                    <TableCell className="font-mono text-xs text-ink-muted">{h.line}</TableCell>
                    <TableCell>
                      <div className="font-medium text-ink">{[h.record.first_name, h.record.last_name].filter(Boolean).join(' ') || <span className="text-ink-muted">no name</span>}</div>
                      <div className="font-mono text-xs text-ink-muted">{h.record.source_object_id || 'no id'}</div>
                    </TableCell>
                    <TableCell>
                      <ul className="space-y-0.5 text-xs text-ink-secondary">
                        {h.reasons.map((r) => <li key={r} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0 text-amber-500" />{r}</li>)}
                      </ul>
                    </TableCell>
                    <TableCell><StateChip state={h.state} /></TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {mayDecide && h.state === 'open' && fixing !== h.id && (
                        <>
                          <Button variant="outline" size="sm" onClick={() => setFixing(h.id)}><Wrench className="h-3.5 w-3.5" /> Fix</Button>
                          <Button variant="ghost" size="sm" onClick={() => { drop.reset(); setDropping(h) }} aria-label={`Drop line ${h.line}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                  {fixing === h.id && <FixRow h={h} onClose={() => setFixing(null)} />}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {dropping && (
        <Modal
          title={`Drop line ${dropping.line}?`}
          subtitle={[dropping.record.first_name, dropping.record.last_name].filter(Boolean).join(' ') || dropping.record.source_object_id || 'A row with no name or id'}
          onClose={() => setDropping(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDropping(null)}>Cancel</Button>
              <Button variant="destructive" onClick={() => drop.mutate(dropping)} disabled={drop.isPending}>
                <Trash2 className="h-4 w-4" /> Drop it
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink-secondary">The row is not kept, and cannot be fixed after. Send it again in a file, or add it, to keep it later.</p>
          {drop.error && <Failed error={drop.error} />}
        </Modal>
      )}
    </Card>
  )
}

export function BatchPage() {
  const id = Number(useParams().id)
  const { data: b, error, isLoading } = useQuery({
    queryKey: ['batch', id],
    queryFn: () => api.batch(id),
    refetchInterval: (q) => (q.state.data?.state === 'reading' ? 1000 : false),
  })
  if (error) return <Page title={`Batch #${id}`}><Failed error={error} /></Page>
  if (isLoading || !b) return <Page title={`Batch #${id}`}><Loading /></Page>
  const open = b.quarantined - b.fixed - b.dropped
  return (
    <Page
      title={b.file_name}
      subtitle={`Batch #${b.id}, from ${b.source}, loaded by ${b.made_by} on ${when(b.made_ms)}.`}
      actions={<StateChip state={b.state} />}
    >
      {b.state === 'failed' && <Failed error={`It stopped: ${b.error ?? 'no reason given'}`} />}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Rows read" value={b.rows.toLocaleString()} hint={b.state === 'reading' ? 'and counting' : 'in all'} icon={<Rows3 className="h-5 w-5" />} tone="slate" />
        <Stat label="Merged" value={b.merged.toLocaleString()} hint="into a master already kept" icon={<GitMerge className="h-5 w-5" />} tone="emerald" />
        <Stat label="New masters" value={(b.new_masters + b.for_review).toLocaleString()} hint={`${b.for_review} for a steward to compare`} icon={<Sparkles className="h-5 w-5" />} />
        <Stat label="Kept out" value={open.toLocaleString()} hint={`${b.fixed} fixed, ${b.dropped} dropped, of ${b.quarantined}; ${b.noted} kept with a note`} icon={<AlertTriangle className="h-5 w-5" />} tone="amber" />
        {b.updates && (
          <Stat label="Updated" value={b.updated.toLocaleString()} hint={`records corrected; ${b.unchanged.toLocaleString()} had the same values`} icon={<Wrench className="h-5 w-5" />} tone="emerald" />
        )}
      </div>
      <Quarantine batch={b} />
    </Page>
  )
}
