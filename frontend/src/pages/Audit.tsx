import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { api, type AuditRow } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Badge } from '../components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page } from '../components/bits'
import { useSession } from '../auth'

const PAGE = 100

// how a request was answered: done, refused, or failed
function StatusChip({ status }: { status: number }) {
  const variant = status < 300 ? 'success' : status < 400 ? 'secondary' : status < 500 ? 'warning' : 'error'
  return <Badge variant={variant} className="font-mono">{status}</Badge>
}

const HOW: Record<string, string> = {
  session: 'Signed in',
  key: 'API key',
  ticket: 'Event ticket',
  'sign-in': 'Sign-in',
}

// The web app's page for what an API path names, where it has one.
function pageFor(path: string): string | null {
  const m = path.match(/^\/api\/(masters|batches)\/(\d+)/)
  return m ? `/${m[1]}/${m[2]}` : null
}

function Asked({ row }: { row: AuditRow }) {
  const page = pageFor(row.path)
  const text = (
    <>
      <span className="font-semibold text-ink-secondary">{row.method}</span> {row.path}
      {row.query && <span className="text-ink-muted">?{row.query}</span>}
    </>
  )
  return (
    <span className="break-all font-mono text-xs">
      {page ? <Link to={page} className="hover:text-brand-700 hover:underline">{text}</Link> : text}
    </span>
  )
}

const SUBTITLE = 'Who asked for what: every request by someone signed in, and every try at signing in, the latest first. A row is written before its answer is sent, and is never changed or removed.'

export default function Audit() {
  const { user: me } = useSession()
  if (me.role !== 'admin') {
    return (
      <Page title="Audit" subtitle={SUBTITLE}>
        <Card className="py-16 text-center text-sm text-ink-muted">Only an admin reads the audit; you are a {me.role}.</Card>
      </Page>
    )
  }
  return <AuditRows />
}

function AuditRows() {
  const [params, setParams] = useSearchParams()
  const user = params.get('user') ?? ''
  const [typed, setTyped] = useState(user)
  // each page's `before`: the newest page is 0, an older one the last row seen
  const [pages, setPages] = useState<number[]>([0])
  const before = pages[pages.length - 1]

  useEffect(() => {
    setTyped(user)
    setPages([0])
  }, [user])

  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['audit', user, before],
    queryFn: () => api.audit(user, before, PAGE),
    placeholderData: keepPreviousData,
  })

  const show = (name: string) => setParams(name ? { user: name } : {})

  return (
    <Page
      title="Audit"
      subtitle={SUBTITLE}
    >
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); show(typed.trim()) }}>
        <label className="min-w-[14rem] flex-1 sm:max-w-sm">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">User, or the name tried at signing in</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="everyone" autoComplete="off" />
        </label>
        <Button type="submit" variant="outline"><Search className="h-4 w-4" /> Show</Button>
        {user && <Button type="button" variant="ghost" onClick={() => show('')}><X className="h-4 w-4" /> Everyone</Button>}
      </form>
      {error ? <Failed error={error} /> : isLoading ? <Loading /> : !data?.length ? (
        <Card className="py-16 text-center text-sm text-ink-muted">
          {pages.length > 1 ? 'Nothing older.' : user ? `Nothing asked by ${user}.` : 'Nothing asked yet.'}
        </Card>
      ) : (
        <Card className={isFetching ? 'overflow-hidden opacity-70 transition-opacity' : 'overflow-hidden'}>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>When</TableHeader>
                <TableHeader>Who</TableHeader>
                <TableHeader className="hidden md:table-cell">How</TableHeader>
                <TableHeader className="hidden lg:table-cell">From</TableHeader>
                <TableHeader>Asked for</TableHeader>
                <TableHeader className="text-right">Answer</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-xs text-ink-secondary">{new Date(r.at_ms).toLocaleString()}</TableCell>
                  <TableCell>
                    <button type="button" className="font-medium text-ink hover:text-brand-700 hover:underline" onClick={() => show(r.username)} title={`Only ${r.username}'s`}>
                      {r.username}
                    </button>
                    {r.user_id === null && <span className="ml-1.5 text-[11px] text-ink-muted">not signed in</span>}
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><Badge variant="outline">{HOW[r.how] ?? r.how}</Badge></TableCell>
                  <TableCell className="hidden lg:table-cell font-mono text-xs text-ink-secondary">{r.address ?? '—'}</TableCell>
                  <TableCell><Asked row={r} /></TableCell>
                  <TableCell className="text-right"><StatusChip status={r.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-ink-muted">{data?.length ? `${data.length} row${data.length === 1 ? '' : 's'}${pages.length > 1 ? `, page ${pages.length}` : ''}` : ''}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={pages.length === 1} onClick={() => setPages(pages.slice(0, -1))}>
            <ChevronLeft className="h-3.5 w-3.5" /> Newer
          </Button>
          <Button variant="outline" size="sm" disabled={!data || data.length < PAGE} onClick={() => data && setPages([...pages, data[data.length - 1].id])}>
            Older <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Page>
  )
}
