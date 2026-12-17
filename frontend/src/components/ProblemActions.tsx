import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Lightbulb, Loader2, RotateCcw } from 'lucide-react'
import { api, type Problem, type ProblemDecided } from '../api/client'
import { Button } from './ui/button'
import { Modal } from './ui/modal'
import { useToast } from './ui/toast'
import { fieldWords } from './quality'

// What to do about a problem, as its rule says it.
export function Advice({ text, className }: { text: string | null; className?: string }) {
  if (!text) return null
  return (
    <p className={`flex items-start gap-1.5 text-xs text-ink-secondary ${className ?? ''}`}>
      <Lightbulb className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-brand-500" aria-hidden />
      <span>
        <span className="font-semibold text-ink">What to do: </span>
        {text}
      </span>
    </p>
  )
}

// the pages that show problems, refreshed once one is dealt with
const SHOWING = [['problems'], ['quality-summary'], ['master'], ['reviews']]

// What accepting a problem came to, in words.
function told(d: ProblemDecided): string {
  const back = d.given_back.length ? ` Its ${d.given_back.map(fieldWords).join(', ')} is matched on again.` : ''
  const review = d.review_with ? ` It now matches ${d.review_with}: the pair is in the Review queue for a steward.` : ''
  return `${back}${review}`.trim()
}

// "Not a problem": a steward says why, and the problem leaves the open ones.
export function AcceptProblem({ problem, onClose }: { problem: Problem; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const { toast } = useToast()
  const qc = useQueryClient()
  const accept = useMutation({
    mutationFn: () => api.acceptProblem(problem.id, reason.trim()),
    onSuccess: (d) => {
      for (const k of SHOWING) qc.invalidateQueries({ queryKey: k })
      toast({ title: 'Accepted as no problem', description: told(d) || undefined })
      onClose()
    },
  })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (accept.isPending) return
    if (reason.trim()) accept.mutate()
    else setMissing(true)
  }
  const sets_aside = problem.set_aside
  return (
    <Modal
      title="Not a problem"
      subtitle={`${fieldWords(problem.field)} of ${problem.record ?? 'this record'}`}
      onClose={() => { if (!accept.isPending) onClose() }}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={accept.isPending}>Cancel</Button>
          <Button type="submit" form="accept-problem" disabled={accept.isPending}>
            {accept.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Accept
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-secondary">{problem.message}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-secondary">
        <li>The problem leaves the open ones, and is kept, with your name and reason.</li>
        {sets_aside && (
          <li>
            Its {fieldWords(problem.field)} is matched on again. If it now matches another person's record, the pair goes to the Review queue: nothing merges on its
            own.
          </li>
        )}
        <li>If the value changes later, the problem is open again.</li>
      </ul>
      <form id="accept-problem" onSubmit={submit} className="space-y-1.5">
        <label htmlFor="accept-reason" className="text-sm font-medium text-ink">Why is it no problem?</label>
        <textarea
          id="accept-reason"
          value={reason}
          onChange={(e) => { setReason(e.target.value); setMissing(false) }}
          rows={3}
          autoFocus
          placeholder="e.g. Checked with the member: their card says 1BG4TE5MK73"
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
        />
        {missing && <p className="text-xs text-danger-700">Say why: the reason is kept with the decision.</p>}
        {accept.error && <p className="text-xs text-danger-700">{(accept.error as Error).message}</p>}
      </form>
    </Modal>
  )
}

// An acceptance withdrawn: the problem is open again.
export function ReopenProblem({ problem }: { problem: Problem }) {
  const { toast } = useToast()
  const qc = useQueryClient()
  const reopen = useMutation({
    mutationFn: () => api.reopenProblem(problem.id),
    onSuccess: (d) => {
      for (const k of SHOWING) qc.invalidateQueries({ queryKey: k })
      const aside = d.set_aside.length ? `Its ${d.set_aside.map(fieldWords).join(', ')} is set aside again: not matched on.` : undefined
      toast({ title: 'Open again', description: aside })
    },
    onError: (e) => toast({ title: 'Could not reopen it', description: (e as Error).message, variant: 'destructive' }),
  })
  return (
    <Button variant="outline" size="sm" onClick={() => reopen.mutate()} disabled={reopen.isPending}>
      {reopen.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Reopen
    </Button>
  )
}
