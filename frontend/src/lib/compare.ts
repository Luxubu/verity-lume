import type { Evidence, Person } from '../api/client'

// How one field of a pair compares: the same, close (a letter or a digit
// apart), a nickname of the other (by the nickname table), different,
// missing on one side, or missing on both.
export type Verdict = 'same' | 'close' | 'nickname' | 'different' | 'one-missing' | 'none'

// The service's names for the fields it weighs, as Evidence.field gives them.
export type Weighed = 'SSN' | 'first name' | 'last name' | 'birth date' | 'address' | 'city' | 'ZIP' | 'MBI' | 'HICN'

const tidy = (v: string | null | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

// Edit distance, stopped early: only whether it's at most one.
function oneApart(x: string, y: string): boolean {
  if (Math.abs(x.length - y.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (x.length > y.length) i++
    else if (y.length > x.length) j++
    else { i++; j++ }
  }
  return edits + (x.length - i) + (y.length - j) <= 1
}

// Compares two values. The service's own verdict, when it weighed the field,
// is taken first: it knows Jon and John are close, and a birth date with its
// month and day swapped. Otherwise the two are compared here, ignoring case
// and spaces; `fuzzy` lets one letter or digit apart count as close.
export function compareValues(
  a: string | null | undefined,
  b: string | null | undefined,
  service?: Evidence['level'],
  fuzzy = true,
): Verdict {
  const x = tidy(a)
  const y = tidy(b)
  if (!x && !y) return 'none'
  if (!x || !y) return 'one-missing'
  if (service) return service
  if (x === y) return 'same'
  return fuzzy && oneApart(x, y) ? 'close' : 'different'
}

// The service's verdict on a field, if it weighed it.
export function levelOf(evidence: Evidence[], field: Weighed): Evidence['level'] | undefined {
  return evidence.find((e) => e.field === field)?.level
}

// An SSN is never sent, only whether one is on file, so only the service
// can say whether two are the same.
export function compareSsn(a: Person, b: Person, evidence: Evidence[]): Verdict | 'unknown' {
  if (!a.has_ssn && !b.has_ssn) return 'none'
  if (!a.has_ssn || !b.has_ssn) return 'one-missing'
  return levelOf(evidence, 'SSN') ?? 'unknown'
}

export interface Tally {
  same: number
  close: number
  nickname: number
  different: number
  missing: number
}

export function tally(verdicts: (Verdict | 'unknown')[]): Tally {
  const t: Tally = { same: 0, close: 0, nickname: 0, different: 0, missing: 0 }
  for (const v of verdicts) {
    if (v === 'same') t.same++
    else if (v === 'close') t.close++
    else if (v === 'nickname') t.nickname++
    else if (v === 'different') t.different++
    else if (v === 'one-missing') t.missing++
  }
  return t
}

// Two first names the nickname table links, as the service says: shown as a
// nickname where they would otherwise be close or differ.
export function withNickname(v: Verdict, link: { full: string; nick: string } | null | undefined): Verdict {
  return link && (v === 'close' || v === 'different') ? 'nickname' : v
}
