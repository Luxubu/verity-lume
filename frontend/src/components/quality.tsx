import { AlertTriangle, CheckCircle2, Info, ShieldOff, Wand2 } from 'lucide-react'
import type { Finding, SetAside } from '../api/client'
import { cn } from '../lib/utils'

// A field as people say it.
export const FIELD_WORDS: Record<string, string> = {
  source_object_id: 'Record id',
  name: 'Name',
  first_name: 'First name',
  last_name: 'Last name',
  dob: 'Birth date',
  ssn: 'SSN',
  addr_line1: 'Address',
  city: 'City',
  state: 'State',
  zip: 'ZIP',
  mbi: 'MBI',
  hicn: 'HICN',
  carrier: 'Carrier',
  account: 'Account',
  group: 'Group',
  member_id: 'Member id',
  phone: 'Phone',
  email: 'Email',
  language: 'Language',
}

export const fieldWords = (f: string) => FIELD_WORDS[f] ?? f

// What a rule's severity does, in a word: a record is held, flagged, or
// only noted.
export const SEVERITY_WORDS: Record<Finding['severity'], string> = { fatal: 'Hold', warn: 'Flag', info: 'Note' }

export function FindingTag({ finding }: { finding: Pick<Finding, 'kind' | 'severity'> }) {
  if (finding.kind === 'fixed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-xs font-medium text-success-700">
        <Wand2 className="h-3 w-3" /> Fixed
      </span>
    )
  }
  const tone = {
    fatal: 'bg-danger-50 text-danger-700',
    warn: 'bg-warning-50 text-warning-700',
    info: 'bg-surface-muted text-ink-secondary',
  }[finding.severity]
  const Icon = finding.severity === 'info' ? Info : AlertTriangle
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tone)}>
      <Icon className="h-3 w-3" /> {SEVERITY_WORDS[finding.severity]}
    </span>
  )
}

// What the data-quality rules found in a record, each with what it did:
// held the record, flagged it, only noted it, or read a value right as it
// was kept. An id set aside says so: it is kept, and matched on by no rule.
// a finding as a record's page has it: what it is now, and what to do
type Shown = Finding & { status?: string; advice?: string | null; decided_by?: string | null }

export function Findings({ problems, setAside, empty }: { problems: Shown[]; setAside?: SetAside; empty?: string }) {
  if (problems.length === 0) {
    return empty ? (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <CheckCircle2 className="h-4 w-4 text-success-600" /> {empty}
      </p>
    ) : null
  }
  const aside = setAside ?? {}
  return (
    <ul className="space-y-2">
      {problems.map((f, i) => (
        <li key={`${f.rule}-${f.field}-${i}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 text-sm">
          <FindingTag finding={f} />
          <span className="font-medium text-ink">{fieldWords(f.field)}</span>
          <span className="min-w-0 flex-1 text-ink-secondary">
            {f.message}
            {f.status === 'open' && f.kind === 'problem' && f.advice && (
              <span className="mt-0.5 block text-xs"><span className="font-semibold text-ink">What to do:</span> {f.advice}</span>
            )}
          </span>
          {f.status === 'accepted' && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-success-700">
              <CheckCircle2 className="h-3 w-3" /> accepted by {f.decided_by}
            </span>
          )}
          {f.kind === 'problem' && f.field in aside && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-warning-700">
              <ShieldOff className="h-3 w-3" /> set aside: not matched on
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

// The ids set aside, in words: "SSN, MBI".
export function asideWords(aside: SetAside | undefined): string {
  return Object.keys(aside ?? {}).map(fieldWords).join(', ')
}
