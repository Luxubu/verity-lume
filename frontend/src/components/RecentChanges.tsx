import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity } from 'lucide-react'
import { api, CHANGE_KINDS, type Change } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Failed, Loading } from './bits'
import { cn } from '../lib/utils'

const SHOWN = 12

function MasterLink({ id }: { id: unknown }) {
  return typeof id === 'number' ? <Link className="font-medium text-brand-700 hover:underline" to={`/masters/${id}`}>master {id}</Link> : <span>a master</span>
}

// what a change says, in a line
function said(c: Change): React.ReactNode {
  const p = c.payload
  switch (c.kind) {
    case 'record.added':
      return p.kind === 'merged'
        ? <><span className="font-mono text-xs">{String(p.record)}</span> joined <MasterLink id={p.master} /> by {String(p.rule)}</>
        : <><span className="font-mono text-xs">{String(p.record)}</span> is <MasterLink id={p.master} />{p.kind === 'review' ? ', for a steward to compare' : ', a master of its own'}</>
    case 'masters.merged':
      return <>Master {String(p.gone)} merged into <MasterLink id={p.kept} /> by {String(p.by)}</>
    case 'merge.undone':
      return <>{String(p.by)} undid a joining: <MasterLink id={p.master} /> apart from master {String(p.from)}</>
    case 'review.kept_apart':
      return <>Review {String(p.review)} kept apart by {String(p.by)}</>
    case 'batch.finished':
      return p.state === 'done'
        ? <><Link className="font-medium text-brand-700 hover:underline" to={`/batches/${p.batch}`}>Batch {String(p.batch)}</Link> from {String(p.source)} read: {String(p.rows)} rows, {String(p.merged)} merged, {String(p.quarantined)} kept out</>
        : <>Batch {String(p.batch)} from {String(p.source)} failed: {String(p.why)}</>
    case 'records.loaded':
      return <>{Number(p.records).toLocaleString()} records loaded afresh, as {Number(p.masters).toLocaleString()} masters</>
    case 'masters.regilded':
      return <>A new survivorship policy: {String(p.changed)} master records made again</>
    default:
      return c.kind
  }
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return new Date(ms).toLocaleDateString()
}

// The latest changes, and each new one as it happens: the API's event
// stream, which the browser reconnects to by itself, from where it was.
export default function RecentChanges() {
  const client = useQueryClient()
  const { data, error, isLoading } = useQuery({ queryKey: ['changes'], queryFn: () => api.latestChanges(SHOWN), staleTime: Infinity })
  const [live, setLive] = useState<Change[]>([])
  const [open, setOpen] = useState(false)
  const newest = data?.newest

  useEffect(() => {
    if (newest === undefined) return
    const source = new EventSource(`/api/events?after=${newest}`)
    const heard = (e: MessageEvent) => {
      const c = JSON.parse(e.data) as Change
      setLive((cs) => (cs.some((x) => x.id === c.id) ? cs : [c, ...cs].slice(0, SHOWN)))
      // what the dashboard counts has changed with it
      client.invalidateQueries({ queryKey: ['summary'] })
    }
    for (const k of CHANGE_KINDS) source.addEventListener(k, heard)
    source.onopen = () => setOpen(true)
    source.onerror = () => setOpen(false)
    return () => source.close()
  }, [newest, client])

  const shown = [...live, ...[...(data?.events ?? [])].reverse()].filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i).slice(0, SHOWN)
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Recent changes</CardTitle>
        <span className="flex items-center gap-1.5 text-xs text-ink-muted" title={open ? 'each change shown as it happens' : 'reconnecting'}>
          <span className={cn('h-2 w-2 rounded-full', open ? 'bg-emerald-500' : 'bg-slate-300')} />
          {open ? 'live' : 'connecting'}
        </span>
      </CardHeader>
      <CardContent>
        {error ? <Failed error={error} /> : isLoading ? <Loading /> : shown.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing has changed yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((c) => (
              <li key={c.id} className="flex items-start gap-3 py-2.5 text-sm">
                <Activity className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1 text-ink-secondary">{said(c)}</span>
                <span className="whitespace-nowrap text-xs text-ink-muted">{ago(c.at_ms)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
