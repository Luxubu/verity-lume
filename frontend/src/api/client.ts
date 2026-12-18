// The Lume service's API, typed as its JSON is written in api.lume.

export interface AddressParts {
  number: string | null
  predir: string | null
  street: string | null
  suffix: string | null
  postdir: string | null
  unit_type: string | null
  unit: string | null
  // every unit designator and its number, as the line keeps them: BLDG 3 APT 12
  secondary: string | null
  po_box: string | null
  status: 'parsed' | 'unreadable'
}

export interface Person {
  id: string
  source: string
  has_ssn: boolean
  first_name: string | null
  last_name: string | null
  dob: string | null
  address: string | null
  // the address as the source sent it, before the USPS standard form; null
  // for a record kept before it was
  address_as_sent?: string | null
  // the standard address's parts, by the USPS's rules; null with no address
  address_parts?: AddressParts | null
  city_state: string | null
  zip: string | null
  ids: Ids
  // how to reach the member: a phone's digits, and as people write it; an
  // email; a language's code and its name
  phone?: string | null
  phone_shown?: string | null
  email?: string | null
  language?: string | null
  language_name?: string | null
}

// A person's ways to reach them, each kind's values once (contacts.lume).
export const CONTACT_KINDS = ['address', 'phone', 'email', 'language'] as const
export type ContactKind = (typeof CONTACT_KINDS)[number]

// What a steward chose for one value: the primary of its kind, or outdated.
export interface ContactChoice {
  id: number
  kind: ContactKind
  value: string
  choice: 'primary' | 'outdated'
  reason: string
  made_by: string
  made_ms: number
  withdrawn_by: string | null
  withdrawn_ms: number | null
}

export interface ContactItem {
  kind: ContactKind
  // what a choice names it by
  key: string
  value: string
  // as people read it: "(206) 555-0142", "Spanish", "1 Elm Street, Boston, MA 02134"
  shown: string
  city_state: string | null
  zip: string | null
  sources: string[]
  records: string[]
  last_seen_ms: number
  primary: boolean
  how: 'chosen' | 'automatic' | ''
  chosen: ContactChoice | null
  outdated: ContactChoice | null
}

export interface Contacts {
  items: ContactItem[]
  history: ContactChoice[]
}

// a health plan's ids: a Medicare number, and a carrier's account, group
// and member ids
export interface Ids {
  mbi: string | null
  hicn: string | null
  carrier: string | null
  account: string | null
  group: string | null
  member_id: string | null
}

export interface Master {
  id: number
  name: string
  dob: string | null
  address: string | null
  city_state: string | null
  zip: string | null
  records: number
}

// a master as the Master records list shows it: the sources its records
// came from, each with how many, the most first
export interface ListedMaster extends Master {
  sources: { source: string; records: number }[]
}

export type MasterFilter = '' | 'several' | 'problems' | 'review' | 'twins'
export type MasterSort = 'records' | 'newest' | 'name' | 'born'

export interface MasterFind {
  q: string
  filter: MasterFilter
  source: string
  sort: MasterSort
  limit: number
  offset: number
}

// what the search was read as: "SSN", "birth date 1971-02-14", or empty
// for a name or an id
export interface MastersFound {
  total: number
  said: string
  masters: ListedMaster[]
}

export interface MasterTiles {
  all: number
  several: number
  problems: number
  review: number
  // people who look like another's twin, and no steward has said
  twins: number
}

export interface Count {
  name: string
  count: number
}

export interface Summary {
  records: number
  masters: number
  open_reviews: number
  decided: number
  by_source: Count[]
  by_rule: Count[]
  by_size: { size: number; count: number }[]
}

// What a data-quality rule found in a record (quality.lume): a problem, or
// a value it read right only as it was kept, as a ZIP given back its zero.
// `rule` is a rule's code, or a built-in's, as `builtin_unreadable_dob`.
export interface Finding {
  rule: string
  field: string
  severity: 'fatal' | 'warn' | 'info'
  kind: 'problem' | 'fixed'
  message: string
}

// The ids a rule found wrong, set aside: kept to be shown, and matched on by
// no rule. Each by its field, with its value; an SSN's is never shown.
export type SetAside = Partial<Record<keyof Ids | 'ssn', string | null>>

// What the rules found, kept: a record's, with its master, or a row held,
// with its batch and line (findings.lume).
export interface Problem extends Finding {
  id: number
  set_aside: boolean
  source: string
  found_ms: number
  record: string | null
  name: string | null
  master: number | null
  quarantine: number | null
  batch: number | null
  line: number | null
  // what to do about it
  advice: string | null
  // open: still to deal with; accepted: a steward said it is no problem;
  // corrected: a correction took it away; fixed: a value kept fixed
  status: ProblemStatus
  // who accepted it, and why
  decided_by: string | null
  reason: string | null
  // the correction that took it away
  correction: number | null
}

export type ProblemStatus = 'open' | 'accepted' | 'corrected' | 'fixed'

// what accepting a problem, or withdrawing that, came to (fixes.lume)
export interface ProblemDecided {
  finding: number
  record: string
  master: number
  status: ProblemStatus
  given_back: string[]
  set_aside: string[]
  // the record it was put to a steward with, if the id given back matches one
  review_with: string | null
}

// How things stand: records kept, those no rule found a problem in, those
// flagged, those with an id set aside, values fixed as they were kept, and
// rows held in quarantine.
export interface QualityTiles {
  records: number
  clean: number
  flagged: number
  set_aside: number
  fixed: number
  held: number
  // problems a steward accepted as none, and those a correction took away
  accepted: number
  corrected: number
  // how many days the oldest open problem has waited
  oldest_open_days: number | null
}

export interface QualitySource extends QualityTiles {
  source: string
  // the rule that found the most problems in it, and how many
  top_rule: string | null
  top_count: number
}

// A field: records with a value in it (kept, or an id set aside), of those
// the ones no rule found wrong, and the records a rule found a problem in it.
export interface QualityField {
  field: string
  records: number
  filled: number
  valid: number
  problems: number
}

export interface TopProblem {
  rule: string
  field: string
  severity: Finding['severity']
  says: string
  records: number
  held: number
}

export interface QualitySummary {
  recheck: Recheck | null
  source: string | null
  tiles: QualityTiles
  sources: QualitySource[]
  fields: QualityField[]
  top: TopProblem[]
}

// What a look through the problems asks for; each part left blank is any.
export interface ProblemSearch {
  q: string
  source: string
  field: string
  rule: string
  severity: Finding['severity'] | ''
  kind: Finding['kind'] | ''
  held: '' | 'true' | 'false'
  status: ProblemStatus | ''
}

export interface MasterDetail {
  master: Master
  // set when the master asked for was merged away: this is the one it went into
  merged_from?: { id: number; into: number }
  // received_ms: when the record first arrived; updated_ms: when a source or a
  // steward last changed it, if later
  records: { record: Person; joined_by: string | null; join_event: number | null; set_aside: SetAside; problems: Problem[]; received_ms: number | null; updated_ms: number | null }[]
  // how each kind of field of the master's record was chosen, in words
  chosen: Record<TrustField, string>
  // its records' corrections, newest first
  corrections: Correction[]
}

// A record's values as a correction keeps them: an SSN only as whether it
// has one and whether it changed, never its digits.
export type CorrectionValues = Partial<Record<CorrectField, string>> & { has_ssn: boolean; ssn_changed: boolean }

export const CORRECT_FIELDS = ['first_name', 'last_name', 'dob', 'addr_line1', 'city', 'state', 'zip', 'mbi', 'hicn', 'carrier', 'account', 'group', 'member_id', 'phone', 'email', 'language'] as const
export type CorrectField = (typeof CORRECT_FIELDS)[number]

// A correction of a record: by a steward, or sent by its source by the API
// or a file.
export interface Correction {
  id: number
  record: string
  via: 'steward' | 'api' | 'file'
  by: string
  at: string
  reason: string | null
  batch: number | null
  before: CorrectionValues
  after: CorrectionValues
}

// What a correction came to.
export interface Corrected {
  record: string
  master: number
  // false: the values were those it had, and nothing was kept
  changed: boolean
  correction: number | null
  problems: Finding[]
  set_aside: string[]
  // the problems it took away
  corrected: number
  // the record it now matches, put to a steward with it
  review_with: string | null
}

// A record's new values; a blank SSN keeps the one it has.
export type CorrectIn = Partial<Record<CorrectField, string>> & { ssn?: string; reason: string }

export const DQ_FIELDS = ['source_object_id', 'name', 'first_name', 'last_name', 'dob', 'ssn', 'addr_line1', 'city', 'state', 'zip', 'mbi', 'hicn', 'carrier', 'account', 'group', 'member_id', 'phone', 'email', 'language'] as const
export const DQ_CHECKS = ['required', 'format', 'range', 'one_of', 'not_one_of'] as const
export const DQ_SEVERITIES = ['fatal', 'warn', 'info'] as const

export interface DqRule {
  code: string
  field: string
  check: (typeof DQ_CHECKS)[number]
  expr: string | null
  severity: (typeof DQ_SEVERITIES)[number]
  source: string | null
  active: boolean
  description: string
  // the ready-made check it was made from; null for one written by hand
  preset?: string | null
}

// a rule as the Rules page reads it: who changed it last and when; a
// built-in holds a record whatever the rules say, and cannot be changed
export interface RuleRow extends Omit<DqRule, 'check'> {
  check: DqRule['check'] | 'built_in'
  built_in: boolean
  updated_by?: string
  updated_at?: number
  // what to do about what it finds
  advice?: string | null
}

// a value tried against a rule
export interface Tried {
  passes: boolean
  kind: 'problem' | 'fixed' | null
  message: string | null
  kept: string | null
  held: string | null
}

// a rule tried on the records kept
export interface RulePreview {
  checked: number
  of: number
  sampled: boolean
  flagged: number
  held: number
  sources: { source: string; checked: number; flagged: number }[]
  examples: { record: string; master: number | null; value: string | null; message: string }[]
  note: string | null
}

// the records checked again by the rules as they are now
export interface Recheck {
  id: number
  reason: string
  asked_by: string
  asked_ms: number
  state: 'queued' | 'running' | 'done' | 'failed' | 'superseded'
  total: number | null
  done: number
  changed: number
  finished_ms: number | null
  error: string | null
}

export const TRUST_FIELDS = ['name', 'dob', 'address'] as const
export type TrustField = (typeof TRUST_FIELDS)[number]
export type Strategy = 'most_common' | 'most_trusted'

export interface Policy {
  ranks: Record<string, number>
  name: Strategy
  dob: Strategy
  address: Strategy
  overrides: { field: TrustField; source: string; rank: number }[]
}

export interface MergeEvent {
  id: number
  kind: 'auto' | 'steward' | 'unmerge'
  kept: number
  gone: number | null
  records: string[]
  rule: string | null
  score: number | null
  review: number | null
  by: string
  at_ms: number
  reverses: number | null
  reversed_by: number | null
  // why, where a steward said
  reason: string | null
}

// A merge event found by a search of every merge, with the names a page
// shows it by: the masters' it went to and came from, where they are
// masters still (one a steward's merge took in is not), and each record's,
// in the order of its records, "" for one with none.
export interface FoundMerge {
  event: MergeEvent
  kept_name: string | null
  gone_name: string | null
  names: string[]
}

// What a search of every merge asks for; each part left blank is any.
// `since` is a time in milliseconds.
export interface MergeSearch {
  q: string
  kind: MergeEvent['kind'] | ''
  rule: string
  since: number | null
}

// A master's tree, flat: each record with the steward's merges it came
// through, the one into its own first master first, and a rule's join.
export interface MergeTree {
  master: Master
  merged_from?: { id: number; into: number }
  records: { record: Person; path: number[]; join: number | null; received_ms: number | null; updated_ms: number | null }[]
  // the events the paths and joins name
  events: MergeEvent[]
  // what was unmerged and is elsewhere now, and the review that would bring it back
  out: { event: MergeEvent; master: Master; review: number | null }[]
}

// One field's part in how likely a review's pair is one person: its weight in
// bits, above nought for one person and below for two.
export interface Evidence {
  field: string
  level: 'same' | 'close' | 'different'
  weight: number
}

export interface Review {
  id: number
  rule: string
  score: number
  a: Person
  b: Person
  master_a: number
  master_b: number
  // the chance the two are one person; null for a review from before the
  // records were loaded with a model
  likelihood: number | null
  evidence: Evidence[]
  // the two first names, folded, when the nickname table links them
  nickname: { full: string; nick: string } | null
  // how the two addresses compare by their USPS parts, in words
  address_check: { verdict: 'same' | 'close' | 'different'; why: string } | null
  // a pair found after a steward corrected a record, or accepted a problem
  // and gave an id back: never merged by a rule
  after_change: 'correction' | 'accepted' | null
  // why the two look like twins (one birth date and last name, a household
  // in common, two first names), or null; and a steward's word on it
  twins: string | null
  twin_verdict: TwinVerdict | null
}

export type TwinVerdict = 'twins' | 'not twins'

// another master whose person looks like this one's twin, or that a
// steward said is
export interface Twin {
  master: number
  first_name: string | null
  last_name: string | null
  dob: string | null
  why: string
  verdict: TwinVerdict | null
  by: string | null
  note: string | null
  at: number | null
}

export type ReviewOrder = 'likeliest' | 'unlikeliest'

export interface NicknamePair {
  id: number
  full_name: string
  nickname: string
  source: 'open_list' | 'admin'
  active: boolean
  note: string | null
  created_by: string
  updated_by: string
  updated_ms: number
}

export interface Nicknames {
  total: number
  pairs: NicknamePair[]
  counts: { pairs: number; on: number; added_by_admins: number }
}

export interface Decided {
  id: number
  rule: string
  score: number
  state: string
  a: string
  b: string
  at_ms: number
}

export interface Candidate {
  id: string
  master: number
  rule: string
  score: number
  matched: boolean
  auto_merge: boolean
}

export interface MatchResult {
  record: Person
  block_keys: number
  candidates: number
  best: Candidate[]
  // what the rules found in it, and the ids it would be kept without
  problems: Finding[]
  set_aside: SetAside
}

export interface NewRecord {
  mbi?: string
  hicn?: string
  carrier?: string
  account?: string
  group?: string
  member_id?: string
  source_object_id?: string
  ssn?: string
  first_name?: string
  last_name?: string
  dob?: string
  addr_line1?: string
  city?: string
  state?: string
  zip?: string
  phone?: string
  email?: string
  language?: string
}

export interface Added {
  id: string
  master: number
  how: string
  problems: Finding[]
  set_aside: SetAside
}

// A record the rules held, refused with 422: what holds it, and all they found.
export interface HeldBack {
  error: string
  held: string[]
  problems: Finding[]
}

export interface User {
  id: number
  username: string
  role: 'admin' | 'steward' | 'viewer'
}

// A user as an admin's list shows them: added when, and last signed in when;
// whether they have a password; whether single sign-on may link them by their
// email (made for it, or allowed it since: `for_sso`); and whether they are
// linked to someone at the identity provider (`sso`).
export interface Member extends User {
  created_ms: number
  last_login_ms: number | null
  password: boolean
  for_sso: boolean
  sso: boolean
  // false once an admin deactivated them: no sign-in, no keys, until reactivated
  active: boolean
}

// Whether single sign-on is set up, and the words for its button.
export interface SsoSetup {
  enabled: boolean
  label: string
}

export interface ApiKey {
  id: number
  name: string
  owner: string
  created_ms: number
  last_used_ms: number | null
}

// How the database is laid out (admins only), read from the database itself.
export interface SchemaColumn { name: string; kind: string; pk: boolean; nullable: boolean }
export interface SchemaTable { name: string; area: string; about: string; columns: SchemaColumn[] }
// A column that refers to another table: `declared` when the database keeps it as a foreign key.
export interface SchemaLink { from_table: string; column: string; to_table: string; declared: boolean }
export interface Schema { areas: string[]; tables: SchemaTable[]; links: SchemaLink[] }

// A row of the audit: who asked for what, and what they were answered.
// `user_id` is null for a try at signing in that did not, and `username`
// then the name tried.
export interface AuditRow {
  id: number
  at_ms: number
  user_id: number | null
  username: string
  how: 'session' | 'key' | 'ticket' | 'sign-in'
  method: string
  path: string
  query: string
  status: number
  // where it came from; null for a row kept before addresses were
  address: string | null
}

export const FIELDS = ['source_object_id', 'first_name', 'last_name', 'dob', 'ssn', 'addr_line1', 'city', 'state', 'zip', 'mbi', 'hicn', 'carrier', 'account', 'group', 'member_id', 'phone', 'email', 'language'] as const
export type Field = (typeof FIELDS)[number]
export type Mapping = Record<Field, string | null>

export interface Upload {
  upload: string
  file_name: string
  columns: string[]
  preview: string[][]
  mapping: Mapping
}

export interface Batch {
  id: number
  file_name: string
  source: string
  made_by: string
  made_ms: number
  state: 'reading' | 'done' | 'failed'
  rows: number
  merged: number
  new_masters: number
  for_review: number
  quarantined: number
  // kept, with what a rule noted
  noted: number
  fixed: number
  dropped: number
  error: string | null
  // whether a row whose record is kept already corrected it; how many did,
  // and how many had the values it had
  updates: boolean
  updated: number
  unchanged: number
}

export interface HeldRecord {
  source_object_id: string
  first_name: string
  last_name: string
  dob: string
  addr_line1: string
  city: string
  state: string
  zip: string
  mbi?: string | null
  hicn?: string | null
  carrier?: string | null
  account?: string | null
  group?: string | null
  member_id?: string | null
  phone?: string | null
  email?: string | null
  language?: string | null
}

export interface Held {
  id: number
  batch: number
  line: number
  record: HeldRecord
  has_ssn: boolean
  reasons: string[]
  state: 'open' | 'fixed' | 'dropped' | 'noted'
  // the fields a rule found a problem in, as the rules name them
  fields: string[]
}

export class ApiError extends Error {
  // the answer's body, where it was JSON
  constructor(public status: number, message: string, public body?: unknown) {
    super(message)
  }
}

// No answer at all, which fetch says only as "Failed to fetch".
export class ServiceDown extends Error {
  constructor() {
    super("The service isn't running, or can't be reached from here.")
  }
}

async function reach(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch('/api' + path, init)
  } catch (e) {
    throw e instanceof TypeError ? new ServiceDown() : e
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await reach(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  const text = await resp.text()
  if (!resp.ok) {
    let message = text
    let body: unknown
    try {
      body = JSON.parse(text)
      message = (body as { error?: string }).error ?? text
    } catch {
      // the body was not JSON: keep it as it came
    }
    throw new ApiError(resp.status, message || `${resp.status} ${resp.statusText}`, body)
  }
  return (text ? JSON.parse(text) : null) as T
}

// a file, sent as a form's `file`, as a browser uploads one
async function send_file<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const resp = await reach(path, { method: 'POST', body: form })
  const text = await resp.text()
  if (!resp.ok) {
    let message = text
    try {
      message = JSON.parse(text).error ?? text
    } catch {
      // the body was not JSON: keep it as it came
    }
    throw new ApiError(resp.status, message || `${resp.status} ${resp.statusText}`)
  }
  return JSON.parse(text) as T
}

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })
const del = (path: string) => call<null>(path, { method: 'DELETE' })
const put = <T>(path: string, body: unknown) => call<T>(path, { method: 'PUT', body: JSON.stringify(body) })

// A change to the masters, as the API's feed has it: /api/events
export const CHANGE_KINDS = ['record.added', 'masters.merged', 'merge.undone', 'review.kept_apart', 'batch.finished', 'records.loaded', 'masters.regilded'] as const

export interface Change {
  id: number
  kind: (typeof CHANGE_KINDS)[number]
  payload: Record<string, unknown>
  at_ms: number
}

export const api = {
  health: () => fetch('/api/health').then((r) => r.ok),
  summary: () => call<Summary>('/summary'),
  latestChanges: (n: number) => call<{ events: Change[]; newest: number }>(`/events?latest=${n}`),
  masters: (q: string, limit: number, offset: number) =>
    call<{ total: number; masters: Master[] }>(`/masters?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`),
  // sent in a body, so that a search for an SSN is in no address
  findMasters: (f: MasterFind) => post<MastersFound>('/masters/find', { ...f, filter: f.filter || null, source: f.source || null }),
  masterTiles: () => call<MasterTiles>('/masters/summary'),
  master: (id: number) => call<MasterDetail>(`/masters/${id}`),
  dqRules: () => call<RuleRow[]>('/dq-rules'),
  tryRule: (rule: DqRule, value: string) => call<Tried>('/dq-rules/try', { method: 'POST', body: JSON.stringify({ rule, value }) }),
  previewRule: (rule: DqRule) => call<RulePreview>('/dq-rules/preview', { method: 'POST', body: JSON.stringify({ rule }) }),
  recheck: () => call<{ recheck: number }>('/quality/recheck', { method: 'POST', body: '{}' }),
  // `advice` left out keeps what the rule says to do; null or '' says nothing
  saveDqRule: (r: DqRule, advice?: string | null) =>
    call<DqRule>(`/dq-rules/${encodeURIComponent(r.code)}`, {
      method: 'PUT',
      body: JSON.stringify(advice === undefined ? r : { ...r, advice }),
    }),
  removeDqRule: (code: string) => del(`/dq-rules/${encodeURIComponent(code)}`),
  survivorship: () => call<{ policy: Policy; sources: string[] }>('/survivorship'),
  setSurvivorship: (p: Policy) => call<{ policy: Policy; changed: number }>('/survivorship', { method: 'PUT', body: JSON.stringify(p) }),
  masterHistory: (id: number) => call<MergeEvent[]>(`/masters/${id}/history`),
  masterTree: (id: number) => call<MergeTree>(`/masters/${id}/tree`),
  contacts: (id: number) => call<Contacts>(`/masters/${id}/contacts`),
  chooseContact: (id: number, kind: ContactKind, key: string, choice: 'primary' | 'outdated', reason: string) =>
    post<Contacts>(`/masters/${id}/contacts`, { kind, key, choice, reason }),
  withdrawContact: (id: number, choice: number) => post<Contacts>(`/masters/${id}/contacts/${choice}/withdraw`, {}),
  unmerge: (id: number, what: { record: string } | { event: number }, reason: string) => post<{ event: number; master: number; how: string }>(`/masters/${id}/unmerge`, { ...what, reason }),
  undo: (event: number, reason: string) => post<{ event: number; master: number; how: string }>(`/merges/${event}/undo`, { reason }),
  person: (id: string) => call<Person>(`/people/${encodeURIComponent(id)}`),
  reviews: (limit: number, offset: number, order: ReviewOrder = 'likeliest', twins = false) =>
    call<{ total: number; reviews: Review[] }>(`/reviews?limit=${limit}&offset=${offset}&order=${order}${twins ? '&twins=true' : ''}`),
  twins: (master: number) => call<{ twins: Twin[] }>(`/masters/${master}/twins`),
  sayTwins: (master: number, other: number, verdict: TwinVerdict, note: string) =>
    post<{ twins: Twin[] }>(`/masters/${master}/twins/${other}`, { verdict, note: note.trim() || null }),
  merge: (review: number, reason: string) => post<{ result: string }>(`/reviews/${review}`, { decision: 'merge', reason }),
  keepApart: (review: number) => post<{ result: string }>(`/reviews/${review}`, { decision: 'separate' }),
  history: (limit = 100) => call<Decided[]>(`/history?limit=${limit}`),
  merges: (s: MergeSearch, limit: number, offset: number) => {
    const p = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    if (s.q.trim()) p.set('q', s.q.trim())
    if (s.kind) p.set('kind', s.kind)
    if (s.rule) p.set('rule', s.rule)
    if (s.since !== null) p.set('since', String(s.since))
    return call<{ total: number; merges: FoundMerge[] }>(`/merges?${p}`)
  },
  mergeRules: () => call<Count[]>('/merges/rules'),
  qualitySummary: (source: string) => call<QualitySummary>(`/quality/summary${source ? `?source=${encodeURIComponent(source)}` : ''}`),
  problems: (s: ProblemSearch, limit: number, offset: number) => {
    const p = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    for (const k of ['source', 'field', 'rule', 'severity', 'kind', 'held', 'status'] as const) if (s[k]) p.set(k, s[k])
    if (s.q.trim()) p.set('q', s.q.trim())
    return call<{ total: number; problems: Problem[] }>(`/quality/problems?${p}`)
  },
  qualityRules: () => call<Count[]>('/quality/rules'),
  acceptProblem: (id: number, reason: string) =>
    call<ProblemDecided>(`/quality/problems/${id}/accept`, { method: 'POST', body: JSON.stringify({ reason }) }),
  reopenProblem: (id: number) => call<ProblemDecided>(`/quality/problems/${id}/reopen`, { method: 'POST', body: '{}' }),
  personWithAside: (id: string) => call<Person & { set_aside: SetAside }>(`/people/${encodeURIComponent(id)}`),
  correctRecord: (id: string, body: CorrectIn) => post<Corrected>(`/records/${encodeURIComponent(id)}/correct`, body),
  putBack: (correction: number, reason: string) => post<Corrected>(`/corrections/${correction}/put-back`, { reason }),
  nicknames: (q: string, limit: number, offset: number) =>
    call<Nicknames>(`/nicknames?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`),
  addNickname: (full_name: string, nickname: string, note: string) => post<NicknamePair>('/nicknames', { full_name, nickname, note: note || null }),
  switchNickname: (id: number, active: boolean, note: string) => put<NicknamePair>(`/nicknames/${id}`, { active, note: note || null }),
  match: (r: NewRecord) => post<MatchResult>('/match', r),
  add: (r: NewRecord) => post<Added>('/records', r),
  me: () => call<User>('/me'),
  login: (username: string, password: string) => post<User>('/login', { username, password }),
  logout: () => call<null>('/logout', { method: 'POST' }),
  users: () => call<Member[]>('/users'),
  // with no password, the user signs in through single sign-on alone
  addUser: (u: { username: string; password?: string; role: string }) => post<User>('/users', u),
  // a user made with a password, linked by their email the next time they sign in through single sign-on
  allowSso: (id: number) => put<null>(`/users/${id}/sso`, {}),
  unlinkSso: (id: number) => del(`/users/${id}/sso`),
  sso: () => call<SsoSetup>('/sso'),
  setRole: (id: number, role: string) => put<User>(`/users/${id}`, { role }),
  resetPassword: (id: number, password: string) => post<null>(`/users/${id}/password`, { password }),
  deactivateUser: (id: number) => del(`/users/${id}`),
  reactivateUser: (id: number) => post<null>(`/users/${id}/reactivate`, {}),
  changePassword: (current_password: string, new_password: string) => post<null>('/me/password', { current_password, new_password }),
  keys: () => call<ApiKey[]>('/keys'),
  addKey: (name: string) => post<{ id: number; key: string }>('/keys', { name }),
  removeKey: (id: number) => del(`/keys/${id}`),
  schema: () => call<Schema>('/schema'),
  audit: (user: string, before: number, limit: number) =>
    call<AuditRow[]>(`/audit?user=${encodeURIComponent(user)}&before=${before}&limit=${limit}`),
  upload: (file: File) => send_file<Upload>('/uploads', file),
  startBatch: (upload: string, source: string, mapping: Mapping, updates = false) => post<Batch>('/batches', { upload, source, mapping, updates }),
  batches: () => call<Batch[]>('/batches'),
  batch: (id: number) => call<Batch>(`/batches/${id}`),
  quarantine: (id: number) => call<Held[]>(`/batches/${id}/quarantine`),
  fix: (id: number, record: HeldRecord, ssn: string) => post<{ master: number; how: string }>(`/quarantine/${id}/fix`, ssn ? { record, ssn } : { record }),
  drop: (id: number) => call<null>(`/quarantine/${id}/drop`, { method: 'POST' }),
  exportUrl: '/api/export/masters.csv',
  // the problems a search finds, as a file for their source to fix them
  problemsCsvUrl: (s: ProblemSearch) => {
    const p = new URLSearchParams()
    for (const k of ['source', 'field', 'rule', 'severity', 'kind', 'held', 'status'] as const) if (s[k]) p.set(k, s[k])
    if (s.q.trim()) p.set('q', s.q.trim())
    return `/api/quality/problems.csv?${p}`
  },
}
