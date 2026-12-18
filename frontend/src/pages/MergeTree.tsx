import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Anchor, ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Crown, GitMerge, Scissors, Undo2, X, Zap } from 'lucide-react'
import { MergedNote, useFollowMerged } from '@/components/MergedNote'
import { api, type Master, type MergeTree as Tree, type Person } from '../api/client'
import { ConfirmReason, type Side } from '../components/ConfirmReason'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { useToast } from '../components/ui/toast'
import { useSession } from '../auth'
import { Failed, Loading, MasterLink, Page, SourceChip, When } from '../components/bits'
import { dateTime, formatDob, fullName, percent, place, ruleParts, titleCase } from '../lib/format'
import { buildTree, GAP_X, layout, lineage, NODE_W, type Node, type Placed, targetOf, walk } from '../lib/mergeTree'
import { cn } from '../lib/utils'

// what each way of merging looks like, on its badge and on its arrow
const AUTO = { stroke: '#059669', badge: 'bg-emerald-100 text-emerald-800', edge: 'border-emerald-300 text-emerald-800' }
const STEWARD = { stroke: '#4f46e5', badge: 'bg-brand-100 text-brand-800', edge: 'border-brand-300 text-brand-800' }
const FIRST = { stroke: '#64748b', badge: 'bg-slate-200 text-slate-700', edge: 'border-slate-300 text-slate-600' }
const OUT = { stroke: '#d97706', badge: 'bg-amber-100 text-amber-800', edge: 'border-amber-300 text-amber-800' }

function look(n: Node) {
  if (n.kind === 'out') return OUT
  if (n.kind === 'group' || n.event?.kind === 'steward') return STEWARD
  return n.event ? AUTO : FIRST
}

// a master, as the confirmation of a merge shows it
const sideOf = (m: Master): Side => ({
  master: m.id,
  name: m.name || 'No name',
  lines: [
    `Born ${formatDob(m.dob)}`,
    m.address ? [titleCase(m.address), [place(m.city_state), m.zip].filter((v) => v && v !== '—').join(' ')].filter(Boolean).join(', ') : 'No address',
    plural(m.records, 'record'),
  ],
})

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function ruleWords(code: string | null): string {
  if (!code) return ''
  const { number, words } = ruleParts(code)
  return number === null ? words : `Rule ${number}`
}

// A node in a sentence: what it is, and what it merged into.
function sentence(n: Node, master: Master): string {
  const into = `master #${targetOf(n, master.id)}`
  if (n.kind === 'master') return `Master #${master.id} is the target: ${plural(n.records.length, 'record')} make it up.`
  const how = n.event?.rule ? ` by ${ruleWords(n.event.rule)}${n.event.score !== null ? ` (${percent(n.event.score)})` : ''}` : ''
  if (n.kind === 'group') return `Master #${n.event?.gone}, ${plural(n.records.length, 'record')}, was merged into ${into}${how}, decided by ${n.event?.by ?? 'a steward'}.`
  if (n.kind === 'out') return `${n.records.length === 1 ? `${n.records[0]} was` : `${n.records.length} records were`} unmerged from master #${master.id} by ${n.event?.by}, now in master #${n.now?.id}.`
  if (n.event?.kind === 'steward') return `Master #${n.event.gone}, ${n.records[0]} alone, was merged into ${into}${how}, decided by ${n.event.by}.`
  if (n.event) return `${n.records[0]} was merged into ${into}${how}, sent by ${n.event.by}.`
  return `${n.records[0]} is what ${into} began with: nothing merged it in.`
}

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', className)}>{children}</span>
}

interface CardProps {
  at: Placed
  master: Master
  // dimmed: another node is looked at; leaving: the button that takes it out is
  dim: boolean
  lit: boolean
  leaving: boolean
  selected: boolean
  closed: boolean
  mayUnmerge: boolean
  onHot: (key: string | null) => void
  onLeave: (key: string | null) => void
  onSelect: () => void
  onToggle: () => void
  onUnmerge: () => void
  onBack: () => void
}

function NodeCard({ at, master, dim, lit, leaving, selected, closed, mayUnmerge, onHot, onLeave, onSelect, onToggle, onUnmerge, onBack }: CardProps) {
  const n = at.node
  const { badge } = look(n)
  const isMaster = n.kind === 'master'
  const target = targetOf(n, master.id)
  return (
    <div
      className={cn(
        'absolute flex flex-col rounded-xl border bg-surface shadow-card transition-all duration-150',
        isMaster && 'border-2 border-brand-600 bg-brand-900 text-white',
        n.kind === 'group' && 'border-brand-300 bg-brand-50',
        n.kind === 'out' && 'border-2 border-dashed border-amber-400 bg-amber-50',
        lit && !leaving && 'shadow-card-hover ring-2 ring-brand-400',
        selected && !leaving && 'ring-2 ring-brand-600',
        leaving && 'border-dashed border-danger-500 bg-danger-50 ring-2 ring-danger-500',
        dim && 'opacity-30',
        'scroll-mx-4 scroll-mb-[46vh] scroll-mt-28 xl:scroll-mb-4',
      )}
      style={{ left: at.x, top: at.y, width: NODE_W, height: at.h }}
      onMouseEnter={() => onHot(n.key)}
      onMouseLeave={() => onHot(null)}
      data-node={n.key}
    >
      <button
        type="button"
        className="min-h-0 flex-1 rounded-t-xl px-3 pt-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        aria-label={sentence(n, master)}
        aria-pressed={selected}
        onClick={onSelect}
        onFocus={() => onHot(n.key)}
        onBlur={() => onHot(null)}
      >
        <div className="flex items-center justify-between gap-2">
          {isMaster ? (
            <Badge className="bg-white text-brand-800"><Crown className="h-3 w-3" /> Target #{master.id}</Badge>
          ) : n.kind === 'group' || n.event?.kind === 'steward' ? (
            <Badge className={badge}><GitMerge className="h-3 w-3" /> #{n.event?.gone} <Into /> #{target}</Badge>
          ) : n.kind === 'out' ? (
            <Badge className={badge}><Undo2 className="h-3 w-3" /> Unmerged <ArrowRight className="h-3 w-3" /> #{n.now?.id}</Badge>
          ) : n.event ? (
            <Badge className={badge}><Zap className="h-3 w-3" /> Merged <Into /> #{target}</Badge>
          ) : (
            <Badge className={badge}><Anchor className="h-3 w-3" /> First of #{target}</Badge>
          )}
          {n.person && <SourceChip source={n.person.source} />}
          {isMaster && <span className="text-xs font-semibold text-brand-200">{n.records.length} in</span>}
        </div>
        <div className={cn('mt-1.5 truncate text-sm font-semibold', isMaster ? 'text-white' : 'text-ink')}>
          {isMaster ? master.name || 'No name'
            : n.person ? fullName(n.person.first_name, n.person.last_name)
            : n.kind === 'group' ? `${plural(n.records.length, 'record')}, merged as a group`
            : n.now?.name || 'No name'}
        </div>
        <div className={cn('truncate text-[11px]', isMaster ? 'text-brand-200' : 'text-ink-secondary')}>
          {isMaster ? `Born ${formatDob(master.dob)}`
            : n.person ? <><span className="font-mono">{n.records[0]}</span></>
            : n.kind === 'group' ? `by ${n.event?.by ?? '—'}`
            : <span className="font-mono">{n.records.join(', ')}</span>}
        </div>
        <div className={cn('mt-0.5 truncate text-[11px]', isMaster ? 'text-brand-200' : 'text-ink-muted')}>
          {n.person && n.received_ms != null ? (
            <>Received <When ms={n.received_ms} />{n.updated_ms != null && <span title={`Updated ${dateTime(n.updated_ms)}`}> · updated</span>}</>
          ) : n.kind === 'group' && n.event ? (
            <>Merged <When ms={n.event.at_ms} /></>
          ) : n.kind === 'out' && n.event ? (
            <>Unmerged <When ms={n.event.at_ms} /></>
          ) : isMaster ? (
            plural(n.records.length, 'record')
          ) : null}
        </div>
      </button>
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1.5">
        {n.kind === 'group' || isMaster ? (
          n.children.length > 0 ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={!closed}
              className={cn('inline-flex items-center gap-1 rounded-md px-1 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400', isMaster ? 'text-brand-200 hover:text-white' : 'text-ink-secondary hover:text-ink')}
            >
              {closed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {closed ? 'Show' : 'Hide'}
            </button>
          ) : <span />
        ) : n.kind === 'out' ? (
          <Link to={`/masters/${n.now?.id}/tree`} className="text-xs font-medium text-amber-800 hover:underline">See #{n.now?.id}</Link>
        ) : (
          <span className="text-[11px] text-ink-secondary">{formatDob(n.person?.dob ?? null)}</span>
        )}
        {mayUnmerge && n.kind === 'out' && n.review !== null && (
          <Button variant="outline" size="sm" className="bg-white" onClick={onBack} aria-label={`Merge ${n.records.length === 1 ? n.records[0] : `${n.records.length} records`} back into master #${master.id}`}>
            <GitMerge className="h-3.5 w-3.5" /> Merge back
          </Button>
        )}
        {mayUnmerge && (n.kind === 'record' || n.kind === 'group') && (
          <Button
            variant="outline"
            size="sm"
            className="border-danger-100 bg-white text-danger-700 hover:border-danger-500 hover:bg-danger-600 hover:text-white"
            onClick={onUnmerge}
            onMouseEnter={() => onLeave(n.key)}
            onMouseLeave={() => onLeave(null)}
            onFocus={() => onLeave(n.key)}
            onBlur={() => onLeave(null)}
            aria-label={n.kind === 'group' ? `Unmerge the group of ${plural(n.records.length, 'record')} from master #${master.id}` : `Unmerge ${n.records[0]} from master #${master.id}`}
          >
            <Scissors className="h-3.5 w-3.5" />
            {n.kind === 'group' ? `Unmerge all ${n.records.length}` : 'Unmerge'}
          </Button>
        )}
      </div>
    </div>
  )
}

// between a badge's node and its target
function Into() {
  return <ArrowRight className="h-3 w-3" aria-label="into" />
}

// The arrows, each from a node into the one it merged into; an unmerged
// one's points away.
function Edges({ placed, width, height, lit, leaving }: { placed: Map<string, Placed>; width: number; height: number; lit: Set<string> | null; leaving: Set<string> }) {
  return (
    <svg width={width} height={height} className="pointer-events-none absolute left-0 top-0" aria-hidden>
      <defs>
        {[AUTO, STEWARD, FIRST, OUT, { stroke: '#dc2626' }].map(({ stroke }) => (
          <marker key={stroke} id={`head${stroke.slice(1)}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 Z" fill={stroke} />
          </marker>
        ))}
      </defs>
      {[...placed.values()].map(({ node: n, x, y, h }) => {
        const p = n.parent && placed.get(n.parent.key)
        if (!p) return null
        const going = leaving.has(n.key)
        const stroke = going ? '#dc2626' : look(n).stroke
        const on = lit !== null && lit.has(n.key) && lit.has(n.parent!.key)
        // from the target's right side to the node's left
        const [x1, y1, x2, y2] = [p.x + NODE_W + 2, p.y + p.h / 2, x - 2, y + h / 2]
        const mid = x1 + GAP_X * 0.35
        const head = `url(#head${stroke.slice(1)})`
        return (
          <path
            key={n.key}
            d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
            fill="none"
            stroke={stroke}
            strokeWidth={on || going ? 3 : 1.75}
            strokeDasharray={going || n.kind === 'out' ? '6 5' : undefined}
            opacity={lit !== null && !on ? 0.15 : 0.85}
            markerStart={n.kind === 'out' ? undefined : head}
            markerEnd={n.kind === 'out' ? head : undefined}
          />
        )
      })}
    </svg>
  )
}

// What made each merge, on its arrow.
function EdgeLabels({ placed, lit }: { placed: Map<string, Placed>; lit: Set<string> | null }) {
  return (
    <>
      {[...placed.values()].map(({ node: n, x, y, h }) => {
        if (!n.event) return null
        const what = n.kind === 'out' ? 'Unmerged' : n.event.rule ? `${ruleWords(n.event.rule)}${n.event.score !== null ? ` · ${percent(n.event.score)}` : ''}` : 'Steward'
        const when = new Date(n.event.at_ms)
        return (
          <span
            key={n.key}
            title={`${n.event.rule ?? what}, ${dateTime(n.event.at_ms)}`}
            className={cn('absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap rounded-lg border bg-white px-1.5 py-0.5 text-[10px] font-semibold leading-tight tabular-nums transition-opacity', look(n).edge, lit !== null && !lit.has(n.key) && 'opacity-20')}
            style={{ left: x - GAP_X * 0.36, top: y + h / 2 }}
          >
            {what}
            <span className="font-normal text-ink-muted">{when.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <span className="font-normal text-ink-muted">{when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
          </span>
        )
      })}
    </>
  )
}

// A record beside its master, field by field, and how it got there.
function Panel({ node, master, onClose }: { node: Node; master: Master; onClose: () => void }) {
  const p: Person | undefined = node.person
  const rows: [string, string, string][] = p
    ? [
        ['Name', fullName(p.first_name, p.last_name), master.name || '—'],
        ['Born', formatDob(p.dob), formatDob(master.dob)],
        ['Address', titleCase(p.address) || '—', titleCase(master.address) || '—'],
        ['City', place(p.city_state), place(master.city_state)],
        ['ZIP', p.zip ?? '—', master.zip ?? '—'],
      ]
    : []
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex items-center justify-between gap-2">
        <CardTitle>{p ? 'Record and master' : node.kind === 'master' ? 'The master' : node.kind === 'group' ? 'Merged group' : 'Unmerged'}</CardTitle>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-ink-muted hover:text-ink"><X className="h-4 w-4" /></button>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="break-words text-sm text-ink-secondary">{sentence(node, master)}</p>
        {node.event?.reason && <p className="break-words text-sm italic text-ink">“{node.event.reason}”</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {node.received_ms != null && (<><dt className="text-ink-secondary">Received</dt><dd><When ms={node.received_ms} /></dd></>)}
          {node.updated_ms != null && (<><dt className="text-ink-secondary">Updated</dt><dd><When ms={node.updated_ms} /></dd></>)}
          {node.event && (<><dt className="text-ink-secondary">{node.kind === 'out' ? 'Unmerged' : 'Merged'}</dt><dd><When ms={node.event.at_ms} /></dd></>)}
        </dl>
        {p ? (
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-secondary"><th className="w-16 pb-1 font-medium">Field</th><th className="pb-1 font-medium">Record</th><th className="pb-1 font-medium">Master</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(([label, mine, theirs]) => {
                const differs = mine !== '—' && theirs !== '—' && mine !== theirs
                return (
                  <tr key={label} className="align-top">
                    <td className="py-1.5 text-xs text-ink-secondary">{label}</td>
                    <td className={cn('break-words py-1.5 pr-2', differs && 'font-semibold text-amber-700')}>{mine}{differs && <span className="sr-only"> (differs)</span>}</td>
                    <td className="break-words py-1.5 text-ink">{theirs}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <ul className="space-y-1">
            {node.records.map((r) => <li key={r} className="break-all font-mono text-xs text-ink-secondary">{r}</li>)}
          </ul>
        )}
        <Link to={`/masters/${node.kind === 'out' ? node.now?.id : master.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
          Open master #{node.kind === 'out' ? node.now?.id : master.id} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </CardContent>
    </Card>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
      {([['First record', FIRST, false], ['Merged by a rule', AUTO, false], ['Merged by a steward', STEWARD, false], ['Unmerged', OUT, true]] as const).map(([label, { stroke }, dashed]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <svg width="30" height="10" aria-hidden>
            <path d={dashed ? 'M1,5 H22' : 'M8,5 H29'} stroke={stroke} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} />
            <path d={dashed ? 'M22,1 L29,5 L22,9 Z' : 'M8,1 L1,5 L8,9 Z'} fill={stroke} />
          </svg>
          {label}
        </span>
      ))}
    </div>
  )
}

function TreeView({ tree }: { tree: Tree }) {
  const { master } = tree
  const { mayDecide } = useSession()
  const { toast } = useToast()
  const client = useQueryClient()
  const navigate = useNavigate()
  const [hot, setHot] = useState<string | null>(null)
  const [going, setGoing] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [closed, setClosed] = useState<Set<string>>(new Set())
  // the node being confirmed, to unmerge or, an unmerged one, to merge back
  const [asking, setAsking] = useState<Node | null>(null)

  const root = useMemo(() => buildTree(tree), [tree])
  const nodes = useMemo(() => new Map(walk(root).map((n) => [n.key, n])), [root])
  const { placed, width, height } = useMemo(() => layout(root, closed), [root, closed])
  const at = (key: string | null) => (key === null ? null : nodes.get(key) ?? null)
  const hotNode = at(hot) ?? at(selected)
  const lit = hotNode && hotNode.kind !== 'master' ? lineage(hotNode) : null
  const goingNode = asking ? (asking.kind === 'out' ? null : asking) : at(going)
  const leaving = new Set(goingNode ? walk(goingNode).map((n) => n.key) : [])
  const chosen = at(selected)

  // the panel takes room: what it is about stays in sight
  const canvas = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) canvas.current?.querySelector(`[data-node="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [selected])

  const refresh = () => {
    setAsking(null)
    setGoing(null)
    setHot(null)
    setSelected(null)
    for (const key of ['master-tree', 'master', 'master-history', 'masters', 'summary', 'reviews', 'history']) client.invalidateQueries({ queryKey: [key] })
  }
  // refused: it may have changed since it was drawn
  const stale = () => client.invalidateQueries({ queryKey: ['master-tree', master.id] })
  const unmerge = useMutation({
    mutationFn: ({ n, reason }: { n: Node; reason: string }) => api.unmerge(master.id, n.event && (n.kind === 'group' || n.event.kind === 'steward') ? { event: n.event.id } : { record: n.records[0] }, reason),
    onSuccess: (done, { n }) => {
      toast({ title: 'Unmerged', description: done.how })
      // all of it taken out: this master is no more
      if (n.records.length === tree.records.length) navigate(`/masters/${done.master}/tree`, { replace: true })
      refresh()
    },
    onError: stale,
  })
  const back = useMutation({
    mutationFn: ({ n, reason }: { n: Node; reason: string }) => api.merge(n.review!, reason),
    onSuccess: (done, { n }) => {
      toast({ title: 'Merged back', description: done.result })
      // the smaller number is kept
      if (n.now!.id < master.id) navigate(`/masters/${n.now!.id}/tree`, { replace: true })
      refresh()
    },
    onError: stale,
  })
  const ask = (n: Node) => {
    unmerge.reset()
    back.reset()
    setAsking(n)
  }

  const leave = (goingNode: Node) =>
    goingNode.kind === 'group'
      ? `Unmerge takes these ${plural(goingNode.records.length, 'record')} out of master #${master.id} together, as master #${goingNode.event?.gone} if that number is free.`
      : `Unmerge takes ${goingNode.records[0]} out of master #${master.id}, as ${goingNode.event?.kind === 'steward' ? `master #${goingNode.event.gone} if that number is free` : 'a master of its own'}.`
  const said = goingNode
    ? leave(goingNode)
    : hotNode
      ? sentence(hotNode, master)
      : 'Each arrow points at what its node merged into. Hover over a node, or tap it, to follow it.'

  return (
    <div className={cn('grid gap-6', chosen && 'xl:grid-cols-[minmax(0,1fr)_22rem]')}>
      <Card className="min-w-0 overflow-clip">
        {/* stays in sight, so a node far down still says what it is */}
        <div className="sticky top-0 z-10 space-y-2 border-b border-border bg-surface px-4 py-3">
          <Legend />
          <p aria-live="polite" className={cn('min-h-[2.5rem] break-words text-sm sm:min-h-[1.25rem]', goingNode ? 'font-medium text-danger-700' : hotNode ? 'font-medium text-ink' : 'text-ink-secondary')}>{said}</p>
        </div>
        <div className="overflow-x-auto bg-surface-subtle" tabIndex={-1}>
          <div ref={canvas} className="relative mx-auto" style={{ width, height }}>
            <Edges placed={placed} width={width} height={height} lit={lit} leaving={leaving} />
            <EdgeLabels placed={placed} lit={lit} />
            {[...placed.values()].map((p) => (
              <NodeCard
                key={p.node.key}
                at={p}
                master={master}
                lit={lit !== null && lit.has(p.node.key)}
                dim={lit !== null && !lit.has(p.node.key)}
                leaving={leaving.has(p.node.key)}
                selected={selected === p.node.key}
                closed={closed.has(p.node.key)}
                mayUnmerge={mayDecide && (p.node.kind !== 'record' || tree.records.length > 1)}
                onHot={setHot}
                onLeave={setGoing}
                onSelect={() => setSelected(selected === p.node.key ? null : p.node.key)}
                onToggle={() => setClosed((c) => {
                  const next = new Set(c)
                  if (!next.delete(p.node.key)) next.add(p.node.key)
                  return next
                })}
                onUnmerge={() => ask(p.node)}
                onBack={() => ask(p.node)}
              />
            ))}
          </div>
        </div>
      </Card>
      {asking && asking.kind !== 'out' && (
        <ConfirmReason
          title="Undo merge"
          subtitle={asking.event ? `Merge #${asking.event.id}` : asking.records[0]}
          what={`${leave(asking)} A review puts it to a steward, so it can be merged back.`}
          leaving={{ people: tree.records.filter((r) => asking.records.includes(r.record.id)).map((r) => r.record), from: master, records: tree.records.length }}
          example="e.g. The records belong to different people."
          confirm="Confirm unmerge"
          merge={false}
          pending={unmerge.isPending}
          error={unmerge.error}
          onConfirm={(reason) => unmerge.mutate({ n: asking, reason })}
          onClose={() => setAsking(null)}
        />
      )}
      {asking && asking.kind === 'out' && (
        <ConfirmReason
          title="Confirm merge"
          subtitle={`Review #${asking.review}`}
          what={`Every record of master #${Math.max(asking.now!.id, master.id)} will move into master #${Math.min(asking.now!.id, master.id)}. It can be undone here.`}
          sides={asking.now!.id < master.id
            ? { goes: sideOf(master), stays: sideOf(asking.now!) }
            : { goes: sideOf(asking.now!), stays: sideOf(master) }}
          example="Describe why these are the same person…"
          confirm="Confirm merge"
          merge
          pending={back.isPending}
          error={back.error}
          onConfirm={(reason) => back.mutate({ n: asking, reason })}
          onClose={() => setAsking(null)}
        />
      )}
      {chosen && (
        // beside the tree; over its foot where there is no room beside it
        <div className="fixed inset-x-4 bottom-4 z-20 max-h-[42vh] overflow-y-auto rounded-xl shadow-card-hover sm:left-auto sm:w-96 xl:sticky xl:inset-x-auto xl:bottom-auto xl:top-4 xl:max-h-none xl:w-auto xl:self-start xl:shadow-none">
          <Panel node={chosen} master={master} onClose={() => setSelected(null)} />
        </div>
      )}
    </div>
  )
}

const treePath = (n: number) => `/masters/${n}/tree`

export default function MergeTree() {
  const id = Number(useParams().id)
  const { mayDecide } = useSession()
  const { data, error, isLoading } = useQuery({ queryKey: ['master-tree', id], queryFn: () => api.masterTree(id), enabled: Number.isFinite(id) })
  useFollowMerged(data?.merged_from, treePath)
  if (isLoading || data?.merged_from) return <Loading />
  if (error || !data) return <Page title={`Master #${id}`}><Failed error={error ?? 'No such master'} /></Page>
  return (
    <Page
      title={`${data.master.name || 'No name'}: merge tree`}
      subtitle={`What merged into master #${data.master.id}.${mayDecide ? ' Unmerge any record or group; what is taken out can be merged back.' : ''}`}
      actions={<span className="inline-flex items-center gap-1 text-sm"><ArrowLeft className="h-3.5 w-3.5 text-brand-600" /><MasterLink id={data.master.id}>Master #{data.master.id}</MasterLink></span>}
    >
      <MergedNote />
      <TreeView key={data.master.id} tree={data} />
    </Page>
  )
}
