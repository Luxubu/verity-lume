import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, ShieldAlert, Trash2, X } from 'lucide-react'
import { api, DQ_CHECKS, DQ_FIELDS, DQ_SEVERITIES, type DqRule } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { useToast } from '../components/ui/toast'
import { Failed, Loading, Page } from '../components/bits'
import { useSession } from '../auth'
import { cn } from '../lib/utils'

const SEVERITY_TONE: Record<string, string> = {
  fatal: 'bg-danger-50 text-danger-700 ring-danger-100',
  warn: 'bg-amber-50 text-amber-700 ring-amber-200',
  info: 'bg-slate-50 text-slate-600 ring-slate-200',
}
const SEVERITY_SAYS: Record<string, string> = {
  fatal: 'hold: the record waits in quarantine',
  warn: 'flag: kept and counted, and an id is set aside, matched on by no rule',
  info: 'note: kept, and only noted',
}

function Severity({ s }: { s: string }) {
  return <span className={cn('inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', SEVERITY_TONE[s])}>{s}</span>
}

// each check, what it asks of a value, and what its expression is
const CHECK_WORDS: Record<string, string> = {
  required: 'it is there',
  format: 'it has a shape',
  range: 'a date in a range',
  one_of: 'it is one of a list',
  not_one_of: 'it is none of a list',
}
const EXPR_WORDS: Record<string, string> = {
  format: 'Pattern, a regular expression',
  range: 'Range of dates, as 1900-01-01..today',
  one_of: 'The values it may be, separated by commas; case aside',
  not_one_of: 'The values it must not be, separated by commas; case aside',
}
const EXPR_EXAMPLES: Record<string, string> = {
  format: '^[0-9]{5}$',
  range: '1900-01-01..today',
  one_of: 'MA, NH, VT',
  not_one_of: '123456789, 111111111',
}

const BLANK: DqRule = { code: '', field: 'dob', check: 'required', expr: null, severity: 'warn', source: null, active: true, description: '' }

const select = 'h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300'

function Editor({ start, isNew, onDone }: { start: DqRule; isNew: boolean; onDone: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [r, setR] = useState<DqRule>(start)
  const save = useMutation({
    mutationFn: () => api.saveDqRule({ ...r, expr: r.check === 'required' ? null : r.expr, source: r.source?.trim() ? r.source.trim().toUpperCase() : null }),
    onSuccess: () => {
      toast({ title: `Rule ${r.code} kept` })
      client.invalidateQueries({ queryKey: ['dq-rules'] })
      onDone()
    },
  })
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Code</span>
          <Input value={r.code} disabled={!isNew} onChange={(e) => setR({ ...r, code: e.target.value })} placeholder="person_zip_format" required />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Field</span>
          <select className={select} value={r.field} onChange={(e) => setR({ ...r, field: e.target.value })}>
            {DQ_FIELDS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Check</span>
          <select className={select} value={r.check} onChange={(e) => setR({ ...r, check: e.target.value as DqRule['check'] })}>
            {DQ_CHECKS.map((c) => <option key={c} value={c}>{CHECK_WORDS[c]}</option>)}
          </select>
        </label>
        {r.check !== 'required' && (
          <label className="sm:col-span-2 lg:col-span-3">
            <span className="mb-1 block text-xs font-medium text-ink-secondary">
              {EXPR_WORDS[r.check] ?? ''}
            </span>
            <Input className="font-mono" value={r.expr ?? ''} onChange={(e) => setR({ ...r, expr: e.target.value })} placeholder={EXPR_EXAMPLES[r.check] ?? ''} />
          </label>
        )}
        <label>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">When a record breaks it</span>
          <select className={select} value={r.severity} onChange={(e) => setR({ ...r, severity: e.target.value as DqRule['severity'] })}>
            {DQ_SEVERITIES.map((s) => <option key={s} value={s}>{s} — {SEVERITY_SAYS[s]}</option>)}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">For one source only</span>
          <Input value={r.source ?? ''} onChange={(e) => setR({ ...r, source: e.target.value })} placeholder="every source" />
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm text-ink-secondary">
          <input type="checkbox" checked={r.active} onChange={(e) => setR({ ...r, active: e.target.checked })} /> On
        </label>
        <label className="sm:col-span-2 lg:col-span-3">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">What it says, to whoever reads why a row was held</span>
          <Input value={r.description} onChange={(e) => setR({ ...r, description: e.target.value })} required />
        </label>
      </div>
      {save.error && <Failed error={save.error} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}><X className="h-3.5 w-3.5" /> Cancel</Button>
        <Button type="submit" size="sm" disabled={save.isPending}>Keep the rule</Button>
      </div>
    </form>
  )
}

export default function DataQuality() {
  const { isAdmin } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const [editing, setEditing] = useState<string | null>(null)
  const { data, error, isLoading } = useQuery({ queryKey: ['dq-rules'], queryFn: api.dqRules })
  const remove = useMutation({
    mutationFn: (code: string) => api.removeDqRule(code),
    onSuccess: (_, code) => {
      toast({ title: `Rule ${code} removed` })
      client.invalidateQueries({ queryKey: ['dq-rules'] })
    },
  })
  return (
    <Page
      title="Data quality"
      subtitle="What a batch checks each row for, field by field: a fatal rule holds the row in quarantine; a warning or a note keeps the record, and says so. Verity's own rules to begin with."
      actions={isAdmin && editing !== '' && <Button onClick={() => setEditing('')}><Plus className="h-4 w-4" /> A rule</Button>}
    >
      {editing === '' && (
        <Card><CardHeader><CardTitle>A new rule</CardTitle></CardHeader><CardContent><Editor start={BLANK} isNew onDone={() => setEditing(null)} /></CardContent></Card>
      )}
      {error ? <Failed error={error} /> : isLoading || !data ? <Loading /> : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="min-w-[640px]">
              <TableHead>
                <TableRow>
                  <TableHeader>Rule</TableHeader><TableHeader>Field</TableHeader><TableHeader>Check</TableHeader>
                  <TableHeader>Severity</TableHeader><TableHeader>Source</TableHeader><TableHeader />
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map((r) =>
                  editing === r.code ? (
                    <TableRow key={r.code} className="bg-surface-subtle"><TableCell colSpan={6}><Editor start={r} isNew={false} onDone={() => setEditing(null)} /></TableCell></TableRow>
                  ) : (
                    <TableRow key={r.code} className={cn(!r.active && 'opacity-50')}>
                      <TableCell>
                        <div className="font-mono text-xs font-medium text-ink">{r.code}</div>
                        <div className="text-xs text-ink-secondary">{r.description}{!r.active && ' — off'}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{r.field}</TableCell>
                      <TableCell className="text-xs">
                        {r.check}
                        {r.expr && <div className="max-w-[14rem] break-all font-mono text-[11px] text-ink-muted">{r.expr}</div>}
                      </TableCell>
                      <TableCell><Severity s={r.severity} /></TableCell>
                      <TableCell className="text-xs text-ink-secondary">{r.source ?? 'every'}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {isAdmin && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => setEditing(r.code)} aria-label={`Change ${r.code}`}><Pencil className="h-3.5 w-3.5" /></Button>
                            <Button variant="ghost" size="sm" onClick={() => remove.mutate(r.code)} aria-label={`Remove ${r.code}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ),
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
      <p className="flex items-center gap-2 text-xs text-ink-muted">
        <ShieldAlert className="h-3.5 w-3.5" /> What cannot be read at all — no id, a birth date or a state that is none, a short row — is held by every batch, whatever the rules say.
      </p>
    </Page>
  )
}
