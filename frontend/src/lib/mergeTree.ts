// A master's merge tree, built from the API's flat answer, and where each
// node of it is drawn: the master on the left, what merged into it to its
// right, so every arrow points left, into its target.
import type { Master, MergeEvent, MergeTree, Person } from '../api/client'

export interface Node {
  key: string
  kind: 'master' | 'group' | 'record' | 'out'
  depth: number
  parent: Node | null
  children: Node[]
  // every record in it
  records: string[]
  // a group's merge; what merged a record in, a rule's join or a steward's
  // merge of it alone, if anything did; an out's unmerge
  event: MergeEvent | null
  person?: Person
  // a record's: when it first arrived, and when it was last changed, if later
  received_ms?: number | null
  updated_ms?: number | null
  // an out's: the master it is in now, and the review that would bring it back
  now?: Master
  review?: number | null
}

// The master a node merged into: its parent's number, a group's being the
// master it was.
export function targetOf(n: Node, master: number): number {
  for (let p = n.parent; p; p = p.parent) if (p.kind === 'group' && p.event?.gone != null) return p.event.gone
  return master
}

export function buildTree(t: MergeTree): Node {
  const events = new Map(t.events.map((e) => [e.id, e]))
  const root: Node = { key: 'master', kind: 'master', depth: 0, parent: null, children: [], records: [], event: null }
  const groups = new Map<number, Node>()
  for (const { record, path, join, received_ms, updated_ms } of t.records) {
    let at = root
    root.records.push(record.id)
    // the path goes from the record out; the tree, from the master in
    for (const id of [...path].reverse()) {
      let g = groups.get(id)
      if (!g) {
        g = { key: `g${id}`, kind: 'group', depth: at.depth + 1, parent: at, children: [], records: [], event: events.get(id) ?? null }
        groups.set(id, g)
        at.children.push(g)
      }
      g.records.push(record.id)
      at = g
    }
    at.children.push({
      key: `r${record.id}`, kind: 'record', depth: at.depth + 1, parent: at, children: [], records: [record.id],
      event: join === null ? null : events.get(join) ?? null, person: record, received_ms, updated_ms,
    })
  }
  // a steward's merge of one record is that record, not a group around it
  const fold = (n: Node) => {
    n.children.forEach(fold)
    n.children = n.children.map((g) => {
      const [only] = g.children
      return g.kind === 'group' && g.children.length === 1 && only.kind === 'record' && !only.event
        ? { ...only, event: g.event, depth: g.depth, parent: n }
        : g
    })
  }
  fold(root)
  // what it began with, then what rules joined, then what stewards merged in
  const rank = (n: Node) => (n.kind === 'group' || n.event?.kind === 'steward' ? 2 : n.event ? 1 : 0)
  const sort = (n: Node) => {
    n.children.sort((a, b) => rank(a) - rank(b) || (a.event?.id ?? 0) - (b.event?.id ?? 0))
    n.children.forEach(sort)
  }
  sort(root)
  for (const o of t.out) {
    root.children.push({
      key: `o${o.event.id}`, kind: 'out', depth: 1, parent: root, children: [], records: o.event.records,
      event: o.event, now: o.master, review: o.review,
    })
  }
  return root
}

export function walk(n: Node): Node[] {
  return [n, ...n.children.flatMap(walk)]
}

export function lineage(n: Node): Set<string> {
  const keys = new Set(walk(n).map((x) => x.key))
  for (let p = n.parent; p; p = p.parent) keys.add(p.key)
  return keys
}

export const NODE_W = 272
export const NODE_H = { master: 140, group: 140, record: 140, out: 140 }
export const GAP_X = 132
const GAP_Y = 16
const PAD = 20

export interface Placed {
  node: Node
  x: number
  y: number
  h: number
}

// Each node's place: a leaf to a row, a parent at the middle of its
// children — but the master near the top, so a tall tree begins with it.
export function layout(root: Node, closed: Set<string>): { placed: Map<string, Placed>; width: number; height: number } {
  const placed = new Map<string, Placed>()
  let next = PAD
  let deepest = 0
  const place = (n: Node) => {
    deepest = Math.max(deepest, n.depth)
    const h = NODE_H[n.kind]
    const x = PAD + n.depth * (NODE_W + GAP_X)
    const kids = closed.has(n.key) ? [] : n.children
    let y = next
    // set before its children, so it comes before them when tabbed through
    placed.set(n.key, { node: n, x, y, h })
    if (kids.length) {
      kids.forEach(place)
      const first = placed.get(kids[0].key)!
      const last = placed.get(kids[kids.length - 1].key)!
      y = Math.max(y, (first.y + last.y + last.h - h) / 2)
      if (n.kind === 'master') y = Math.min(y, PAD + 150)
      next = Math.max(next, y + h + GAP_Y)
    } else {
      next = y + h + GAP_Y
    }
    placed.set(n.key, { node: n, x, y, h })
  }
  place(root)
  return { placed, width: PAD * 2 + (deepest + 1) * NODE_W + deepest * GAP_X, height: next - GAP_Y + PAD }
}
