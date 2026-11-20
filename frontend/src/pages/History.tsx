import { useQuery } from '@tanstack/react-query'
import { Check, Split } from 'lucide-react'
import { api } from '../api/client'
import { Card } from '../components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { Failed, Loading, Page, RuleChip, ScoreBar, SourceChip } from '../components/bits'

function RecordId({ id }: { id: string }) {
  const [source, ...rest] = id.split('-')
  return (
    <span className="inline-flex items-center gap-1.5">
      <SourceChip source={source} />
      <span className="font-mono text-[11px] text-ink-muted">{rest.join('-')}</span>
    </span>
  )
}

export default function History() {
  const { data, error, isLoading } = useQuery({ queryKey: ['history'], queryFn: () => api.history(100) })
  return (
    <Page title="Decisions" subtitle="What stewards decided, the latest first.">
      {error ? (
        <Failed error={error} />
      ) : isLoading ? (
        <Loading />
      ) : !data || data.length === 0 ? (
        <Card className="py-16 text-center text-sm text-ink-muted">No decisions yet: the review queue has them all.</Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Decided</TableHeader>
                <TableHeader>Decision</TableHeader>
                <TableHeader>Rule</TableHeader>
                <TableHeader className="hidden md:table-cell">Score</TableHeader>
                <TableHeader>Records</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-nowrap text-ink-secondary">{new Date(d.at_ms).toLocaleString()}</TableCell>
                  <TableCell>
                    {d.state === 'merged' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><Check className="w-3 h-3" /> Merged</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"><Split className="w-3 h-3" /> Kept apart</span>
                    )}
                  </TableCell>
                  <TableCell><RuleChip code={d.rule} /></TableCell>
                  <TableCell className="hidden md:table-cell"><ScoreBar score={d.score} /></TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1"><RecordId id={d.a} /><RecordId id={d.b} /></div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </Page>
  )
}
