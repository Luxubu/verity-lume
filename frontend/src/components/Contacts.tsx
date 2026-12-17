import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ChevronDown, Clock, Languages, Loader2, Mail, MapPin, MoreHorizontal, Phone, RotateCcw, Star, Undo2 } from 'lucide-react'
import { api, CONTACT_KINDS, type ContactChoice, type ContactItem, type ContactKind, type Contacts as ContactList } from '../api/client'
import { useSession } from '../auth'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Modal } from './ui/modal'
import { Tooltip } from './ui/tooltip'
import { useToast } from './ui/toast'
import { Failed, SourceChip } from './bits'
import { cn } from '../lib/utils'

const KIND: Record<ContactKind, { title: string; one: string; icon: typeof MapPin; none: string }> = {
  address: { title: 'Addresses', one: 'address', icon: MapPin, none: 'No address on any record' },
  phone: { title: 'Phones', one: 'phone', icon: Phone, none: 'No phone on any record' },
  email: { title: 'Emails', one: 'email', icon: Mail, none: 'No email on any record' },
  language: { title: 'Languages', one: 'language', icon: Languages, none: 'No preferred language on any record' },
}

// "Mar 2026", or "today" for a value sent today
function seen(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return 'today'
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

function when(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

// What a steward is about to do, waiting for a reason.
type Asking = { item: ContactItem; choice: 'primary' | 'outdated' }

// A person's addresses, phones, emails and languages, each once, the primary
// of each kind starred; where each came from and when it was last sent; and,
// for a steward, a menu to choose another primary or set one aside as
// outdated, with a reason, kept in the card's history.
export function ContactCard({ master }: { master: number }) {
  const { mayDecide } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const { data, error, isLoading } = useQuery({ queryKey: ['contacts', master], queryFn: () => api.contacts(master) })
  const [asking, setAsking] = useState<Asking | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  const done = (next: ContactList, said: string) => {
    client.setQueryData(['contacts', master], next)
    // the golden record's address follows the primary
    client.invalidateQueries({ queryKey: ['master', master] })
    toast({ title: said })
  }
  const choose = useMutation({
    mutationFn: (a: Asking & { reason: string }) => api.chooseContact(master, a.item.kind, a.item.key, a.choice, a.reason),
    onSuccess: (next, a) => {
      setAsking(null)
      done(next, a.choice === 'primary' ? `${a.item.shown} is now the primary ${KIND[a.item.kind].one}` : `${a.item.shown} is marked outdated`)
    },
  })
  const withdraw = useMutation({
    mutationFn: (c: { id: number; said: string }) => api.withdrawContact(master, c.id),
    onSuccess: (next, c) => done(next, c.said),
    onError: (e) => toast({ title: 'Could not change it', description: e instanceof Error ? e.message : String(e), variant: 'destructive' }),
  })

  const items = data?.items ?? []
  const history = data?.history ?? []
  return (
    <Card className="overflow-hidden lg:col-span-3">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Contact</CardTitle>
          <p className="mt-0.5 text-xs text-ink-muted">
            Every address, phone, email and language their records carry. The star marks the one to use.
          </p>
        </div>
        {history.length > 0 && (
          <button
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
            onClick={() => setShowHistory((s) => !s)}
            aria-expanded={showHistory}
          >
            <Clock className="h-3.5 w-3.5" /> {showHistory ? 'Hide' : 'Show'} choices ({history.length})
          </button>
        )}
      </CardHeader>
      {error ? (
        <CardContent><Failed error={error} /></CardContent>
      ) : isLoading ? (
        <CardContent className="text-sm text-ink-muted">Loading…</CardContent>
      ) : (
        <div className="grid border-t border-border sm:grid-cols-2 xl:grid-cols-4">
          {CONTACT_KINDS.map((k, i) => (
            <Section
              key={k}
              kind={k}
              items={items.filter((x) => x.kind === k)}
              mayDecide={mayDecide}
              busy={withdraw.isPending}
              onChoose={(item, choice) => { choose.reset(); setAsking({ item, choice }) }}
              onWithdraw={(c, said) => withdraw.mutate({ id: c.id, said })}
              className={cn(i > 0 && 'border-t sm:border-t-0', i % 2 === 1 && 'sm:border-l', i >= 2 && 'sm:border-t xl:border-t-0', i > 0 && 'xl:border-l')}
            />
          ))}
        </div>
      )}
      {showHistory && history.length > 0 && <History history={history} />}
      {asking && (
        <AskReason
          asking={asking}
          pending={choose.isPending}
          error={choose.error}
          onConfirm={(reason) => choose.mutate({ ...asking, reason })}
          onClose={() => setAsking(null)}
        />
      )}
    </Card>
  )
}

function Section({ kind, items, mayDecide, busy, onChoose, onWithdraw, className }: {
  kind: ContactKind
  items: ContactItem[]
  mayDecide: boolean
  busy: boolean
  onChoose: (item: ContactItem, choice: 'primary' | 'outdated') => void
  onWithdraw: (c: ContactChoice, said: string) => void
  className?: string
}) {
  const [openOld, setOpenOld] = useState(false)
  const k = KIND[kind]
  const Icon = k.icon
  const live = items.filter((i) => !i.outdated)
  const old = items.filter((i) => i.outdated)
  return (
    <section className={cn('min-w-0 border-border px-4 py-4 sm:px-5', className)} aria-label={k.title}>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        <Icon className="h-3.5 w-3.5" /> {k.title}
        {items.length > 0 && <span className="rounded-full bg-surface-subtle px-1.5 text-[10px] tabular-nums text-ink-secondary">{items.length}</span>}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">{k.none}</p>
      ) : (
        <ul className="space-y-2">
          {live.map((i) => (
            <Value key={i.key} item={i} mayDecide={mayDecide} busy={busy} onChoose={onChoose} onWithdraw={onWithdraw} />
          ))}
          {live.length === 0 && <li className="text-sm text-ink-muted">Every {k.one} is outdated: none to use.</li>}
        </ul>
      )}
      {old.length > 0 && (
        <div className="mt-2">
          <button
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
            onClick={() => setOpenOld((o) => !o)}
            aria-expanded={openOld}
          >
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', openOld && 'rotate-180')} /> Outdated ({old.length})
          </button>
          {openOld && (
            <ul className="mt-2 space-y-2">
              {old.map((i) => (
                <Value key={i.key} item={i} mayDecide={mayDecide} busy={busy} onChoose={onChoose} onWithdraw={onWithdraw} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

function Value({ item, mayDecide, busy, onChoose, onWithdraw }: {
  item: ContactItem
  mayDecide: boolean
  busy: boolean
  onChoose: (item: ContactItem, choice: 'primary' | 'outdated') => void
  onWithdraw: (c: ContactChoice, said: string) => void
}) {
  const out = item.outdated
  const n = item.records.length
  return (
    <li className={cn('group relative rounded-lg border px-3 py-2', item.primary ? 'border-brand-200 bg-brand-50/40' : 'border-border', out && 'bg-surface-subtle')}>
      <div className="flex items-start gap-2">
        {item.primary ? (
          <Star className="mt-0.5 h-4 w-4 flex-shrink-0 fill-amber-400 text-amber-500" aria-label="Primary" />
        ) : (
          <span className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className={cn('break-words text-sm', item.primary ? 'font-semibold text-ink' : 'text-ink-secondary', out && 'text-ink-muted line-through')}>
            {item.kind === 'email' && !out ? <a href={`mailto:${item.value}`} className="hover:underline">{item.shown}</a> : item.shown}
          </p>
          {item.primary && (
            <p className="mt-0.5 text-[11px] font-medium text-brand-700">
              {item.how === 'chosen' && item.chosen ? (
                <Tooltip content={`“${item.chosen.reason}” — ${when(item.chosen.made_ms)}`}>
                  <span className="cursor-help underline decoration-dotted underline-offset-2">Primary · chosen by {item.chosen.made_by}</span>
                </Tooltip>
              ) : (
                <Tooltip content={item.kind === 'address' ? 'The golden record’s address, as survivorship picks it' : 'Picked by the app: a valid value from the most trusted source, then the one most records say, then the latest'}>
                  <span className="cursor-help underline decoration-dotted underline-offset-2">Primary · automatic</span>
                </Tooltip>
              )}
            </p>
          )}
          {out && (
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Outdated by {out.made_by}: “{out.reason}”
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {item.sources.map((s) => <SourceChip key={s} source={s} />)}
            <span className="text-[11px] text-ink-muted">
              {n} record{n === 1 ? '' : 's'}{item.last_seen_ms ? ` · last sent ${seen(item.last_seen_ms)}` : ''}
            </span>
          </div>
        </div>
        {mayDecide && (
          <Menu
            label={`Change ${item.shown}`}
            busy={busy}
            actions={
              out
                ? [{ label: 'Restore', icon: RotateCcw, run: () => onWithdraw(out, `${item.shown} is restored`) }]
                : [
                    ...(item.how === 'chosen' && item.chosen
                      ? [{ label: 'Let the app pick', icon: Undo2, run: () => onWithdraw(item.chosen as ContactChoice, `The app picks the primary ${KIND[item.kind].one} again`) }]
                      : item.primary
                        ? []
                        : [{ label: 'Make primary', icon: Star, run: () => onChoose(item, 'primary') }]),
                    { label: 'Mark outdated', icon: Archive, run: () => onChoose(item, 'outdated') },
                  ]
            }
          />
        )}
      </div>
    </li>
  )
}

// A small menu of what a steward may do with one value.
function Menu({ label, actions, busy }: { label: string; busy: boolean; actions: { label: string; icon: typeof Star; run: () => void }[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        className="rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg">
          {actions.map((a) => (
            <button
              key={a.label}
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-subtle"
              onClick={() => { setOpen(false); a.run() }}
            >
              <a.icon className="h-3.5 w-3.5 text-ink-muted" /> {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AskReason({ asking, pending, error, onConfirm, onClose }: {
  asking: Asking
  pending: boolean
  error: unknown
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const k = KIND[asking.item.kind]
  const primary = asking.choice === 'primary'
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (pending) return
    if (reason.trim()) onConfirm(reason.trim())
    else setMissing(true)
  }
  return (
    <Modal
      title={primary ? `Make this the primary ${k.one}` : `Mark this ${k.one} outdated`}
      subtitle={asking.item.shown}
      onClose={() => { if (!pending) onClose() }}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="contact-reason" disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} {primary ? 'Make primary' : 'Mark outdated'}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-secondary">
        {primary
          ? asking.item.kind === 'address'
            ? 'It becomes the golden record’s address. You can let the app pick again at any time.'
            : `It is shown first, as the ${k.one} to use. You can let the app pick again at any time.`
          : `It stays on the records, shown apart and struck through, and is never the primary. You can restore it at any time.`}
      </p>
      <form id="contact-reason" onSubmit={submit} noValidate>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">Reason <span className="text-danger-600" aria-hidden>*</span></span>
          <textarea
            autoFocus
            rows={2}
            value={reason}
            aria-invalid={missing}
            placeholder={primary ? 'e.g. the member confirmed it on a call' : asking.item.kind === 'address' ? 'e.g. mail came back, moved away' : 'e.g. disconnected, the member says'}
            onChange={(e) => { setReason(e.target.value); setMissing(false) }}
            className={cn('w-full resize-none rounded-lg border px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2', missing ? 'border-danger-500 bg-danger-50 focus:ring-danger-100' : 'border-border focus:ring-brand-400')}
          />
        </label>
        {missing && <p role="alert" className="mt-1 text-xs text-danger-700">Say why: the reason is kept with the choice.</p>}
      </form>
      {error ? <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">{error instanceof Error ? error.message : String(error)}</p> : null}
    </Modal>
  )
}

function History({ history }: { history: ContactChoice[] }) {
  return (
    <CardContent className="border-t border-border">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Choices</h3>
      <ul className="space-y-1.5 text-sm">
        {history.map((c) => (
          <li key={c.id} className={cn('flex flex-wrap items-baseline gap-x-2', c.withdrawn_by && 'text-ink-muted')}>
            <span className="font-medium text-ink">{c.made_by}</span>
            <span>{c.choice === 'primary' ? 'made primary' : 'marked outdated'}</span>
            <span className={cn('font-medium', c.withdrawn_by ? 'line-through' : 'text-ink')}>{c.value}</span>
            <span className="text-ink-muted">“{c.reason}”</span>
            <span className="text-xs text-ink-muted">{when(c.made_ms)}</span>
            {c.withdrawn_by && c.withdrawn_ms && (
              <span className="text-xs text-ink-muted">· taken back by {c.withdrawn_by}, {when(c.withdrawn_ms)}</span>
            )}
          </li>
        ))}
      </ul>
    </CardContent>
  )
}
