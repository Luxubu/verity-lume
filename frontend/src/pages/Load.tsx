import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, FileUp, Loader2, Upload as UploadIcon } from 'lucide-react'
import { api, FIELDS, type Field, type Mapping, type Upload } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Page } from '../components/bits'
import { useSession } from '../auth'
import { cn } from '../lib/utils'

const LABELS: Record<Field, string> = {
  source_object_id: 'Record id',
  first_name: 'First name',
  last_name: 'Last name',
  dob: 'Born',
  ssn: 'SSN (hashed, never kept)',
  addr_line1: 'Address',
  city: 'City',
  state: 'State',
  zip: 'ZIP',
  mbi: 'MBI (Medicare)',
  hicn: 'HICN (Medicare, before the MBI)',
  carrier: 'Carrier',
  account: 'Account',
  group: 'Group',
  member_id: 'Member id',
  phone: 'Phone',
  email: 'Email',
  language: 'Preferred language',
}

// a source's name from a file's: `hospital-2026.csv` -> HOSPITAL_2026
function sourceFrom(fileName: string): string {
  return fileName.replace(/\.[^.]*$/, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16)
}

function Choose({ onDone }: { onDone: (u: Upload) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const send = useMutation({ mutationFn: api.upload, onSuccess: onDone })
  const take = (files: FileList | null) => {
    const f = files?.[0]
    if (f) send.mutate(f)
  }
  return (
    <Card>
      <CardContent>
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors',
            over ? 'border-brand-400 bg-brand-50' : 'border-border hover:border-brand-300 hover:bg-surface-subtle',
          )}
        >
          {send.isPending ? <Loader2 className="h-8 w-8 animate-spin text-brand-500" /> : <FileUp className="h-8 w-8 text-brand-500" />}
          <span className="text-sm font-medium text-ink">{send.isPending ? 'Uploading…' : 'Drop a CSV file here, or choose one'}</span>
          <span className="text-xs text-ink-muted">A header row, then one record a row. Up to 200 MB; it is read a row at a time.</span>
        </button>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => take(e.target.files)} />
        {send.error && <div className="mt-4"><Failed error={send.error} /></div>}
      </CardContent>
    </Card>
  )
}

function MapColumns({ upload, onBack }: { upload: Upload; onBack: () => void }) {
  const navigate = useNavigate()
  const [mapping, setMapping] = useState<Mapping>(upload.mapping)
  const [source, setSource] = useState(sourceFrom(upload.file_name))
  const [updates, setUpdates] = useState(false)
  const start = useMutation({
    mutationFn: () => api.startBatch(upload.upload, source, mapping, updates),
    onSuccess: (b) => navigate(`/batches/${b.id}`),
  })
  const used = new Set(Object.values(mapping).filter(Boolean))
  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{upload.file_name}</CardTitle>
          <span className="text-xs text-ink-muted">{upload.columns.length} columns · the first {upload.preview.length} rows</span>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow>{upload.columns.map((c) => <TableHeader key={c} className={cn('whitespace-nowrap', used.has(c) ? 'text-brand-700' : '')}>{c}</TableHeader>)}</TableRow>
            </TableHead>
            <TableBody>
              {upload.preview.map((row, i) => (
                <TableRow key={i}>{upload.columns.map((c, j) => <TableCell key={c} className="whitespace-nowrap text-ink-secondary">{c.toLowerCase().includes('ssn') ? '•••' : row[j] ?? ''}</TableCell>)}</TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
      <Card>
        <CardHeader><CardTitle>Which column is which</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); start.mutate() }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((f) => (
                <label key={f}>
                  <span className="mb-1.5 block text-xs font-medium text-ink-secondary">{LABELS[f]}</span>
                  <select
                    value={mapping[f] ?? ''}
                    onChange={(e) => setMapping({ ...mapping, [f]: e.target.value || null })}
                    className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
                  >
                    <option value="">{f === 'source_object_id' ? '— none: made from the line —' : '— not in this file —'}</option>
                    {upload.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              ))}
              <label>
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Source, as record ids begin</span>
                <Input value={source} onChange={(e) => setSource(e.target.value.toUpperCase())} placeholder="PORTAL" required />
              </label>
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <input type="checkbox" checked={updates} onChange={(e) => setUpdates(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
              <span>
                <span className="font-medium text-ink">Update records already loaded</span>
                <span className="block text-xs text-ink-secondary">
                  For a file of corrections from the source. A row whose record id is loaded already corrects that record: the old values are kept, its problems are
                  checked again, and a new match goes to the Review queue. Rows with the values a record already has count as unchanged. Left off, such a row waits in
                  quarantine as a record sent twice.
                </span>
              </span>
            </label>
            {start.error && <Failed error={start.error} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onBack}>Another file</Button>
              <Button type="submit" disabled={start.isPending}>
                {start.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Read it
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  )
}

export default function Load() {
  const { mayDecide } = useSession()
  const [upload, setUpload] = useState<Upload | null>(null)
  return (
    <Page
      title="Load a file"
      subtitle="Records as a source sends them, a CSV file: each row checked, then kept, scored and merged as any record is. Rows that fail a check wait in quarantine."
    >
      {!mayDecide ? (
        <Card><CardContent className="flex items-center gap-3 text-sm text-ink-muted"><UploadIcon className="h-4 w-4" /> A viewer reads; a steward loads files.</CardContent></Card>
      ) : upload ? (
        <MapColumns upload={upload} onBack={() => setUpload(null)} />
      ) : (
        <Choose onDone={setUpload} />
      )}
    </Page>
  )
}
