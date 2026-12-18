import { ArrowRight, Check } from 'lucide-react'
import type { Master, Person } from '../api/client'
import { SourceChip } from './bits'
import { formatAddress, formatDob, fullName, place, titleCase } from '../lib/format'
import { cn } from '../lib/utils'

// What an unmerge takes out, beside the master it leaves: for one record,
// field by field, each value it differs in marked; for several, each of
// them, then the master.

const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function rows(p: Person, m: Master): { label: string; mine: string; theirs: string; same: boolean | null }[] {
  const fields: [string, string, string, string, string][] = [
    ['Name', fullName(p.first_name, p.last_name), m.name || '—', `${p.first_name ?? ''} ${p.last_name ?? ''}`, m.name],
    ['Born', p.dob ? formatDob(p.dob) : '—', m.dob ? formatDob(m.dob) : '—', p.dob ?? '', m.dob ?? ''],
    ['Address', formatAddress(p.address) || '—', formatAddress(m.address) || '—', p.address ?? '', m.address ?? ''],
    ['City', p.city_state ? place(p.city_state) : '—', m.city_state ? place(m.city_state) : '—', p.city_state ?? '', m.city_state ?? ''],
    ['ZIP', p.zip ?? '—', m.zip ?? '—', p.zip ?? '', m.zip ?? ''],
  ]
  const out = fields.map(([label, mine, theirs, a, b]) => ({
    label, mine, theirs,
    // a value only one side has is neither the same nor different
    same: norm(a) && norm(b) ? norm(a) === norm(b) : null,
  }))
  const reach = [p.phone_shown ?? p.phone, p.email].filter(Boolean).join(' · ')
  if (reach) out.push({ label: 'Contact', mine: reach, theirs: '', same: null })
  return out
}

function Heading({ tone, children }: { tone: 'leaves' | 'stays'; children: React.ReactNode }) {
  return (
    <div className={cn('flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider', tone === 'leaves' ? 'text-amber-700' : 'text-emerald-700')}>
      <span className={cn('h-1.5 w-1.5 rounded-full', tone === 'leaves' ? 'bg-amber-500' : 'bg-emerald-500')} />
      {children}
    </div>
  )
}

export function UnmergePreview({ people, from, records }: { people: Person[]; from: Master; records: number }) {
  const left = Math.max(records - people.length, 0)
  const stays = `${left} record${left === 1 ? '' : 's'} stay`
  if (people.length === 1) {
    const [p] = people
    const lines = rows(p, from)
    const differs = lines.filter((l) => l.same === false).length
    return (
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b border-border bg-surface-subtle px-3 py-2.5 sm:px-4">
          <span />
          <div className="min-w-0">
            <Heading tone="leaves">Leaves</Heading>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <SourceChip source={p.source} />
              <span className="truncate font-mono text-[11px] text-ink-muted">{p.id.split('-').slice(1).join('-')}</span>
            </div>
          </div>
          <div className="min-w-0">
            <Heading tone="stays">Stays</Heading>
            <p className="mt-1 text-xs text-ink-secondary">Master <span className="font-mono">#{from.id}</span></p>
            <p className="mt-0.5 text-[11px] text-ink-muted">{stays}</p>
          </div>
        </div>
        <dl className="divide-y divide-border text-sm">
          {lines.map((l) => (
            <div key={l.label} className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] items-baseline gap-x-3 px-3 py-2 sm:px-4">
              <dt className="text-xs text-ink-muted">{l.label}</dt>
              <dd className={cn('min-w-0 break-words', l.same === false ? 'font-medium text-amber-800' : 'text-ink')}>
                {l.mine}
                {l.same === false && <span className="sr-only"> (differs)</span>}
              </dd>
              <dd className="flex min-w-0 items-baseline gap-1.5 break-words text-ink-secondary">
                {l.label === 'Contact' ? <span className="text-ink-muted">—</span> : l.theirs}
                {l.same === true && <Check className="h-3.5 w-3.5 flex-shrink-0 self-center text-emerald-600" aria-label="the same" />}
              </dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-border bg-surface-subtle px-3 py-2 text-xs text-ink-secondary sm:px-4">
          {differs === 0
            ? 'Every field it has matches the master.'
            : `It differs from the master in ${differs} field${differs === 1 ? '' : 's'}, marked in amber.`}
        </p>
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="space-y-2 px-3 py-3 sm:px-4">
        <Heading tone="leaves">Leaves · {people.length} records</Heading>
        <ul className="space-y-1.5">
          {people.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <SourceChip source={p.source} />
              <span className="font-medium text-ink">{fullName(p.first_name, p.last_name)}</span>
              <span className="text-xs text-ink-secondary">
                {[p.dob ? formatDob(p.dob) : null, formatAddress(p.address) || null, p.city_state ? place(p.city_state) : null].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-2 border-t border-border bg-surface-subtle px-3 py-2.5 sm:px-4">
        <ArrowRight className="h-3.5 w-3.5 flex-shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0 text-sm">
          <Heading tone="stays">Stays · master #{from.id}</Heading>
          <p className="mt-0.5 break-words text-ink">
            <span className="font-medium">{from.name || 'No name'}</span>
            <span className="text-ink-secondary"> · {[from.dob ? formatDob(from.dob) : null, formatAddress(from.address) || null, from.city_state ? place(from.city_state) : null, stays].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
      </div>
    </div>
  )
}
