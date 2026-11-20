// The Lume service's API, typed as its JSON is written in api.lume.

export interface Person {
  id: string
  source: string
  has_ssn: boolean
  first_name: string | null
  last_name: string | null
  dob: string | null
  address: string | null
  city_state: string | null
  zip: string | null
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

export interface MasterDetail {
  master: Master
  records: { record: Person; joined_by: string | null }[]
}

export interface Review {
  id: number
  rule: string
  score: number
  a: Person
  b: Person
  master_a: number
  master_b: number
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
}

export interface NewRecord {
  source_object_id?: string
  ssn?: string
  first_name?: string
  last_name?: string
  dob?: string
  addr_line1?: string
  city?: string
  state?: string
  zip?: string
}

export interface Added {
  id: string
  master: number
  how: string
}

export interface User {
  id: number
  username: string
  role: 'admin' | 'steward' | 'viewer'
}

export interface ApiKey {
  id: number
  name: string
  owner: string
  created_ms: number
  last_used_ms: number | null
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch('/api' + path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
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
  return (text ? JSON.parse(text) : null) as T
}

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })
const del = (path: string) => call<null>(path, { method: 'DELETE' })

export const api = {
  health: () => fetch('/api/health').then((r) => r.ok),
  summary: () => call<Summary>('/summary'),
  masters: (q: string, limit: number, offset: number) =>
    call<{ total: number; masters: Master[] }>(`/masters?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`),
  master: (id: number) => call<MasterDetail>(`/masters/${id}`),
  person: (id: string) => call<Person>(`/people/${encodeURIComponent(id)}`),
  reviews: (limit: number, offset: number) => call<{ total: number; reviews: Review[] }>(`/reviews?limit=${limit}&offset=${offset}`),
  decide: (id: number, decision: 'merge' | 'separate') => post<{ result: string }>(`/reviews/${id}`, { decision }),
  history: (limit = 100) => call<Decided[]>(`/history?limit=${limit}`),
  match: (r: NewRecord) => post<MatchResult>('/match', r),
  add: (r: NewRecord) => post<Added>('/records', r),
  me: () => call<User>('/me'),
  login: (username: string, password: string) => post<User>('/login', { username, password }),
  logout: () => call<null>('/logout', { method: 'POST' }),
  users: () => call<User[]>('/users'),
  addUser: (u: { username: string; password: string; role: string }) => post<User>('/users', u),
  removeUser: (id: number) => del(`/users/${id}`),
  keys: () => call<ApiKey[]>('/keys'),
  addKey: (name: string) => post<{ id: number; key: string }>('/keys', { name }),
  removeKey: (id: number) => del(`/keys/${id}`),
}
