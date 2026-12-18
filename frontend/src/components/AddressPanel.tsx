import { CircleAlert, CircleCheck, MapPin } from 'lucide-react'
import type { Person } from '../api/client'
import { Modal } from './ui/modal'
import { SourceChip } from './bits'
import { formatAddress, place } from '../lib/format'

// How one record's address was cleansed: as its source sent it, the USPS's
// standard form the app keeps and matches on, and the parts it reads.
export function AddressPanel({ p, onClose }: { p: Person; onClose: () => void }) {
  const parts = p.address_parts
  const readable = parts?.status === 'parsed'
  const unit = parts && (parts.secondary || [parts.unit_type, parts.unit].filter(Boolean).join(' '))
  const named: [string, string | null | undefined][] = parts
    ? parts.po_box
      ? [['PO box', parts.po_box]]
      : [
          ['Number', parts.number],
          ['Direction', parts.predir ?? parts.postdir],
          ['Street', parts.street],
          ['Suffix', parts.suffix],
          ['Unit', unit || null],
        ]
    : []
  return (
    <Modal title="Address" subtitle={`${p.source} record ${p.id.split('-').slice(1).join('-')}`} onClose={onClose}>
      <div className="flex items-center gap-2"><SourceChip source={p.source} /><span className="text-sm text-ink-secondary">{place(p.city_state)} {p.zip ?? ''}</span></div>
      <ol className="space-y-3">
        <Step n={1} label="As sent">
          {p.address_as_sent ? (
            <span className="font-mono text-sm text-ink">{p.address_as_sent}</span>
          ) : (
            <span className="text-sm text-ink-muted">Not kept: this record came before the app kept addresses as sent</span>
          )}
        </Step>
        <Step n={2} label="Standard">
          <span className="text-sm font-medium text-ink">{p.address ? formatAddress(p.address) : '—'}</span>
          {p.address && <span className="mt-0.5 block font-mono text-xs text-ink-muted">{p.address}</span>}
        </Step>
        <Step n={3} label="Parts">
          {readable ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {named.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd className={v ? 'font-medium text-ink' : 'text-ink-disabled'}>{v ? formatAddress(v) : 'none'}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <span className="text-sm text-ink-muted">No parts: it couldn’t be read</span>
          )}
        </Step>
      </ol>
      {readable ? (
        <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <CircleCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
          Read into its parts. Rules 6 and 7 compare it part by part: the same number, and street, suffix, direction and unit agreeing where both have one.
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <CircleAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
          Couldn’t be read as a house number and a street, or a PO box. Rules 6 and 7 compare it as a whole line. Check it with the source: it may be missing its number, or be a place name or a foreign address.
        </p>
      )}
    </Modal>
  )
}

function Step({ n, label, children }: { n: number; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-surface-subtle text-[11px] font-semibold text-ink-secondary">{n}</span>
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</div>
        <div className="mt-0.5">{children}</div>
      </div>
    </li>
  )
}

// The record's address as a button that opens the panel.
export function AddressButton({ p, onOpen, className }: { p: Person; onOpen: () => void; className?: string }) {
  if (!p.address) return <span className={className}>—</span>
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group inline-flex items-start gap-1 text-left hover:text-brand-700 ${className ?? ''}`}
      title={p.address_as_sent ? `As sent: ${p.address_as_sent}. Click to see how it was cleansed` : 'Click to see how it was cleansed'}
    >
      <MapPin className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-ink-disabled group-hover:text-brand-600" />
      <span className="underline decoration-dotted decoration-ink-disabled underline-offset-2 group-hover:decoration-brand-400">{formatAddress(p.address)}</span>
      {p.address_parts?.status === 'unreadable' && <CircleAlert className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-500" aria-label="Couldn't be read into parts" />}
    </button>
  )
}
