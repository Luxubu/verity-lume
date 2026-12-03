// How the app shows what the service keeps: names title-cased, a city and
// state as "Boston, MA", a rule's code as words.

export function titleCase(s: string | null | undefined): string {
  return (s ?? '').split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

export function fullName(first: string | null, last: string | null): string {
  return [titleCase(first), titleCase(last)].filter(Boolean).join(' ') || 'No name'
}

export function place(cityState: string | null): string {
  if (!cityState) return '—'
  const [city, state] = cityState.split('|')
  return `${titleCase(city.toLowerCase())}, ${state}`
}

export function formatDob(dob: string | null): string {
  if (!dob) return '—'
  const [y, m, d] = dob.split('-')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[Number(m) - 1] ?? m} ${Number(d)}, ${y}`
}

// "SOW_06_FIRST_DOB_FUZZY_ADDR_CITY" → { number: 6, words: "First, DOB, fuzzy address, city" };
// a near miss for a steward, "SOW_03_FUZZY_FIRST_DOB_SSN_NEAR", ends "near miss"
export function ruleParts(code: string): { number: number | null; words: string } {
  const m = /^SOW_(\d+)_(.*)$/.exec(code)
  if (!m) return { number: null, words: code }
  const words = m[2]
    .replace('REVIEW_', '')
    .split('_')
    .map((w) => ({ FIRST: 'first', LAST: 'last', DOB: 'DOB', SSN: 'SSN', ADDR: 'address', CITY: 'city', ZIP: 'ZIP', FUZZY: 'fuzzy', LOOSE: 'loose', CONSERVATIVE: 'close', MBI: 'MBI', HICN: 'HICN', CAGM: 'carrier ids', CARRIER: 'carrier', MEMBER: 'member', ACCT: 'account', NEAR: 'near miss' } as Record<string, string>)[w] ?? w.toLowerCase())
    .join(' ')
  return { number: Number(m[1]), words: words[0].toUpperCase() + words.slice(1) }
}

export function percent(score: number): string {
  return `${Math.round(score * 100)}%`
}

export const SOURCE_COLORS: Record<string, string> = {
  EHR: 'bg-sky-50 text-sky-700 ring-sky-200',
  CLAIMS: 'bg-violet-50 text-violet-700 ring-violet-200',
  CRM: 'bg-amber-50 text-amber-700 ring-amber-200',
  PORTAL: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
}
