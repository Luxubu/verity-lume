import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, Search, UserPlus } from 'lucide-react'
import { api, type MatchResult, type NewRecord } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { useToast } from '../components/ui/toast'
import { Failed, MasterLink, Page, RuleChip, ScoreBar, SourceChip } from '../components/bits'
import { useSession } from '../auth'

const FIELDS: { key: keyof NewRecord; label: string; placeholder: string; wide?: boolean }[] = [
  { key: 'first_name', label: 'First name', placeholder: 'Conor' },
  { key: 'last_name', label: 'Last name', placeholder: 'Ryan' },
  { key: 'dob', label: 'Born', placeholder: '1954-10-04 or 10/04/1954' },
  { key: 'ssn', label: 'SSN', placeholder: '123-45-6789 (hashed, never kept)' },
  { key: 'addr_line1', label: 'Address', placeholder: '428 Bethel Manor', wide: true },
  { key: 'city', label: 'City', placeholder: 'Bins ville' },
  { key: 'state', label: 'State', placeholder: 'MA or Massachusetts' },
  { key: 'zip', label: 'ZIP', placeholder: '50373' },
  { key: 'mbi', label: 'MBI', placeholder: '1EG4-TE5-MK73' },
  { key: 'hicn', label: 'HICN', placeholder: '123456789A' },
  { key: 'carrier', label: 'Carrier', placeholder: 'AETNA' },
  { key: 'account', label: 'Account', placeholder: 'ACC-10' },
  { key: 'group', label: 'Group', placeholder: 'GRP-7' },
  { key: 'member_id', label: 'Member id', placeholder: 'M-0001' },
]

const EXAMPLE: NewRecord = { first_name: 'CONOR', last_name: 'Ryan', dob: '10/04/1954', addr_line1: '428 Bethel Manr', city: 'Bins ville', state: 'Massachusetts', zip: '50373-0001' }

function Fields({ value, onChange, withId }: { value: NewRecord; onChange: (v: NewRecord) => void; withId: boolean }) {
  const all = withId ? [{ key: 'source_object_id' as const, label: 'Record id', placeholder: 'PORTAL-0001', wide: true }, ...FIELDS] : FIELDS
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {all.map((f) => (
        <label key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">{f.label}</span>
          <Input value={value[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => onChange({ ...value, [f.key]: e.target.value })} />
        </label>
      ))}
    </div>
  )
}

function Candidates({ result }: { result: MatchResult }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Who it may be</CardTitle>
        <span className="text-xs text-ink-muted">
          {result.block_keys} block keys · {result.candidates} records share one
        </span>
      </CardHeader>
      {result.best.length === 0 ? (
        <CardContent className="text-sm text-ink-muted">No record shares a key with it: it would be a master of its own.</CardContent>
      ) : (
        <ul className="divide-y divide-border">
          {result.best.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-6 py-3 text-sm">
              <SourceChip source={c.id.split('-')[0]} />
              <span className="font-mono text-xs text-ink-muted">{c.id.split('-').slice(1).join('-')}</span>
              <span className="text-xs text-ink-muted">master <MasterLink id={c.master} /></span>
              <span className="ml-auto flex flex-wrap items-center gap-3">
                <RuleChip code={c.rule} />
                <ScoreBar score={c.score} />
                <span className={c.auto_merge ? 'text-xs font-semibold text-emerald-700' : c.matched ? 'text-xs font-semibold text-amber-700' : 'text-xs text-ink-muted'}>
                  {c.auto_merge ? 'merges' : c.matched ? 'for a steward' : 'no match'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function MatchPage() {
  const [value, setValue] = useState<NewRecord>(EXAMPLE)
  const match = useMutation({ mutationFn: api.match })
  return (
    <Page title="Match a record" subtitle="Scores a record against the ones it shares a block key with, under Verity's rules. Nothing is kept.">
      <Card>
        <CardContent>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); match.mutate(value) }}>
            <Fields value={value} onChange={setValue} withId={false} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setValue({})}>Clear</Button>
              <Button type="submit" disabled={match.isPending}><Search className="w-4 h-4" /> Match</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {match.error && <Failed error={match.error} />}
      {match.data && <Candidates result={match.data} />}
    </Page>
  )
}

export function AddPage() {
  const { mayDecide } = useSession()
  const [value, setValue] = useState<NewRecord>({ source_object_id: '', ...EXAMPLE })
  const client = useQueryClient()
  const { toast } = useToast()
  const add = useMutation({
    mutationFn: api.add,
    onSuccess: (a) => {
      toast({ title: `Kept ${a.id}`, description: a.how })
      client.invalidateQueries()
    },
  })
  return (
    <Page title="Add a record" subtitle="A record as a source sends it: kept, then merged into a master if a rule may merge it, or a master of its own.">
      <Card>
        <CardContent>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); add.mutate(value) }}>
            <Fields value={value} onChange={setValue} withId />
            <div className="flex justify-end">
              {mayDecide ? (
                <Button type="submit" disabled={add.isPending}><UserPlus className="w-4 h-4" /> Add</Button>
              ) : (
                <span className="text-sm text-ink-muted">A viewer reads; a steward adds records.</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      {add.error && <Failed error={add.error} />}
      {add.data && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              <span className="font-semibold">{add.data.id}</span>: {add.data.how}.
            </span>
            <Link to={`/masters/${add.data.master}`} className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline">
              Its master <ArrowRight className="w-4 h-4" />
            </Link>
          </CardContent>
        </Card>
      )}
    </Page>
  )
}
