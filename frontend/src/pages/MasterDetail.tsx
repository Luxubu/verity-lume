import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, MapPin, ShieldCheck, ShieldOff } from 'lucide-react'
import { api, type Person } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page, RuleChip, SourceChip } from '../components/bits'
import { formatDob, fullName, place, titleCase } from '../lib/format'
import { cn } from '../lib/utils'

const FIELDS: { key: keyof Person; label: string; show: (v: string | null) => string }[] = [
  { key: 'first_name', label: 'First name', show: (v) => titleCase(v) || '—' },
  { key: 'last_name', label: 'Last name', show: (v) => titleCase(v) || '—' },
  { key: 'dob', label: 'Born', show: formatDob },
  { key: 'address', label: 'Address', show: (v) => titleCase(v) || '—' },
  { key: 'city_state', label: 'City', show: place },
  { key: 'zip', label: 'ZIP', show: (v) => v ?? '—' },
]

export default function MasterDetail() {
  const id = Number(useParams().id)
  const { data, error, isLoading } = useQuery({ queryKey: ['master', id], queryFn: () => api.master(id), enabled: Number.isFinite(id) })
  if (isLoading) return <Loading />
  if (error || !data) return <Page title={`Master #${id}`}><Failed error={error ?? 'No such master'} /></Page>

  const { master, records } = data
  const people = records.map((r) => r.record)
  // field by field, what most of its records say — as the golden record is
  // chosen — and how many say it
  const agreement = FIELDS.map((f) => {
    const values = people.map((p) => p[f.key] as string | null)
    const counts = new Map<string, number>()
    for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1)
    let value: string | null = null
    let agree = 0
    for (const v of values) {
      if (v && (counts.get(v) ?? 0) > agree) {
        value = v
        agree = counts.get(v) ?? 0
      }
    }
    return { ...f, value, agree }
  })

  return (
    <Page title={master.name || 'No name'} subtitle={`Master record #${master.id}, joined from ${master.records} record${master.records === 1 ? '' : 's'}.`}>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>The master record</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <MapPin className="w-4 h-4 text-ink-muted" /> {titleCase(master.address) || 'No address'}, {place(master.city_state)} {master.zip ?? ''}
            </div>
            <dl className="divide-y divide-border rounded-lg border border-border">
              {agreement.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <dt className="text-ink-muted">{f.label}</dt>
                  <dd className="flex items-center gap-2 text-right font-medium text-ink">
                    {f.show(f.value)}
                    <span className={cn('rounded-full px-1.5 text-[10px] font-semibold tabular-nums', f.agree === people.length ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                      {f.agree}/{people.length}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-ink-muted">Each field shows what most of its records say, and how many say it.</p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader><CardTitle>Its records</CardTitle></CardHeader>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Source</TableHeader>
                <TableHeader>Name</TableHeader>
                <TableHeader>Born</TableHeader>
                <TableHeader className="hidden md:table-cell">Address</TableHeader>
                <TableHeader>SSN</TableHeader>
                <TableHeader>Joined by</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {records.map(({ record: r, joined_by }) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <SourceChip source={r.source} />
                      <span className="font-mono text-[10px] text-ink-muted">{r.id.split('-').slice(1).join('-')}</span>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium text-ink">{fullName(r.first_name, r.last_name)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDob(r.dob)}</TableCell>
                  <TableCell className="hidden md:table-cell text-ink-secondary">{titleCase(r.address) || '—'}</TableCell>
                  <TableCell>
                    {r.has_ssn ? <ShieldCheck className="w-4 h-4 text-emerald-600" aria-label="SSN on file" /> : <ShieldOff className="w-4 h-4 text-ink-disabled" aria-label="No SSN" />}
                  </TableCell>
                  <TableCell>
                    {joined_by?.startsWith('SOW_') ? (
                      <RuleChip code={joined_by} />
                    ) : joined_by ? (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-secondary"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {joined_by}</span>
                    ) : (
                      <span className="text-xs text-ink-muted">first</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </Page>
  )
}
