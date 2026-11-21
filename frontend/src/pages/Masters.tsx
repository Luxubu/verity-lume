import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { api, type Master } from '../api/client'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page } from '../components/bits'
import { formatDob, place, titleCase } from '../lib/format'

const PAGE = 25
const col = createColumnHelper<Master>()

export default function Masters() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const pageNo = Number(params.get('page') ?? '1')
  const [typed, setTyped] = useState(q)
  const navigate = useNavigate()

  // the search waits until typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      if (typed !== q) setParams(typed ? { q: typed } : {})
    }, 250)
    return () => clearTimeout(t)
  }, [typed, q, setParams])

  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ['masters', q, pageNo],
    queryFn: () => api.masters(q, PAGE, (pageNo - 1) * PAGE),
    placeholderData: keepPreviousData,
  })

  const columns = useMemo(
    () => [
      col.accessor('id', { header: '#', cell: (c) => <span className="font-mono text-xs text-ink-muted">{c.getValue()}</span> }),
      col.accessor('name', { header: 'Name', cell: (c) => <span className="font-medium text-ink">{c.getValue() || 'No name'}</span> }),
      col.accessor('dob', { header: 'Born', cell: (c) => formatDob(c.getValue()) }),
      col.accessor('city_state', { header: 'Lives in', cell: (c) => place(c.getValue()) }),
      col.accessor('address', { header: 'Address', cell: (c) => <span className="text-ink-secondary">{titleCase(c.getValue()) || '—'}</span> }),
      col.accessor('records', {
        header: 'Records',
        cell: (c) => <span className="inline-flex min-w-[1.75rem] justify-center rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold tabular-nums">{c.getValue()}</span>,
      }),
    ],
    [],
  )
  const table = useReactTable({ data: data?.masters ?? [], columns, getCoreRowModel: getCoreRowModel() })
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE))
  const go = (p: number) => setParams({ ...(q ? { q } : {}), page: String(p) })

  return (
    <Page
      title="Master records"
      subtitle="One per person: what most of their records agree on, the most joined first."
      actions={
        <a href={api.exportUrl} download className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-subtle">
          <Download className="h-4 w-4" /> Export CSV
        </a>
      }
    >
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search by name: conor ryan" className="pl-9" autoFocus />
      </div>
      {error ? (
        <Failed error={error} />
      ) : isLoading ? (
        <Loading />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHead>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((h) => (
                    <TableHeader key={h.id} className={h.column.id === 'address' ? 'hidden md:table-cell' : ''}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </TableHeader>
                  ))}
                </TableRow>
              ))}
            </TableHead>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="cursor-pointer" onClick={() => navigate(`/masters/${row.original.id}`)}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className={cell.column.id === 'address' ? 'hidden md:table-cell' : ''}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {table.getRowModel().rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-ink-muted">No one by that name.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-ink-secondary">
            <span>
              {(data?.total ?? 0).toLocaleString()} masters{q && <> matching “{q}”</>}
              {isFetching && <span className="ml-2 text-ink-muted">updating…</span>}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pageNo <= 1} onClick={() => go(pageNo - 1)} aria-label="Previous page">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="tabular-nums">
                {pageNo} / {pages}
              </span>
              <Button variant="outline" size="sm" disabled={pageNo >= pages} onClick={() => go(pageNo + 1)} aria-label="Next page">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </Page>
  )
}
