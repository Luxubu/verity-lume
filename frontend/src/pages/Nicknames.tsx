import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookA, ChevronLeft, ChevronRight, Plus, Power, PowerOff, Search, X } from 'lucide-react'
import { api, type NicknamePair } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Modal } from '../components/ui/modal'
import { useToast } from '../components/ui/toast'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page } from '../components/bits'
import { titleCase } from '../lib/format'
import { cn } from '../lib/utils'
import { useSession } from '../auth'

const PAGE = 50

const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

// The nickname table: which first names rules 3 and 4 count as one, such as
// Bob and Robert. Anyone signed in reads it; an admin adds pairs and
// switches them off or on.
export default function Nicknames() {
  const { user } = useSession()
  const isAdmin = user.role === 'admin'
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [adding, setAdding] = useState(false)
  const [switching, setSwitching] = useState<NicknamePair | null>(null)

  // search as one types, a moment after the last key
  useEffect(() => {
    const t = setTimeout(() => { setQ(text.trim()); setOffset(0) }, 250)
    return () => clearTimeout(t)
  }, [text])

  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['nicknames', q, offset],
    queryFn: () => api.nicknames(q, PAGE, offset),
    placeholderData: keepPreviousData,
  })
  const total = data?.total ?? 0

  return (
    <Page
      title="Nicknames"
      subtitle="First names that rules 3 and 4 count as one, such as Bob and Robert: two records with one last name, SSN (or MBI) and birth date merge though one says Bob and the other Robert. No other rule uses them."
      actions={isAdmin ? <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add a pair</Button> : undefined}
    >
      {data && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 font-medium text-brand-700">{data.counts.pairs.toLocaleString()} pairs</span>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">{data.counts.on.toLocaleString()} on</span>
          {data.counts.pairs - data.counts.on > 0 && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 font-medium text-ink-secondary">{(data.counts.pairs - data.counts.on).toLocaleString()} switched off</span>
          )}
          <span className="inline-flex items-center rounded-full bg-sky-50 px-3 py-1 font-medium text-sky-700">{data.counts.added_by_admins.toLocaleString()} added by admins</span>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Find a name: bob, robert, peggy…"
          className="pl-9 pr-9"
          aria-label="Find a name"
        />
        {text && (
          <button className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink" onClick={() => setText('')} aria-label="Clear the search">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {error ? <Failed error={error} /> : isLoading ? <Loading /> : (
        <Card className={cn('overflow-hidden', isFetching && 'opacity-70')}>
          {data && data.pairs.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-ink-muted">
              {q ? <>No name begins with “{q}”.{isAdmin && ' An admin can add it.'}</> : 'No pairs yet.'}
            </div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Full name</TableHeader>
                  <TableHeader />
                  <TableHeader>Nickname</TableHeader>
                  <TableHeader className="hidden sm:table-cell">From</TableHeader>
                  <TableHeader className="hidden md:table-cell">Last changed</TableHeader>
                  <TableHeader>Status</TableHeader>
                  {isAdmin && <TableHeader />}
                </TableRow>
              </TableHead>
              <TableBody>
                {data?.pairs.map((p) => (
                  <TableRow key={p.id} className={cn(!p.active && 'text-ink-muted')}>
                    <TableCell className="font-medium">{titleCase(p.full_name)}</TableCell>
                    <TableCell className="w-6 px-0"><ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-label="goes by" /></TableCell>
                    <TableCell className="font-medium">{titleCase(p.nickname)}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {p.source === 'admin'
                        ? <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200" title={p.note ?? undefined}>Admin: {p.created_by}</span>
                        : <span className="text-xs text-ink-secondary">Open list</span>}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-ink-secondary">
                      {p.updated_by === 'seed' ? '—' : <span title={p.note ?? undefined}>{when(p.updated_ms)} by {p.updated_by}{p.note ? ` — ${p.note}` : ''}</span>}
                    </TableCell>
                    <TableCell>
                      {p.active
                        ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><BookA className="h-3.5 w-3.5" aria-hidden /> On</span>
                        : <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted"><PowerOff className="h-3.5 w-3.5" aria-hidden /> Off</span>}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setSwitching(p)}
                          aria-label={`${p.active ? 'Switch off' : 'Switch on'} ${p.full_name} and ${p.nickname}`}>
                          {p.active ? <><PowerOff className="h-3.5 w-3.5" /> Switch off</> : <><Power className="h-3.5 w-3.5" /> Switch on</>}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {total > PAGE && (
            <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-ink-muted">
              <span>{offset + 1}–{Math.min(offset + PAGE, total)} of {total.toLocaleString()}</span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} aria-label="Previous page"><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <Button variant="outline" size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)} aria-label="Next page"><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <p className="text-xs text-ink-muted">
        A pair links two names directly: Bob and Rob, both short for Robert, are not one name. A change counts for records matched after it;
        nothing already merged is matched again. The list began as Old Dominion University's open nickname list (Apache-2.0).
      </p>

      {adding && <AddPair onClose={() => setAdding(false)} />}
      {switching && <SwitchPair pair={switching} onClose={() => setSwitching(null)} />}
    </Page>
  )
}

function AddPair({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [full, setFull] = useState('')
  const [nick, setNick] = useState('')
  const [note, setNote] = useState('')
  const add = useMutation({
    mutationFn: () => api.addNickname(full, nick, note),
    onSuccess: (p) => {
      toast({ title: `Added ${titleCase(p.nickname)} for ${titleCase(p.full_name)}`, description: 'Rules 3 and 4 count them as one from now on' })
      client.invalidateQueries({ queryKey: ['nicknames'] })
      onClose()
    },
  })
  return (
    <Modal
      title="Add a nickname"
      subtitle="Rules 3 and 4 will count the two as one first name"
      onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="add-nickname" disabled={add.isPending || !full.trim() || !nick.trim()}>
          <Plus className="h-4 w-4" /> {add.isPending ? 'Adding…' : 'Add pair'}
        </Button>
      </>}
    >
      <form id="add-nickname" className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate() }}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Full name</span>
            <Input value={full} onChange={(e) => setFull(e.target.value)} placeholder="e.g. Guadalupe" autoComplete="off" autoFocus required />
          </label>
          <ArrowRight className="mb-2.5 h-4 w-4 text-ink-muted" aria-hidden />
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Nickname</span>
            <Input value={nick} onChange={(e) => setNick(e.target.value)} placeholder="e.g. Lupe" autoComplete="off" required />
          </label>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Why (optional)</span>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. common among our Spanish-speaking members" autoComplete="off" />
          <span className="mt-1 block text-[11px] text-ink-muted">Letters, spaces, hyphens and apostrophes; kept in small letters. Kept in the audit with your name.</span>
        </label>
        {add.error && <Failed error={add.error} />}
      </form>
    </Modal>
  )
}

function SwitchPair({ pair, onClose }: { pair: NicknamePair; onClose: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [note, setNote] = useState('')
  const on = !pair.active
  const names = `${titleCase(pair.nickname)} for ${titleCase(pair.full_name)}`
  const save = useMutation({
    mutationFn: () => api.switchNickname(pair.id, on, note),
    onSuccess: () => {
      toast({ title: on ? `Switched on: ${names}` : `Switched off: ${names}` })
      client.invalidateQueries({ queryKey: ['nicknames'] })
      onClose()
    },
  })
  return (
    <Modal
      title={on ? 'Switch the pair on' : 'Switch the pair off'}
      subtitle={names}
      onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending} className={on ? undefined : 'bg-rose-600 hover:bg-rose-700'}>
          {on ? <Power className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />} {save.isPending ? 'Saving…' : on ? 'Switch on' : 'Switch off'}
        </Button>
      </>}
    >
      <div className="space-y-4 text-sm text-ink-secondary">
        <p>
          {on
            ? `Rules 3 and 4 will count ${titleCase(pair.nickname)} and ${titleCase(pair.full_name)} as one first name again, for records matched from now on.`
            : `Rules 3 and 4 will no longer count ${titleCase(pair.nickname)} and ${titleCase(pair.full_name)} as one first name, for records matched from now on. Records already merged stay merged.`}
        </p>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Why (optional)</span>
          <Input value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" autoFocus
            placeholder={on ? 'e.g. switched off by mistake' : 'e.g. too many different people share it here'} />
        </label>
        {save.error && <Failed error={save.error} />}
      </div>
    </Modal>
  )
}
