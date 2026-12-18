// How the app shows what the service keeps: names title-cased, a city and
// state as "Boston, MA", a rule's code as words.

export function titleCase(s: string | null | undefined): string {
  return (s ?? '').split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

// A standard address line as people read it, as the service's postal.shown
// does: "123 NW MAIN ST APT 4B" as "123 NW Main St Apt 4B". Directions and
// PO stay in capitals; a word with a digit keeps its capitals but for an
// ordinal's ending ("1st"); the rest are capitalised.
const KEPT = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW', 'PO'])
export function formatAddress(s: string | null | undefined): string {
  return (s ?? '').split(' ').filter(Boolean).map((w) => {
    const up = w.toUpperCase()
    if (KEPT.has(up)) return up
    if (!/\d/.test(up)) return up[0] + up.slice(1).toLowerCase()
    const m = /^(.*\d)(ST|ND|RD|TH)$/.exec(up)
    return m ? m[1] + m[2].toLowerCase() : up
  }).join(' ')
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
    .map((w) => ({ FIRST: 'first', LAST: 'last', DOB: 'DOB', SSN: 'SSN', ADDR: 'address', CITY: 'city', ZIP: 'ZIP', FUZZY: 'fuzzy', LOOSE: 'loose', CONSERVATIVE: 'close', MBI: 'MBI', HICN: 'HICN', CAGM: 'carrier ids', CARRIER: 'carrier', MEMBER: 'member', ACCT: 'account', NEAR: 'near miss', NAME: 'another first name' } as Record<string, string>)[w] ?? w.toLowerCase())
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

// "Dec 17, 2026, 7:19 PM", in the viewer's own time zone
export function dateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

// "3 days ago", "in 2 hours", "just now": how long ago a time was
export function ago(ms: number, now: number = Date.now()): string {
  const s = Math.round((ms - now) / 1000)
  if (Math.abs(s) < 45) return 'just now'
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [['minute', 60], ['hour', 3600], ['day', 86400], ['month', 2592000], ['year', 31536000]]
  let unit: Intl.RelativeTimeFormatUnit = 'minute'
  let size = 60
  for (const [u, n] of steps) if (Math.abs(s) >= n) { unit = u; size = n }
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(s / size), unit)
}
