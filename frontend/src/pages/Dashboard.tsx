import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Database, Gauge, GitMerge, History, Sparkles } from 'lucide-react'
import { api, type Count } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Failed, Loading, Page, RuleChip, SourceChip, Stat } from '../components/bits'
import RecentChanges from '../components/RecentChanges'
import { share } from './Quality'

function Bars({ items, render }: { items: Count[]; render: (name: string) => React.ReactNode }) {
  const top = Math.max(1, ...items.map((i) => i.count))
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.name} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{render(i.name)}</span>
            <span className="tabular-nums text-ink-secondary">{i.count.toLocaleString()}</span>
          </div>
          <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(i.count / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

// How clean the records are, on one line, to the quality overview.
function QualityStrip() {
  const { data } = useQuery({ queryKey: ['quality-summary', ''], queryFn: () => api.qualitySummary('') })
  const t = data?.tiles
  if (!t || (t.records === 0 && t.held === 0)) return null
  const good = t.records === 0 || t.clean / t.records >= 0.95
  return (
    <Link to="/quality" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-surface px-5 py-4 text-sm shadow-card transition-colors hover:border-brand-300">
      <span className="flex items-center gap-2 font-semibold text-ink">
        <Gauge className="h-4 w-4 text-brand-600" /> Data quality
      </span>
      <span className="flex min-w-40 flex-1 items-center gap-3">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
          <span className={`block h-full rounded-full ${good ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${t.records ? (t.clean / t.records) * 100 : 0}%` }} />
        </span>
        <span className="whitespace-nowrap tabular-nums text-ink">{share(t.clean, t.records)} clean</span>
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
        {t.held > 0 && <span className="font-medium text-danger-700">{t.held.toLocaleString()} held</span>}
        <span>{t.flagged.toLocaleString()} flagged</span>
        <span>{t.fixed.toLocaleString()} fixed automatically</span>
      </span>
      <ArrowRight className="h-4 w-4 flex-shrink-0 text-ink-muted" />
    </Link>
  )
}

export default function Dashboard() {
  const { data, error, isLoading } = useQuery({ queryKey: ['summary'], queryFn: api.summary })
  if (isLoading) return <Loading />
  if (error || !data) return <Page title="Dashboard"><Failed error={error} /></Page>

  const joined = data.records - data.masters
  const sizes = data.by_size.map((s) => ({ name: `${s.size} record${s.size === 1 ? '' : 's'}`, count: s.count }))

  return (
    <Page title="Dashboard" subtitle="Records from every source, joined into one master record per person.">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Source records" value={data.records.toLocaleString()} hint={`from ${data.by_source.length} sources`} icon={<Database className="w-5 h-5" />} />
        <Stat label="Master records" value={data.masters.toLocaleString()} hint={`${joined.toLocaleString()} records joined into others`} icon={<Sparkles className="w-5 h-5" />} tone="emerald" />
        <Stat label="Waiting for a steward" value={data.open_reviews.toLocaleString()} hint="pairs a rule finds alike" icon={<GitMerge className="w-5 h-5" />} tone="amber" />
        <Stat label="Decided" value={data.decided.toLocaleString()} hint="by a steward" icon={<History className="w-5 h-5" />} tone="slate" />
      </div>

      {data.open_reviews > 0 && (
        <Link to="/reviews" className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 hover:bg-amber-100 transition-colors">
          <span>
            <span className="font-semibold">{data.open_reviews} pairs</span> are alike enough for a rule, but not to merge alone. A steward decides.
          </span>
          <ArrowRight className="w-4 h-4 flex-shrink-0" />
        </Link>
      )}

      <QualityStrip />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Records by source</CardTitle></CardHeader>
          <CardContent><Bars items={data.by_source} render={(n) => <SourceChip source={n} />} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>How records were joined</CardTitle></CardHeader>
          <CardContent>
            <Bars items={data.by_rule} render={(n) => (n.startsWith('SOW_') ? <RuleChip code={n} /> : n.startsWith('a steward') ? <span className="text-ink-secondary">By a steward</span> : <span className="text-ink-secondary">First of its master</span>)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Masters by size</CardTitle></CardHeader>
          <CardContent><Bars items={sizes} render={(n) => <span className="text-ink-secondary">{n}</span>} /></CardContent>
        </Card>
      </div>

      <RecentChanges />
    </Page>
  )
}
