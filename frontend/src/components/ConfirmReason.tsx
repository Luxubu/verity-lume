import { useState } from 'react'
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react'
import { Button } from './ui/button'
import { Modal } from './ui/modal'
import { cn } from '../lib/utils'
import type { Master, Person } from '../api/client'
import { UnmergePreview } from './UnmergePreview'

// One of the two sides of a merge: a master, and lines about it.
export interface Side {
  master: number
  name: string
  lines: string[]
}

function SideCard({ side, stays }: { side: Side; stays: boolean }) {
  return (
    <div className={cn('min-w-0 flex-1 overflow-hidden rounded-xl border-2', stays ? 'border-emerald-300 bg-emerald-50/40' : 'border-red-300 bg-red-50/40')}>
      <div className={cn('flex items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide', stays ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600')}>
        <span>{stays ? 'Survives' : 'Will merge away'}</span>
        <span className="font-mono normal-case">#{side.master}</span>
      </div>
      <div className="px-3 py-2">
        <p className="break-words text-sm font-semibold text-ink">{side.name}</p>
        {side.lines.map((l) => <p key={l} className="break-words text-xs text-ink-secondary">{l}</p>)}
      </div>
    </div>
  )
}

// Asks before a merge or an unmerge, as Verity does: what it will do, why (a
// reason is wanted, and kept in the master's history), and a button to
// confirm it. It stays open if the service refuses, and says why.
export function ConfirmReason({ title, subtitle, what, sides, leaving, example, confirm, merge, pending, error, onConfirm, onClose }: {
  title: string
  subtitle?: string
  what: React.ReactNode
  // a merge's two masters: the one that goes, and the one that stays
  sides?: { goes: Side; stays: Side }
  // an unmerge's: the records that leave, the master they leave, and how many it has now
  leaving?: { people: Person[]; from: Master; records: number }
  example: string
  confirm: string
  merge: boolean
  pending: boolean
  error: unknown
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (pending) return
    if (reason.trim()) onConfirm(reason.trim())
    else setMissing(true)
  }
  const close = () => { if (!pending) onClose() }
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={close}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
          <Button type="submit" form="confirm-reason" disabled={pending} className={merge ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} {confirm}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <p className="min-w-0 break-words">{what}</p>
      </div>
      {leaving && leaving.people.length > 0 && <UnmergePreview people={leaving.people} from={leaving.from} records={leaving.records} />}
      {sides && (
        <div className="flex flex-col items-stretch gap-2 sm:flex-row">
          <SideCard side={sides.goes} stays={false} />
          <ArrowRight className="h-4 w-4 flex-shrink-0 rotate-90 self-center text-ink-muted sm:rotate-0" aria-label="into" />
          <SideCard side={sides.stays} stays />
        </div>
      )}
      <form id="confirm-reason" onSubmit={submit} noValidate>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">Reason <span className="text-danger-600" aria-hidden>*</span></span>
          <textarea
            autoFocus
            rows={2}
            value={reason}
            required
            aria-invalid={missing}
            aria-describedby={missing ? 'confirm-reason-missing' : undefined}
            placeholder={example}
            onChange={(e) => { setReason(e.target.value); setMissing(false) }}
            className={cn('w-full resize-none rounded-lg border px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2', missing ? 'border-danger-500 bg-danger-50 focus:ring-danger-100' : 'border-border focus:ring-brand-400')}
          />
        </label>
        {missing && <p id="confirm-reason-missing" role="alert" className="mt-1 text-xs text-danger-700">A reason is required to {merge ? 'merge' : 'undo a merge'}.</p>}
      </form>
      {error ? <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">{error instanceof Error ? error.message : String(error)}</p> : null}
    </Modal>
  )
}
