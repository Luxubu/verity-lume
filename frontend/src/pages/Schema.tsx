// Schema — how the database is laid out, read from the database itself:
// a column of tables for each area, a card per table that opens to its
// columns, and a line for each link between tables. Hovering a table
// highlights its links and the tables at their other ends.
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, KeyRound, Link2 } from 'lucide-react'
import { api, type Schema as SchemaData, type SchemaLink, type SchemaTable } from '../api/client'
import { Card } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Failed, Loading, Page } from '../components/bits'
import { useSession } from '../auth'
import { cn } from '../lib/utils'

const SUBTITLE = 'How the data is stored, read from the database itself. Click a table to see its columns; point at one to see what it links to.'

// Each area's colour, left to right as a record goes through.
const TONE: Record<string, { head: string; dot: string }> = {
  'Loading': { head: 'bg-emerald-600', dot: 'bg-emerald-600' },
  'Records & matching': { head: 'bg-indigo-600', dot: 'bg-indigo-600' },
  'Golden record': { head: 'bg-amber-500', dot: 'bg-amber-500' },
  'Quality': { head: 'bg-rose-600', dot: 'bg-rose-600' },
  'Sign-in & audit': { head: 'bg-slate-600', dot: 'bg-slate-600' },
  'System': { head: 'bg-sky-600', dot: 'bg-sky-600' },
}
const tone = (area: string) => TONE[area] ?? { head: 'bg-slate-400', dot: 'bg-slate-400' }

// "mdm.person" reads "person"; the schema shows small under it.
function split(name: string) {
  const at = name.indexOf('.')
  return at < 0 ? { schema: '', table: name } : { schema: name.slice(0, at), table: name.slice(at + 1) }
}

interface Drawn { key: string; path: string; one: { x: number; y: number }; many: { x: number; y: number }; link: SchemaLink }

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const dx = Math.abs(x2 - x1) * 0.5 + 24
  const out = x1 < x2 ? dx : -dx
  return `M ${x1} ${y1} C ${x1 + out} ${y1}, ${x2 - out} ${y2}, ${x2} ${y2}`
}

export default function Schema() {
  const { user: me } = useSession()
  if (me.role !== 'admin') {
    return (
      <Page title="Schema" subtitle={SUBTITLE}>
        <Card className="py-16 text-center text-sm text-ink-muted">Only an admin sees how the database is laid out; you are a {me.role}.</Card>
      </Page>
    )
  }
  return <SchemaPage />
}

function SchemaPage() {
  const { data, error, isLoading } = useQuery({ queryKey: ['schema'], queryFn: api.schema })
  if (isLoading) return <Page title="Schema" subtitle={SUBTITLE}><Loading /></Page>
  if (error || !data) return <Page title="Schema" subtitle={SUBTITLE}><Failed error={error} /></Page>
  return <Diagram schema={data} />
}

function Diagram({ schema }: { schema: SchemaData }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [hovered, setHovered] = useState<string | null>(null)
  const cards = useRef(new Map<string, HTMLDivElement>())
  const canvas = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState<Drawn[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })

  const byArea = useMemo(() => {
    const m = new Map<string, SchemaTable[]>()
    for (const a of schema.areas) m.set(a, [])
    for (const t of schema.tables) m.get(t.area)?.push(t)
    return m
  }, [schema])

  // Links between two different tables; a table pointing at itself (an
  // unmerge naming the merge it reverses) has no line to draw.
  const links = useMemo(() => schema.links.filter((l) => l.from_table !== l.to_table), [schema])
  const linkedCols = useMemo(() => {
    const m = new Map<string, SchemaLink>()
    for (const l of schema.links) m.set(`${l.from_table}.${l.column}`, l)
    return m
  }, [schema])

  const near = useMemo(() => {
    const s = new Set<string>()
    if (!hovered) return s
    for (const l of links) {
      if (l.from_table === hovered) s.add(l.to_table)
      if (l.to_table === hovered) s.add(l.from_table)
    }
    return s
  }, [hovered, links])

  const toggle = (name: string) => setOpen((prev) => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    return next
  })

  const draw = useCallback(() => {
    const c = canvas.current
    if (!c) return
    const box = c.getBoundingClientRect()
    const at = (el: HTMLDivElement) => {
      const r = el.getBoundingClientRect()
      return { x: r.left - box.left + c.scrollLeft, y: r.top - box.top + c.scrollTop, w: r.width, h: r.height }
    }
    const out: Drawn[] = []
    for (const l of links) {
      const oneEl = cards.current.get(l.to_table)
      const manyEl = cards.current.get(l.from_table)
      if (!oneEl || !manyEl) continue
      const o = at(oneEl)
      const m = at(manyEl)
      const sameColumn = Math.abs(o.x - m.x) < 4
      // Between columns, leave from the facing edges; within one, loop out to the right.
      const oneLeft = o.x + o.w / 2 <= m.x + m.w / 2
      const x1 = sameColumn ? o.x + o.w : oneLeft ? o.x + o.w : o.x
      const x2 = sameColumn ? m.x + m.w : oneLeft ? m.x : m.x + m.w
      const y1 = o.y + Math.min(18, o.h / 2)
      const y2 = m.y + Math.min(18, m.h / 2)
      const path = sameColumn
        ? `M ${x1} ${y1} C ${x1 + 40} ${y1}, ${x2 + 40} ${y2}, ${x2} ${y2}`
        : bezier(x1, y1, x2, y2)
      const off = 9
      out.push({
        key: `${l.from_table}.${l.column}`,
        path,
        one: { x: x1 + (sameColumn || oneLeft ? off : -off), y: y1 },
        many: { x: x2 + (sameColumn || !oneLeft ? off : -off), y: y2 },
        link: l,
      })
    }
    setSize({ w: c.scrollWidth, h: c.scrollHeight })
    setDrawn(out)
  }, [links])

  useLayoutEffect(() => {
    const id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [open, draw])

  useLayoutEffect(() => {
    const c = canvas.current
    if (!c) return
    const ro = new ResizeObserver(() => requestAnimationFrame(draw))
    ro.observe(c)
    return () => ro.disconnect()
  }, [draw])

  const declared = schema.links.filter((l) => l.declared).length
  const allOpen = open.size === schema.tables.length

  return (
    <Page
      title="Schema"
      subtitle={SUBTITLE}
      wide
      actions={
        <Button variant="outline" size="sm" onClick={() => setOpen(allOpen ? new Set() : new Set(schema.tables.map((t) => t.name)))}>
          {allOpen ? 'Close all' : 'Open all'}
        </Button>
      }
    >
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface-muted/60 px-4 py-2.5 text-xs text-ink-secondary">
          <span className="font-medium text-ink">{schema.tables.length} tables · {schema.links.length} links</span>
          {schema.areas.map((a) => (
            <span key={a} className="inline-flex items-center gap-1.5">
              <span className={cn('h-2 w-2 rounded-full', tone(a).dot)} />{a}
            </span>
          ))}
          <span className="ml-auto inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-muted">
            <span className="inline-flex items-center gap-1"><KeyRound className="h-3 w-3 text-amber-500" /> key</span>
            <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3 text-indigo-500" /> links to</span>
            <span className="inline-flex items-center gap-1.5"><svg width="22" height="6"><line x1="0" y1="3" x2="22" y2="3" stroke="#94a3b8" strokeWidth="1.5" /></svg> foreign key ({declared})</span>
            <span className="inline-flex items-center gap-1.5"><svg width="22" height="6"><line x1="0" y1="3" x2="22" y2="3" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" /></svg> kept by the app ({schema.links.length - declared})</span>
            <span>1 → N: one row to many</span>
          </span>
        </div>

        <div ref={canvas} className="relative overflow-auto bg-surface-muted/30" style={{ maxHeight: 'calc(100vh - 15rem)', minHeight: '28rem' }}>
          <svg className="pointer-events-none absolute left-0 top-0" width={size.w} height={size.h} style={{ zIndex: 0 }} aria-hidden>
            <defs>
              <marker id="schema-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                <path d="M0,1 L5,3.5 L0,6 Z" fill="#94a3b8" />
              </marker>
              <marker id="schema-arrow-hi" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                <path d="M0,1 L5,3.5 L0,6 Z" fill="#6366f1" />
              </marker>
            </defs>
            {drawn.map((d) => {
              const lit = hovered !== null && (d.link.from_table === hovered || d.link.to_table === hovered)
              const dim = hovered !== null && !lit
              const stroke = lit ? '#6366f1' : '#cbd5e1'
              const label = lit ? '#4f46e5' : '#94a3b8'
              return (
                <g key={d.key} opacity={dim ? 0.15 : 1}>
                  <path d={d.path} fill="none" stroke={stroke} strokeWidth={lit ? 1.75 : 1.25}
                    strokeDasharray={d.link.declared ? undefined : '5 4'}
                    markerEnd={lit ? 'url(#schema-arrow-hi)' : 'url(#schema-arrow)'} />
                  <text x={d.one.x} y={d.one.y - 4} textAnchor="middle" fill={label} fontSize="9" fontWeight="700">1</text>
                  <text x={d.many.x} y={d.many.y - 4} textAnchor="middle" fill={label} fontSize="9" fontWeight="700">N</text>
                </g>
              )
            })}
          </svg>

          <div className="relative flex gap-10 p-6" style={{ zIndex: 1 }}>
            {schema.areas.map((area) => (
              <div key={area} className="flex w-56 flex-shrink-0 flex-col">
                <div className={cn('mb-3 rounded-md py-1 text-center text-[10px] font-semibold uppercase tracking-widest text-white', tone(area).head)}>
                  {area}
                </div>
                <div className="flex flex-col gap-2.5">
                  {(byArea.get(area) ?? []).map((t) => (
                    <TableCard
                      key={t.name}
                      table={t}
                      head={tone(area).head}
                      isOpen={open.has(t.name)}
                      onToggle={() => toggle(t.name)}
                      lit={hovered === t.name || near.has(t.name)}
                      dim={hovered !== null && hovered !== t.name && !near.has(t.name)}
                      onHover={(on) => setHovered(on ? t.name : null)}
                      linked={linkedCols}
                      cardRef={(el) => {
                        if (el) cards.current.set(t.name, el)
                        else cards.current.delete(t.name)
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </Page>
  )
}

function TableCard({ table, head, isOpen, onToggle, lit, dim, onHover, linked, cardRef }: {
  table: SchemaTable
  head: string
  isOpen: boolean
  onToggle: () => void
  lit: boolean
  dim: boolean
  onHover: (on: boolean) => void
  linked: Map<string, SchemaLink>
  cardRef: (el: HTMLDivElement | null) => void
}) {
  const { schema, table: name } = split(table.name)
  return (
    <div
      ref={cardRef}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cn(
        'overflow-hidden rounded-lg border bg-surface shadow-sm transition',
        lit ? 'border-indigo-300 ring-2 ring-indigo-200' : 'border-border hover:shadow-md',
        dim && 'opacity-50',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-start gap-2 px-3 py-2 text-left"
        title={table.about || undefined}
      >
        <span className={cn('mt-1 h-2.5 w-1 flex-shrink-0 rounded-full', head)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-[13px] font-semibold text-ink">{name}</span>
          <span className="block text-[11px] text-ink-muted">{schema} · {table.columns.length} columns</span>
        </span>
        {isOpen ? <ChevronDown className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-ink-muted" /> : <ChevronRight className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-ink-muted" />}
      </button>
      {isOpen && (
        <div className="border-t border-border">
          {table.about && <p className="px-3 pt-2 text-[11px] leading-snug text-ink-secondary">{table.about}</p>}
          <ul className="px-3 py-2 space-y-0.5">
            {table.columns.map((c) => {
              const l = linked.get(`${table.name}.${c.name}`)
              return (
                <li key={c.name} className="flex items-center gap-1.5 text-[11px] leading-5">
                  <span className="flex w-3.5 flex-shrink-0 justify-center">
                    {c.pk ? <KeyRound className="h-3 w-3 text-amber-500" aria-label="key" />
                      : l ? <Link2 className="h-3 w-3 text-indigo-500" aria-label="links to" /> : null}
                  </span>
                  <span className={cn('truncate font-mono', c.pk ? 'font-semibold text-amber-700' : l ? 'text-indigo-700' : 'text-ink')}>{c.name}</span>
                  <span className="ml-auto flex-shrink-0 text-ink-muted"
                    title={`${c.kind}${c.nullable ? ', may be empty' : ', always filled'}${l ? ` · links to ${l.to_table}${l.declared ? ' (foreign key)' : ' (kept by the app)'}` : ''}`}>
                    {l ? `→ ${split(l.to_table).table}` : c.kind}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
