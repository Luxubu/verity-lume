import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CheckCircle2, FlaskConical, Lightbulb, Lock, Pencil, Plus, RefreshCw, Trash2, Wand2, XCircle } from 'lucide-react'
import { api, DQ_FIELDS, DQ_SEVERITIES, type DqRule, type Recheck, type RuleRow } from '../api/client'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Modal } from '../components/ui/modal'
import { Tooltip } from '../components/ui/tooltip'
import { useToast } from '../components/ui/toast'
import { Failed, Loading, MasterLink, Page, SourceChip } from '../components/bits'
import { useSession } from '../auth'
import { cn } from '../lib/utils'
import {
  FIELD_LABELS, ID_FIELDS, SEVERITY_WORDS, changedBy, codeFor, consequence, day, guessPreset, moment, outcome, presetOf, presetsFor, sentence,
} from '../lib/rules'

const SEVERITY_TONE: Record<string, string> = {
  fatal: 'bg-danger-50 text-danger-700 ring-danger-100',
  warn: 'bg-amber-50 text-amber-700 ring-amber-200',
  info: 'bg-slate-50 text-slate-600 ring-slate-200',
}

function Severity({ s, says }: { s: DqRule['severity']; says?: string }) {
  const pill = <span className={cn('inline-flex flex-shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset', SEVERITY_TONE[s])} tabIndex={says ? 0 : undefined}>{SEVERITY_WORDS[s].name}</span>
  return says ? <Tooltip content={says}>{pill}</Tooltip> : pill
}

const select = 'h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300'
const label = 'mb-1 block text-xs font-medium text-ink-secondary'

// An on/off switch, as a button.
function Switch({ on, disabled, onChange, name }: { on: boolean; disabled?: boolean; onChange: (on: boolean) => void; name: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${name}: ${on ? 'on' : 'off'}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn('relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-50',
        on ? 'bg-brand-600' : 'bg-slate-300')}
    >
      <span className={cn('inline-block h-4 w-4 rounded-full bg-white shadow transition-transform', on ? 'translate-x-4' : 'translate-x-0.5')} />
    </button>
  )
}

// ---- the records checked again

// why every record was checked again, in plain words: the server says
// "rule <code> saved", "rule <code> removed" or "asked for by <name>"
function why(reason: string, rules: RuleRow[]): string {
  const m = /^rule (\S+) (saved|removed)$/.exec(reason)
  if (m) {
    const r = rules.find((x) => x.code === m[1])
    const named = r ? `“${sentence(r as unknown as DqRule)}”` : ''
    return m[2] === 'removed' ? `a rule was deleted${named ? `: ${named}` : ''}`
      : named ? `this rule was changed: ${named}` : 'a rule was changed'
  }
  const asked = /^asked for by (.+)$/.exec(reason)
  return asked ? `${asked[1]} asked for it` : reason
}

function RecheckBar({ r, isAdmin, rules }: { r: Recheck | null | undefined; isAdmin: boolean; rules: RuleRow[] }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const ask = useMutation({
    mutationFn: api.recheck,
    onSuccess: () => {
      toast({ title: 'Checking every record again', description: 'Problems and set-aside ids update as it goes.' })
      client.invalidateQueries({ queryKey: ['quality'] })
    },
  })
  const going = r && (r.state === 'queued' || r.state === 'running')
  const share = r?.total ? Math.min(100, Math.round((100 * r.done) / r.total)) : 0
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
        <RefreshCw className={cn('h-5 w-5 flex-shrink-0 text-brand-600', going && 'animate-spin')} />
        <div className="min-w-0 flex-1 text-sm">
          {!r ? (
            <span className="text-ink-secondary">The records are checked as they come in. When a rule changes, every record kept is checked again, in the background.</span>
          ) : going ? (
            <>
              <div className="font-medium text-ink">Checking every record again{r.total ? `: ${r.done.toLocaleString()} of ${r.total.toLocaleString()}` : ''}</div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-brand-600 transition-all" style={{ width: `${share}%` }} /></div>
              <div className="mt-1 text-xs text-ink-muted">Because {why(r.reason, rules)}. Nothing is merged or split.</div>
            </>
          ) : r.state === 'failed' ? (
            <span className="text-danger-700">The last check of every record failed: {r.error}</span>
          ) : (
            <span className="text-ink-secondary">
              <span title={moment(r.finished_ms)}>Every record was checked again on {day(r.finished_ms)}</span>, because {why(r.reason, rules)}.
              {r.changed > 0
                ? ` ${r.changed.toLocaleString()} ${r.changed === 1 ? 'record had an id' : 'records had ids'} start or stop being used for matching (an id a rule finds wrong is kept, but not matched on).`
                : ' No record changed.'}
            </span>
          )}
        </div>
        {isAdmin && (
          <Button variant="outline" size="sm" disabled={!!going || ask.isPending} onClick={() => ask.mutate()}>
            <RefreshCw className={cn('h-3.5 w-3.5', (going || ask.isPending) && 'animate-spin')} /> {going || ask.isPending ? 'Checking…' : 'Check every record again'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

// ---- the editor

const BLANK: DqRule = { code: '', field: 'zip', check: 'format', expr: '^[0-9]{5}(-[0-9]{4})?$', severity: 'warn', source: null, active: true, description: '', preset: 'zip' }

function TryIt({ rule }: { rule: DqRule }) {
  const [value, setValue] = useState('')
  const [shown, setShown] = useState('')
  useEffect(() => { const t = setTimeout(() => setShown(value), 350); return () => clearTimeout(t) }, [value])
  const { data, error, isFetching } = useQuery({
    queryKey: ['try', rule, shown],
    queryFn: () => api.tryRule(rule, shown),
    enabled: shown.trim() !== '',
    retry: false,
  })
  return (
    <div className="rounded-xl border border-border bg-surface-subtle p-3">
      <span className={label}><FlaskConical className="mr-1 inline h-3.5 w-3.5" />Try a value</span>
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={rule.field === 'ssn' ? '123-45-6789' : 'a value, as a source sends it'} />
      <div className="mt-2 min-h-[1.25rem] text-sm" aria-live="polite">
        {shown.trim() === '' ? null : error ? <span className="text-danger-700">{(error as Error).message}</span> : isFetching && !data ? <span className="text-ink-muted">Trying…</span> : data && (
          data.held ? (
            <span className="flex items-start gap-1.5 text-danger-700"><XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />Held before any rule is asked: {data.held}</span>
          ) : data.passes ? (
            <span className="flex items-start gap-1.5 text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
              {data.kind === 'fixed' ? <>Passes once it is read: kept as <code className="font-mono">{data.kept}</code></> : <>Passes{data.kept && data.kept !== shown ? <>, kept as <code className="font-mono">{data.kept}</code></> : ''}</>}
            </span>
          ) : (
            <span className="flex items-start gap-1.5 text-amber-700"><XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />{SEVERITY_WORDS[rule.severity].name}: {data.message}</span>
          )
        )}
      </div>
    </div>
  )
}

function PreviewIt({ rule }: { rule: DqRule }) {
  const look = useMutation({ mutationFn: () => api.previewRule(rule) })
  const p = look.data
  const verb = rule.severity === 'fatal' ? 'hold' : rule.severity === 'warn' ? 'flag' : 'note'
  return (
    <div className="rounded-xl border border-border bg-surface-subtle p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary"><Wand2 className="mr-1 inline h-3.5 w-3.5" />What it would find in the records kept</span>
        <Button type="button" variant="outline" size="sm" disabled={look.isPending} onClick={() => look.mutate()}>{look.isPending ? 'Looking…' : p ? 'Look again' : 'Look'}</Button>
      </div>
      {look.error && <div className="mt-2"><Failed error={look.error} /></div>}
      {p && (
        p.note ? <p className="mt-2 text-sm text-ink-secondary">{p.note}</p> : (
          <div className="mt-2 space-y-2 text-sm">
            <p className="font-medium text-ink">
              It would {verb} {p.flagged.toLocaleString()} of {p.checked.toLocaleString()} records{p.sampled ? `, a random sample of the ${p.of.toLocaleString()} kept` : ''}.
            </p>
            {p.sources.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {p.sources.map((s) => (
                  <li key={s.source} className="flex items-center gap-1.5 text-xs text-ink-secondary"><SourceChip source={s.source} /> {s.flagged.toLocaleString()} of {s.checked.toLocaleString()}</li>
                ))}
              </ul>
            )}
            {p.examples.length > 0 && (
              <ul className="space-y-1 text-xs text-ink-secondary">
                {p.examples.map((e) => (
                  <li key={e.record} className="truncate">
                    {e.master ? <MasterLink id={e.master}>{e.record}</MasterLink> : e.record}
                    {e.value && <> — <code className="font-mono">{e.value}</code></>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      )}
    </div>
  )
}

function Editor({ start, startAdvice, isNew, sources, onDone }: { start: DqRule; startAdvice: string | null; isNew: boolean; sources: string[]; onDone: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [r, setR] = useState<DqRule>(start)
  // what a steward is told to do; a new rule left as it is says its check's
  const [advice, setAdvice] = useState(startAdvice ?? '')
  const [adviceTouched, setAdviceTouched] = useState(!isNew)
  const preset = guessPreset(r)
  const [wordsTouched, setWordsTouched] = useState(!isNew)
  const said = sentence(r)
  const rule: DqRule = useMemo(() => ({
    ...r,
    code: r.code.trim() || codeFor(r.field, preset.id),
    expr: r.check === 'required' ? null : r.expr,
    description: wordsTouched && r.description.trim() ? r.description.trim() : said,
    preset: preset.id,
  }), [r, preset.id, wordsTouched, said])

  const pick = (field: string, presetId: string) => {
    const fits = presetsFor(field)
    const p = fits.find((x) => x.id === presetId) ?? fits[0]
    setR({ ...r, field, check: p.check, expr: p.expr, preset: p.id })
  }
  const range = (r.expr ?? '..').split('..')

  const save = useMutation({
    mutationFn: () => api.saveDqRule(rule, adviceTouched ? advice : undefined),
    onSuccess: () => {
      toast({ title: `Rule saved`, description: 'Every record kept is being checked again.' })
      client.invalidateQueries({ queryKey: ['dq-rules'] })
      client.invalidateQueries({ queryKey: ['quality'] })
      onDone()
    },
  })
  const isId = ID_FIELDS.includes(r.field)

  return (
    <Modal
      title={isNew ? 'A new rule' : 'Change a rule'}
      subtitle={isNew ? 'Pick a field and what it must be.' : rule.code}
      onClose={onDone}
      wide
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
          <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate()}>Save the rule</Button>
        </>
      }
    >
      <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
        <span className="font-medium">{said}</span> — {consequence(r)}{r.source ? `, for ${r.source} only` : ''}.
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className={label}>Field</span>
          <select className={select} value={r.field} onChange={(e) => pick(e.target.value, preset.id)}>
            {DQ_FIELDS.map((f) => <option key={f} value={f}>{FIELD_LABELS[f] ?? f}</option>)}
          </select>
        </label>
        <label>
          <span className={label}>What it checks</span>
          <select className={select} value={preset.id} onChange={(e) => pick(r.field, e.target.value)}>
            {presetsFor(r.field).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        {preset.param === 'range' && (
          <>
            <label>
              <span className={label}>From</span>
              <Input value={range[0] ?? ''} onChange={(e) => setR({ ...r, expr: `${e.target.value}..${range[1] ?? ''}` })} placeholder="1900-01-01" />
            </label>
            <label>
              <span className={label}>To (a date, or today)</span>
              <Input value={range[1] ?? ''} onChange={(e) => setR({ ...r, expr: `${range[0] ?? ''}..${e.target.value}` })} placeholder="today" />
            </label>
          </>
        )}
        {preset.param === 'list' && (
          <label className="sm:col-span-2">
            <span className={label}>The values, separated by commas; capitals aside</span>
            <textarea className={cn(select, 'h-20 py-2 font-mono')} value={r.expr ?? ''} onChange={(e) => setR({ ...r, expr: e.target.value })} />
          </label>
        )}
        {preset.param === 'pattern' && (
          <label className="sm:col-span-2">
            <span className={label}>A regular expression the value, as it is kept, must match</span>
            <Input className="font-mono" value={r.expr ?? ''} onChange={(e) => setR({ ...r, expr: e.target.value })} placeholder="^[0-9]{5}$" />
          </label>
        )}
        {preset.param === 'none' && r.expr && (
          <details className="text-xs text-ink-muted sm:col-span-2">
            <summary className="cursor-pointer">The pattern it uses</summary>
            <code className="mt-1 block break-all font-mono">{r.expr}</code>
          </details>
        )}
      </div>

      <fieldset>
        <legend className={label}>When a record breaks it</legend>
        <div className="grid gap-2">
          {DQ_SEVERITIES.map((s) => (
            <label key={s} className={cn('flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-sm', r.severity === s ? 'border-brand-400 bg-brand-50' : 'border-border')}>
              <input type="radio" name="severity" className="mt-1" checked={r.severity === s} onChange={() => setR({ ...r, severity: s })} />
              <span><Severity s={s} /> <span className="text-ink-secondary">{(isId && SEVERITY_WORDS[s].idDoes) || SEVERITY_WORDS[s].does}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className={label}>Records from</span>
          <select className={select} value={r.source ?? ''} onChange={(e) => setR({ ...r, source: e.target.value || null })}>
            <option value="">every source</option>
            {[...new Set([...sources, ...(r.source ? [r.source] : [])])].map((s) => <option key={s} value={s}>{s} only</option>)}
          </select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm text-ink-secondary">
          <Switch on={r.active} onChange={(on) => setR({ ...r, active: on })} name="The rule" /> {r.active ? 'On' : 'Off'}
        </label>
        <label className="sm:col-span-2">
          <span className={label}>What a steward reads when it finds a problem</span>
          <Input
            value={wordsTouched ? r.description : said}
            onChange={(e) => { setWordsTouched(true); setR({ ...r, description: e.target.value }) }}
          />
        </label>
        <label className="sm:col-span-2">
          <span className={label}>What to do about it</span>
          <textarea
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
            rows={2}
            value={advice}
            onChange={(e) => { setAdviceTouched(true); setAdvice(e.target.value) }}
            placeholder={isNew ? 'Left blank, a ready-made check says what to do itself' : 'e.g. Check the value with the source'}
          />
        </label>
        {isNew && (
          <label className="sm:col-span-2">
            <span className={label}>Code (optional)</span>
            <Input className="font-mono" value={r.code} onChange={(e) => setR({ ...r, code: e.target.value })} placeholder={codeFor(r.field, preset.id)} />
          </label>
        )}
      </div>

      <TryIt rule={rule} />
      <PreviewIt rule={rule} />
      {save.error && <Failed error={save.error} />}
    </Modal>
  )
}

// ---- a rule, as a line

function RuleLine({ r, isAdmin, onEdit, onRemove, onTurn }: {
  r: RuleRow
  isAdmin: boolean
  onEdit: () => void
  onRemove: () => void
  onTurn: (on: boolean) => void
}) {
  const asRule = r as unknown as DqRule
  const by = changedBy(r.updated_by)
  return (
    <li className={cn('flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start', !r.active && 'opacity-60')}>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 text-sm font-medium text-ink">
            {r.built_in ? r.description : sentence(asRule)}
            {r.source && <span className="ml-1.5 align-middle"><SourceChip source={r.source} /></span>}
          </div>
          <Severity s={r.severity} says={outcome(asRule)} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-muted">
          {r.built_in ? <span className="flex items-center gap-1"><Lock className="h-3 w-3" /> Always checked</span>
            : by && <span title={moment(r.updated_at)}>{by} · {day(r.updated_at)}</span>}
          {!r.active && <span>· <span className="font-medium">Off</span></span>}
          <span aria-hidden>·</span>
          <Tooltip content={<>Rule id: <span className="font-mono">{r.code}</span></>}>
            <Link className="hover:text-brand-700 hover:underline" to={`/quality/problems?rule=${encodeURIComponent(r.code)}`}>What it found</Link>
          </Tooltip>
        </div>
        {r.advice && (
          <p className="mt-2 flex gap-1.5 rounded-md border-l-2 border-brand-200 bg-surface-muted/60 px-2.5 py-1.5 text-xs text-ink-secondary">
            <Lightbulb className="mt-px h-3.5 w-3.5 flex-shrink-0 text-brand-600" aria-hidden />
            <span><span className="font-medium text-ink">What to do:</span> {r.advice}</span>
          </p>
        )}
      </div>
      {!r.built_in && (
        <div className="flex items-center gap-2 sm:pt-0.5">
          <Tooltip content={r.active ? 'Turn this rule off' : 'Turn this rule on'}>
            <span className="inline-flex"><Switch on={r.active} disabled={!isAdmin} onChange={onTurn} name={sentence(asRule)} /></span>
          </Tooltip>
          {isAdmin && (
            <div className="ml-1 flex items-center gap-0.5 border-l border-border pl-2">
              <Tooltip content="Edit rule">
                <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit the rule: ${sentence(asRule)}`}><Pencil className="h-3.5 w-3.5" /></Button>
              </Tooltip>
              <Tooltip content="Delete rule">
                <Button variant="ghost" size="sm" className="text-ink-muted hover:bg-danger-50 hover:text-danger-700" onClick={onRemove}
                  aria-label={`Delete the rule: ${sentence(asRule)}`}><Trash2 className="h-3.5 w-3.5" /></Button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export default function DataQuality() {
  const { isAdmin } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const [editing, setEditing] = useState<DqRule | null>(null)
  const [editingAdvice, setEditingAdvice] = useState<string | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [removing, setRemoving] = useState<RuleRow | null>(null)
  const { data, error, isLoading } = useQuery({ queryKey: ['dq-rules'], queryFn: api.dqRules })
  const summary = useQuery({
    queryKey: ['quality', 'summary', ''],
    queryFn: () => api.qualitySummary(''),
    refetchInterval: (q) => {
      const s = q.state.data?.recheck?.state
      return s === 'queued' || s === 'running' ? 1500 : false
    },
  })
  const sources = (summary.data?.sources ?? []).map((s) => s.source)
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['dq-rules'] })
    client.invalidateQueries({ queryKey: ['quality'] })
  }
  const remove = useMutation({
    mutationFn: (code: string) => api.removeDqRule(code),
    onSuccess: () => { toast({ title: 'Rule deleted', description: 'Every record kept is being checked again.' }); setRemoving(null); refresh() },
  })
  const turn = useMutation({
    mutationFn: (r: DqRule) => api.saveDqRule(r),
    onSuccess: (_, r) => { toast({ title: `Rule ${r.active ? 'turned on' : 'turned off'}`, description: 'Every record kept is being checked again.' }); refresh() },
  })
  const asRule = (r: RuleRow): DqRule => ({
    code: r.code, field: r.field, check: r.check as DqRule['check'], expr: r.expr, severity: r.severity, source: r.source, active: r.active,
    description: r.description, preset: r.preset ?? guessPreset(r as unknown as DqRule).id,
  })

  const groups = useMemo(() => {
    const ours = (data ?? []).filter((r) => !r.built_in)
    const byField = DQ_FIELDS.map((f) => ({ field: f, rules: ours.filter((r) => r.field === f) })).filter((g) => g.rules.length > 0)
    return { byField, builtIns: (data ?? []).filter((r) => r.built_in) }
  }, [data])

  return (
    <Page
      title="Rules"
      subtitle="What every record is checked for as it comes in — from a file, the API or the Add a record page — and what happens when one breaks a rule."
      actions={isAdmin && <Button onClick={() => { setIsNew(true); setEditingAdvice(null); setEditing({ ...BLANK }) }}><Plus className="h-4 w-4" /> A rule</Button>}
    >
      <RecheckBar r={summary.data?.recheck} isAdmin={isAdmin} rules={data ?? []} />
      {(turn.error || remove.error) && <Failed error={turn.error ?? remove.error} />}
      {error ? <Failed error={error} /> : isLoading || !data ? <Loading /> : (
        <>
          {groups.byField.map((g) => (
            <Card key={g.field} className="overflow-hidden">
              <div className="flex items-baseline gap-2 border-b border-border px-5 py-3">
                <span className="text-sm font-semibold text-ink">{FIELD_LABELS[g.field] ?? g.field}</span>
                <span className="text-xs text-ink-muted">
                  {g.rules.length} {g.rules.length === 1 ? 'rule' : 'rules'}
                  {g.rules.some((r) => !r.active) ? ` · ${g.rules.filter((r) => !r.active).length} off` : ''}
                </span>
              </div>
              <ul className="divide-y divide-border">
                {g.rules.map((r) => (
                  <RuleLine
                    key={r.code}
                    r={r}
                    isAdmin={isAdmin}
                    onEdit={() => { setIsNew(false); setEditingAdvice(r.advice ?? null); setEditing(asRule(r)) }}
                    onRemove={() => setRemoving(r)}
                    onTurn={(on) => turn.mutate({ ...asRule(r), active: on })}
                  />
                ))}
              </ul>
            </Card>
          ))}
          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-3">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-ink">Always checked</span>
                <span className="text-xs text-ink-muted">{groups.builtIns.length} rules</span>
              </div>
              <div className="text-xs text-ink-muted">What can't be read at all holds a record, whatever the rules above say. These can't be changed.</div>
            </div>
            <ul className="divide-y divide-border">
              {groups.builtIns.map((r) => <RuleLine key={r.code} r={r} isAdmin={false} onEdit={() => {}} onRemove={() => {}} onTurn={() => {}} />)}
            </ul>
          </Card>
        </>
      )}
      {editing && <Editor key={editing.code || 'new'} start={editing} startAdvice={editingAdvice} isNew={isNew} sources={sources} onDone={() => setEditing(null)} />}
      {removing && (
        <Modal
          title="Delete this rule?"
          subtitle={sentence(asRule(removing))}
          onClose={() => setRemoving(null)}
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setRemoving(null)}>Keep it</Button>
              <Button variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(removing.code)}>Delete it</Button>
            </>
          }
        >
          <p className="text-sm text-ink-secondary">
            “{sentence(asRule(removing))}” will no longer be checked. Every record kept is checked again: what this rule found goes, and any id it set aside is matched on again.
            To stop it for a while instead, turn it off.
          </p>
        </Modal>
      )}
    </Page>
  )
}
