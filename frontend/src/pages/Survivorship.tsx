import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, Scale } from 'lucide-react'
import { api, TRUST_FIELDS, type Policy, type Strategy, type TrustField } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { useToast } from '../components/ui/toast'
import { Failed, Loading, Page, SourceChip } from '../components/bits'
import { useSession } from '../auth'

const FIELD_LABELS: Record<TrustField, string> = { name: 'Name', dob: 'Born', address: 'Address' }
const FIELD_NOTES: Record<TrustField, string> = {
  name: 'first and last, taken together from one record',
  dob: 'the date of birth',
  address: 'street, city and ZIP, taken together from one record',
}

// a rank as typed: a whole number of 1 or more, or nothing
function rankOf(text: string): number | null {
  const n = Number(text)
  return text.trim() !== '' && Number.isInteger(n) ? n : null
}

function Editor({ start, sources }: { start: Policy; sources: string[] }) {
  const { isAdmin } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const [ranks, setRanks] = useState<Record<string, string>>({})
  const [strategy, setStrategy] = useState<Record<TrustField, Strategy>>({ name: start.name, dob: start.dob, address: start.address })
  const [over, setOver] = useState<Record<string, string>>({})
  useEffect(() => {
    setRanks(Object.fromEntries(Object.entries(start.ranks).map(([k, v]) => [k, String(v)])))
    setOver(Object.fromEntries(start.overrides.map((o) => [`${o.field}|${o.source}`, String(o.rank)])))
    setStrategy({ name: start.name, dob: start.dob, address: start.address })
  }, [start])

  const policy = (): Policy => ({
    ranks: Object.fromEntries(Object.entries(ranks).flatMap(([k, v]) => (rankOf(v) === null ? [] : [[k, rankOf(v) as number]]))),
    name: strategy.name,
    dob: strategy.dob,
    address: strategy.address,
    overrides: Object.entries(over).flatMap(([k, v]) => {
      const [field, source] = k.split('|') as [TrustField, string]
      const r = rankOf(v)
      return r === null || strategy[field] !== 'most_trusted' ? [] : [{ field, source, rank: r }]
    }),
  })
  const save = useMutation({
    mutationFn: () => api.setSurvivorship(policy()),
    onSuccess: (r) => {
      toast({ title: 'Saved', description: `${r.changed.toLocaleString()} master record${r.changed === 1 ? '' : 's'} changed` })
      client.invalidateQueries()
    },
  })

  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <Card>
        <CardHeader><CardTitle>Sources</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-ink-secondary">Each source's rank: 1 is the most trusted. A source with none comes after every ranked one.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sources.map((s) => (
              <label key={s} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <SourceChip source={s} />
                <Input
                  className="w-20 text-right"
                  inputMode="numeric"
                  value={ranks[s] ?? ''}
                  placeholder="—"
                  disabled={!isAdmin}
                  aria-label={`${s}'s rank`}
                  onChange={(e) => setRanks({ ...ranks, [s]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {TRUST_FIELDS.map((f) => (
          <Card key={f}>
            <CardHeader><CardTitle>{FIELD_LABELS[f]}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-ink-muted">{FIELD_NOTES[f]}</p>
              <select
                value={strategy[f]}
                disabled={!isAdmin}
                onChange={(e) => setStrategy({ ...strategy, [f]: e.target.value as Strategy })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
                aria-label={`How ${FIELD_LABELS[f]} is chosen`}
              >
                <option value="most_common">What most records say</option>
                <option value="most_trusted">What the most trusted source says</option>
              </select>
              {strategy[f] === 'most_trusted' && (
                <div className="space-y-2">
                  <p className="text-xs text-ink-secondary">A rank for this field alone, in place of the source's; blank keeps its own.</p>
                  {sources.map((s) => (
                    <label key={s} className="flex items-center justify-between gap-3">
                      <SourceChip source={s} />
                      <Input
                        className="w-20 text-right"
                        inputMode="numeric"
                        value={over[`${f}|${s}`] ?? ''}
                        placeholder={ranks[s] || '—'}
                        disabled={!isAdmin}
                        aria-label={`${s}'s rank for ${FIELD_LABELS[f]}`}
                        onChange={(e) => setOver({ ...over, [`${f}|${s}`]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {save.error && <Failed error={save.error} />}
      {isAdmin && (
        <div className="flex justify-end">
          <Button type="submit" disabled={save.isPending}><Save className="h-4 w-4" /> Save, and make every master's record again</Button>
        </div>
      )}
    </form>
  )
}

export default function Survivorship() {
  const { data, error, isLoading } = useQuery({ queryKey: ['survivorship'], queryFn: api.survivorship })
  return (
    <Page
      title="Survivorship"
      subtitle="Which value a master's record keeps where its records disagree: what most of them say, or what the most trusted source says, field by field."
      actions={<Scale className="h-5 w-5 text-ink-muted" />}
    >
      {error ? <Failed error={error} /> : isLoading || !data ? <Loading /> : <Editor start={data.policy} sources={data.sources} />}
    </Page>
  )
}
