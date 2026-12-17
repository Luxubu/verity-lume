import type { DqRule } from '../api/client'

// The data-quality rules in plain words: each field's name, the ready-made
// checks a rule is made from, and a rule said as a sentence. The server
// asks only a rule's check and its `expr`; `preset` says which of these it
// was made from, to say it and offer it again.

export const FIELD_LABELS: Record<string, string> = {
  source_object_id: 'Record id',
  name: 'Name',
  first_name: 'First name',
  last_name: 'Last name',
  dob: 'Birth date',
  ssn: 'SSN',
  addr_line1: 'Street address',
  city: 'City',
  state: 'State',
  zip: 'ZIP code',
  mbi: 'MBI',
  hicn: 'HICN',
  carrier: 'Carrier id',
  account: 'Account id',
  group: 'Group id',
  member_id: 'Member id',
  phone: 'Phone',
  email: 'Email',
  language: 'Preferred language',
  record: 'Whole record',
}

// the fields that are ids: one a flag finds wrong is set aside, not matched on
export const ID_FIELDS = ['ssn', 'mbi', 'hicn', 'carrier', 'account', 'group', 'member_id']

export type Param = 'none' | 'range' | 'list' | 'pattern'

export interface Preset {
  id: string
  label: string
  // the fields it is offered for; none for every field
  fields?: string[]
  check: DqRule['check']
  param: Param
  // the expression it is made with, or the list or range it starts with
  expr: string | null
  // what a value must be, after "Birth date must"
  says: (expr: string | null) => string
}

const listed = (expr: string | null) =>
  (expr ?? '').split(/[,\n]/).map((v) => v.trim()).filter(Boolean)

const fewOf = (expr: string | null) => {
  const all = listed(expr)
  const shown = all.slice(0, 4).join(', ')
  return all.length > 4 ? `${shown} or ${all.length - 4} more` : shown
}

const rangeOf = (expr: string | null) => {
  const [lo, hi] = (expr ?? '..').split('..').map((s) => s.trim())
  return { lo: lo || '1900-01-01', hi: hi || 'today' }
}

export const PRESETS: Preset[] = [
  { id: 'required', label: 'Is filled in', check: 'required', param: 'none', expr: null, says: () => 'be filled in' },
  {
    id: 'date_range', label: 'Is a date between two dates', fields: ['dob'], check: 'range', param: 'range', expr: '1900-01-01..today',
    says: (e) => { const r = rangeOf(e); return `be between ${r.lo} and ${r.hi}` },
  },
  {
    id: 'zip', label: 'Is a ZIP code of 5 or 9 digits', fields: ['zip'], check: 'format', param: 'none', expr: '^[0-9]{5}(-[0-9]{4})?$',
    says: () => 'be 5 digits, or 9 as 02134-0001',
  },
  {
    id: 'ssn', label: 'Is an SSN in an area the SSA issues', fields: ['ssn'], check: 'format', param: 'none',
    expr: '^(00[1-9]|0[1-9][0-9]|[1-578][0-9]{2}|6[0-57-9][0-9]|66[0-57-9])[0-9]{6}$',
    says: () => 'be 9 digits, not starting with 000, 666 or 9',
  },
  {
    id: 'ssn_issued', label: 'Is an SSN the SSA could have issued', fields: ['ssn'], check: 'format', param: 'none',
    expr: '^(.{0,8}|.{10,}|[0-9]{3}(0[1-9]|[1-9][0-9])(000[1-9]|00[1-9][0-9]|0[1-9][0-9]{2}|[1-9][0-9]{3}))$',
    says: () => 'not be a number the SSA never issues (00 in the middle, or 0000 at the end)',
  },
  {
    id: 'placeholder', label: 'Is not a placeholder', fields: ['ssn', 'mbi', 'hicn', 'carrier', 'account', 'group', 'member_id', 'name', 'first_name', 'last_name'],
    check: 'not_one_of', param: 'list',
    expr: '111111111, 222222222, 333333333, 444444444, 555555555, 777777777, 888888888, 123456789, 078051120, 219099999',
    says: (e) => `not be a placeholder, such as ${fewOf(e)}`,
  },
  {
    id: 'mbi', label: 'Is an MBI as CMS issues them', fields: ['mbi'], check: 'format', param: 'none',
    expr: '^[1-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9]-?[AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9]-?[AC-HJKMNP-RT-Y]{2}[0-9]{2}$',
    says: () => 'be 11 characters as CMS issues them, starting with a digit, with no S, L, O, I, B or Z',
  },
  {
    id: 'hicn', label: 'Is a HICN', fields: ['hicn'], check: 'format', param: 'none', expr: '^[0-9]{9}[A-Z][0-9A-Z]?$',
    says: () => 'be 9 digits and a letter, with a letter or digit after it, if any',
  },
  { id: 'state', label: 'Is one of these states', fields: ['state'], check: 'one_of', param: 'list', expr: 'MA, NH, VT', says: (e) => `be one of ${fewOf(e)}` },
  {
    id: 'phone', label: 'Is a US phone of 10 digits', fields: ['phone'], check: 'format', param: 'none',
    expr: '^(\\+?1[ .-]?)?(\\([0-9]{3}\\)|[0-9]{3})[ .-]?[0-9]{3}[ .-]?[0-9]{4}$',
    says: () => 'be a US number of 10 digits, as (206) 555-0142',
  },
  {
    id: 'email', label: 'Is an email address', fields: ['email'], check: 'format', param: 'none', expr: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
    says: () => 'have one @ and a domain, as jane.doe@example.com',
  },
  {
    id: 'language', label: 'Is a language the app knows', fields: ['language'], check: 'one_of', param: 'list',
    expr: 'en, es, zh, vi, ko, tl, ru, ar, fr, ht, pt, de, it, pl, ja, hi, fa, ur, bn, pa, gu, hy, km, hmn, so, am, uk, el, he, ne, my, lo, th, sw, ase',
    says: () => 'be a language the app knows, by its name or code (Spanish, es)',
  },
  { id: 'one_of', label: 'Is one of a list', check: 'one_of', param: 'list', expr: '', says: (e) => `be one of ${fewOf(e)}` },
  { id: 'not_one_of', label: 'Is none of a list', check: 'not_one_of', param: 'list', expr: '', says: (e) => `not be any of ${fewOf(e)}` },
  { id: 'custom', label: 'Matches a pattern I write', check: 'format', param: 'pattern', expr: '', says: (e) => `match the pattern ${e ?? ''}` },
]

export const presetOf = (id: string | null | undefined) => PRESETS.find((p) => p.id === id)

// the presets that fit a field
export const presetsFor = (field: string) => PRESETS.filter((p) => !p.fields || p.fields.includes(field))

// A rule kept before presets, or written by hand: the preset its check
// stands for.
export function guessPreset(r: Pick<DqRule, 'check' | 'preset'> & { expr?: string | null }): Preset {
  const p = presetOf(r.preset)
  if (p) return p
  // a ready-made check saved without its name: known by its pattern
  const same = PRESETS.find((x) => x.param === 'none' && x.check === r.check && x.expr != null && x.expr === r.expr)
  if (same) return same
  switch (r.check) {
    case 'required': return presetOf('required')!
    case 'range': return presetOf('date_range')!
    case 'one_of': return presetOf('one_of')!
    case 'not_one_of': return presetOf('not_one_of')!
    default: return presetOf('custom')!
  }
}

export const SEVERITY_WORDS: Record<DqRule['severity'], { name: string; does: string; idDoes?: string }> = {
  fatal: { name: 'Hold', does: 'The record is held in quarantine until a steward fixes or drops it. One sent alone is refused.' },
  warn: {
    name: 'Flag',
    does: 'The record is kept and the problem is counted.',
    idDoes: 'The record is kept and the problem is counted. The id is set aside: shown, but not matched on.',
  },
  info: { name: 'Note', does: 'The record is kept and the problem is shown, but not counted. An id is still matched on.' },
}

// what happens to a record that breaks it, said in full
export const outcome = (r: Pick<DqRule, 'severity' | 'field'>): string =>
  (r.severity === 'warn' && ID_FIELDS.includes(r.field) ? SEVERITY_WORDS.warn.idDoes : undefined) ?? SEVERITY_WORDS[r.severity].does

// who changed a rule, as a person reads it: the app's own changes, made as
// it was set up or upgraded, are "automatically"
export const changedBy = (by: string | null | undefined): string | null =>
  !by ? null : by === 'the migration' || by === 'the load' || by === 'reference data' ? 'Updated automatically' : `Edited by ${by}`

// a day, as Dec 10, 2026; the full time is for a tooltip
export const day = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''
export const moment = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : ''

// what happens when a record breaks it, after the sentence
export function consequence(r: Pick<DqRule, 'severity' | 'field'>): string {
  switch (r.severity) {
    case 'fatal': return 'or the record is held'
    case 'warn': return ID_FIELDS.includes(r.field) ? 'or it is flagged, and the id is not matched on' : 'or it is flagged'
    default: return 'or it is noted'
  }
}

// A rule as a sentence: "Birth date must be between 1900-01-01 and today".
export function sentence(r: Pick<DqRule, 'field' | 'check' | 'expr' | 'preset'>): string {
  const field = FIELD_LABELS[r.field] ?? r.field
  return `${field} must ${guessPreset(r).says(r.expr)}`
}

// a code for a new rule, from its field and check
export const codeFor = (field: string, preset: string) => `person_${field}_${preset}`.replace(/[^a-z0-9_]/g, '_')
