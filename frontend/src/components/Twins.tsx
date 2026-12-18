import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UsersRound } from 'lucide-react'
import { api, type Twin, type TwinVerdict } from '../api/client'
import { useSession } from '../auth'
import { Button } from './ui/button'
import { useToast } from './ui/toast'
import { formatDob, fullName } from '../lib/format'
import { cn } from '../lib/utils'

// Other people who look like this person's twin: one birth date and last
// name, a home, phone, email or plan account in common, and two first
// names. Matching never joins them; this only tells a steward, who can say
// whether they are twins, so no one checks the pair again.
export function TwinsNote({ master }: { master: number }) {
  const { data } = useQuery({ queryKey: ['twins', master], queryFn: () => api.twins(master) })
  const twins = data?.twins ?? []
  if (twins.length === 0) return null
  return (
    <div className="space-y-2">
      {twins.map((t) => <TwinRow key={t.master} master={master} t={t} />)}
    </div>
  )
}

function TwinRow({ master, t }: { master: number; t: Twin }) {
  const { mayDecide } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const say = useMutation({
    mutationFn: (v: TwinVerdict) => api.sayTwins(master, t.master, v, ''),
    onSuccess: (_, v) => {
      toast({ title: v === 'twins' ? 'Marked as twins' : 'Marked as not twins', description: `${fullName(t.first_name, t.last_name)} #${t.master}` })
      client.invalidateQueries()
    },
    onError: (e) => toast({ title: 'Not saved', description: e instanceof Error ? e.message : String(e), variant: 'destructive' }),
  })
  const name = (
    <Link to={`/masters/${t.master}`} className="font-medium text-brand-700 hover:underline">
      {fullName(t.first_name, t.last_name)} #{t.master}
    </Link>
  )
  const decided = t.verdict !== null
  return (
    <div
      className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-sm',
        t.verdict === 'not twins' ? 'border-border bg-surface-subtle' : 'border-violet-200 bg-violet-50/70')}
    >
      <UsersRound className={cn('h-5 w-5 shrink-0', t.verdict === 'not twins' ? 'text-ink-muted' : 'text-violet-600')} />
      <div className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] sm:basis-auto">
        <p className="text-ink">
          {t.verdict === 'twins' ? <>Twin of {name}</> : t.verdict === 'not twins' ? <>Not a twin of {name}</> : <>May have a twin: {name}</>}
          {t.dob && <span className="text-ink-muted"> · born {formatDob(t.dob)}</span>}
        </p>
        <p className="text-xs text-ink-secondary">
          {decided ? `${t.verdict === 'twins' ? 'Confirmed' : 'Said'} by ${t.by ?? 'a steward'}${t.note ? `: ${t.note}` : ''}` : `${t.why}. Matching never joins them; check before any merge.`}
        </p>
      </div>
      {mayDecide && (
        <div className="ml-9 flex gap-2 sm:ml-0">
          {t.verdict !== 'twins' && (
            <Button size="sm" variant="outline" disabled={say.isPending} onClick={() => say.mutate('twins')}>Twins</Button>
          )}
          {t.verdict !== 'not twins' && (
            <Button size="sm" variant="ghost" disabled={say.isPending} onClick={() => say.mutate('not twins')}>Not twins</Button>
          )}
        </div>
      )}
    </div>
  )
}
