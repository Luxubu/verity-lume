import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, History, Loader2, Pencil, RotateCcw } from 'lucide-react'
import { api, CORRECT_FIELDS, type Corrected, type Correction, type CorrectField, type Person, type SetAside } from '../api/client'
import { Button } from './ui/button'
import { Modal } from './ui/modal'
import { useToast } from './ui/toast'
import { fieldWords } from './quality'

// the pages that show a record's values or problems, refreshed after a correction
const SHOWING = [['problems'], ['quality-summary'], ['master'], ['reviews'], ['person']]

const LABELS: Record<CorrectField, string> = {
  first_name: 'First name',
  last_name: 'Last name',
  dob: 'Birth date',
  addr_line1: 'Street address',
  city: 'City',
  state: 'State',
  zip: 'ZIP',
  mbi: 'MBI (Medicare)',
  hicn: 'HICN',
  carrier: 'Carrier',
  account: 'Account',
  group: 'Group',
  member_id: 'Member id',
  phone: 'Phone',
  email: 'Email',
  language: 'Preferred language',
}

const IDS = ['mbi', 'hicn', 'carrier', 'account', 'group', 'member_id'] as const

// a stored name, written as a person would: "mary ann" -> "Mary Ann"
const titled = (s: string | null) => (s ?? '').replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase())

// The form's first values: what the record has now, ids set aside too.
function valuesOf(p: Person & { set_aside: SetAside }): Record<CorrectField, string> {
  const [city, state] = (p.city_state ?? '').split('|')
  const out = {
    first_name: titled(p.first_name),
    last_name: titled(p.last_name),
    dob: p.dob ?? '',
    addr_line1: titled(p.address),
    city: titled(city?.toLowerCase() ?? ''),
    state: state ?? '',
    zip: p.zip ?? '',
    phone: p.phone_shown ?? p.phone ?? '',
    email: p.email ?? '',
    language: p.language_name ?? p.language ?? '',
  } as Record<CorrectField, string>
  for (const k of IDS) out[k] = p.ids[k] ?? p.set_aside[k] ?? ''
  return out
}

// What a correction came to, in words.
function told(c: Corrected): { title: string; description?: string } {
  if (!c.changed) return { title: 'Nothing changed', description: 'These are the values the record already has.' }
  const parts: string[] = []
  if (c.corrected) parts.push(`${c.corrected} problem${c.corrected === 1 ? '' : 's'} taken away.`)
  if (c.problems.length) parts.push(`Still found: ${c.problems.map((p) => fieldWords(p.field)).join(', ')}.`)
  if (c.set_aside.length) parts.push(`Set aside, not matched on: ${c.set_aside.map(fieldWords).join(', ')}.`)
  if (c.review_with) parts.push(`It now matches ${c.review_with}: the pair is in the Review queue for a steward. Nothing was merged.`)
  return { title: 'Record corrected', description: parts.join(' ') || undefined }
}

// "Correct": a steward changes a stored record's values, and says why. The
// old values are kept, and can be put back.
export function CorrectRecord({ record, field, onClose }: { record: string; field?: string; onClose: () => void }) {
  const { data: person, error: loadError } = useQuery({ queryKey: ['person', record], queryFn: () => api.personWithAside(record) })
  const [values, setValues] = useState<Record<CorrectField, string> | null>(null)
  const [ssn, setSsn] = useState('')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const { toast } = useToast()
  const qc = useQueryClient()
  useEffect(() => {
    if (person && !values) setValues(valuesOf(person))
  }, [person, values])
  const correct = useMutation({
    mutationFn: () => api.correctRecord(record, { ...values!, ...(ssn.trim() ? { ssn: ssn.trim() } : {}), reason: reason.trim() }),
    onSuccess: (c) => {
      for (const k of SHOWING) qc.invalidateQueries({ queryKey: k })
      toast(told(c))
      onClose()
    },
  })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (correct.isPending || !values) return
    if (reason.trim()) correct.mutate()
    else setMissing(true)
  }
  const box =
    'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300'
  return (
    <Modal
      title="Correct this record"
      subtitle={record}
      onClose={() => { if (!correct.isPending) onClose() }}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={correct.isPending}>Cancel</Button>
          <Button type="submit" form="correct-record" disabled={correct.isPending || !values}>
            {correct.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />} Save correction
          </Button>
        </>
      }
    >
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-secondary">
        <li>The new values are checked by the data-quality rules, as a new record is. A problem that would hold a record refuses the correction.</li>
        <li>The old values are kept with your name and reason, and can be put back from the master's page.</li>
        <li>If the record now matches another person's, the pair goes to the Review queue. Nothing merges on its own.</li>
      </ul>
      {loadError && <p className="text-sm text-danger-700">{(loadError as Error).message}</p>}
      {!values && !loadError && <Loader2 className="h-5 w-5 animate-spin text-ink-muted" />}
      {values && (
        <form id="correct-record" onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CORRECT_FIELDS.map((k) => (
              <label key={k} className={k === 'addr_line1' ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
                <span className={`text-xs font-medium ${k === field ? 'text-warning-700' : 'text-ink-secondary'}`}>
                  {LABELS[k]}
                  {k === field && ' — the problem is here'}
                </span>
                <input
                  value={values[k]}
                  onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                  autoFocus={k === field}
                  placeholder={k === 'dob' ? '1980-01-15' : undefined}
                  className={`${box} ${k === field ? 'border-warning-300 ring-1 ring-warning-200' : ''}`}
                />
              </label>
            ))}
            <label className="space-y-1 sm:col-span-2">
              <span className={`text-xs font-medium ${field === 'ssn' ? 'text-warning-700' : 'text-ink-secondary'}`}>
                SSN {person?.has_ssn ? '(the record has one; it is never shown)' : '(the record has none)'}
              </span>
              <input
                value={ssn}
                onChange={(e) => setSsn(e.target.value)}
                autoComplete="off"
                inputMode="numeric"
                autoFocus={field === 'ssn'}
                placeholder="Leave blank to keep it"
                className={box}
              />
            </label>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="correct-reason" className="text-sm font-medium text-ink">Why are you correcting it?</label>
            <textarea
              id="correct-reason"
              value={reason}
              onChange={(e) => { setReason(e.target.value); setMissing(false) }}
              rows={2}
              placeholder="e.g. Checked the member's Medicare card"
              className={box}
            />
            {missing && <p className="text-xs text-danger-700">Say why: the reason is kept with the correction.</p>}
            {correct.error && <p className="text-xs text-danger-700">{(correct.error as Error).message}</p>}
          </div>
        </form>
      )}
    </Modal>
  )
}

// the fields a correction changed: before -> after, an SSN only as "changed"
function changes(c: Correction): { field: string; before: string; after: string }[] {
  const out = CORRECT_FIELDS.filter((k) => (c.before[k] ?? '') !== (c.after[k] ?? '')).map((k) => ({
    field: LABELS[k],
    before: c.before[k] ?? '—',
    after: c.after[k] ?? '—',
  }))
  if (c.after.ssn_changed) out.push({ field: 'SSN', before: c.before.has_ssn ? 'one' : 'none', after: c.after.has_ssn ? 'another' : 'none' })
  return out
}

const VIA: Record<Correction['via'], string> = { steward: 'by a steward', api: 'sent by the source (API)', file: 'sent by the source (file)' }

// A master's records' corrections: who, when, why, and what changed, each
// with "Put back".
export function Corrections({ corrections, mayDecide }: { corrections: Correction[]; mayDecide: boolean }) {
  const [putting, setPutting] = useState<Correction | null>(null)
  if (!corrections.length) return null
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <History className="h-4 w-4 text-ink-muted" /> Corrections
      </h3>
      <ul className="space-y-2">
        {corrections.map((c) => (
          <li key={c.id} className="rounded-lg border border-border px-3 py-2 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-ink">
                <span className="font-mono text-xs">{c.record}</span> corrected {VIA[c.via]}
                {c.via === 'steward' && <> ({c.by})</>}
              </span>
              <span className="text-xs text-ink-muted">{new Date(c.at).toLocaleString()}</span>
            </div>
            {c.reason && <p className="text-xs italic text-ink-secondary">“{c.reason}”</p>}
            <ul className="mt-1 space-y-0.5">
              {changes(c).map((x) => (
                <li key={x.field} className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="w-28 text-ink-secondary">{x.field}</span>
                  <span className="rounded bg-danger-50 px-1.5 font-mono text-danger-700 line-through">{x.before}</span>
                  <ArrowRight className="h-3 w-3 text-ink-muted" aria-label="became" />
                  <span className="rounded bg-success-50 px-1.5 font-mono text-success-700">{x.after}</span>
                </li>
              ))}
            </ul>
            {mayDecide && (
              <Button variant="outline" size="sm" className="mt-2" onClick={() => setPutting(c)}>
                <RotateCcw className="h-3.5 w-3.5" /> Put back the earlier values
              </Button>
            )}
          </li>
        ))}
      </ul>
      {putting && <PutBack correction={putting} onClose={() => setPutting(null)} />}
    </div>
  )
}

function PutBack({ correction, onClose }: { correction: Correction; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const { toast } = useToast()
  const qc = useQueryClient()
  const back = useMutation({
    mutationFn: () => api.putBack(correction.id, reason.trim()),
    onSuccess: (c) => {
      for (const k of SHOWING) qc.invalidateQueries({ queryKey: k })
      const t = told(c)
      toast({ title: c.changed ? 'Earlier values put back' : t.title, description: t.description })
      onClose()
    },
  })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (back.isPending) return
    if (reason.trim()) back.mutate()
    else setMissing(true)
  }
  return (
    <Modal
      title="Put back the earlier values"
      subtitle={correction.record}
      onClose={() => { if (!back.isPending) onClose() }}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={back.isPending}>Cancel</Button>
          <Button type="submit" form="put-back" disabled={back.isPending}>
            {back.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Put back
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-secondary">
        The record gets the values it had before this correction, as a new correction of its own. Its problems are checked again. A pair already in the Review queue
        stays there.
      </p>
      <form id="put-back" onSubmit={submit} className="space-y-1.5">
        <label htmlFor="put-back-reason" className="text-sm font-medium text-ink">Why put them back?</label>
        <textarea
          id="put-back-reason"
          value={reason}
          onChange={(e) => { setReason(e.target.value); setMissing(false) }}
          rows={2}
          autoFocus
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
        />
        {missing && <p className="text-xs text-danger-700">Say why: the reason is kept with the correction.</p>}
        {back.error && <p className="text-xs text-danger-700">{(back.error as Error).message}</p>}
      </form>
    </Modal>
  )
}
