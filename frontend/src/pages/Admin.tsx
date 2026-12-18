import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink } from 'react-router-dom'
import { Copy, Eye, EyeOff, KeyRound, Link2, Link2Off, Pencil, Trash2, UserCheck, UserPlus, UserX, Wand2 } from 'lucide-react'
import { api, type Member } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { useToast } from '../components/ui/toast'
import { Modal } from '../components/ui/modal'
import { Failed, Loading, Page } from '../components/bits'
import { useSession } from '../auth'
import { cn } from '../lib/utils'

const ROLE_STYLE: Record<string, string> = {
  admin: 'bg-brand-50 text-brand-700 ring-brand-200',
  steward: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  viewer: 'bg-slate-50 text-slate-600 ring-slate-200',
}

export function RoleChip({ role }: { role: string }) {
  return <span className={cn('inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', ROLE_STYLE[role])}>{role}</span>
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

type Role = Member['role']

const ROLES: [Role, string][] = [
  ['admin', 'Everything: also keeps the users, the API keys and the rules'],
  ['steward', 'Decides reviews, adds records and loads files'],
  ['viewer', 'Reads the records, the queue and the decisions'],
]

// A password made up in the browser, from its own random source: sixteen
// letters and digits, none that look alike (no 0/O, 1/l/I).
export function madePassword(): string {
  const letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => letters[b % letters.length]).join('')
}

function dateOf(ms: number | null): string {
  return ms ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Never'
}

// A password typed or made up, shown or hidden; one made up is shown, to be
// copied and handed on.
export function PasswordField({ label, value, onChange, canMake, autoComplete = 'new-password' }: {
  label: string
  value: string
  onChange: (v: string) => void
  canMake?: boolean
  autoComplete?: string
}) {
  const [shown, setShown] = useState(false)
  const { toast } = useToast()
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-secondary">{label}</span>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[11rem] flex-1">
          <Input type={shown ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} className={cn('pr-9', shown && 'font-mono')} required />
          <button type="button" className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-ink-muted hover:text-ink" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide the password' : 'Show the password'}>
            {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
        {canMake && (
          <Button type="button" variant="outline" size="sm" className="whitespace-nowrap" onClick={() => { onChange(madePassword()); setShown(true) }}>
            <Wand2 className="h-3.5 w-3.5" /> Make one
          </Button>
        )}
        {canMake && shown && value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => { navigator.clipboard?.writeText(value); toast({ title: 'Copied' }) }} aria-label="Copy the password">
            <Copy className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </label>
  )
}

function RolePicker({ value, onChange, disabled }: { value: Role; onChange: (r: Role) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label="Role">
      {ROLES.map(([code, what]) => (
        <label key={code} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors', value === code ? 'border-brand-300 bg-brand-50/60' : 'border-border hover:bg-surface-muted', disabled && 'cursor-not-allowed opacity-60')}>
          <input type="radio" name="role" className="mt-0.5 h-4 w-4 accent-brand-600" checked={value === code} onChange={() => onChange(code)} disabled={disabled} />
          <span>
            <span className="block"><RoleChip role={code} /></span>
            <span className="mt-1 block text-xs text-ink-muted">{what}</span>
          </span>
        </label>
      ))}
    </div>
  )
}

function AddUserModal({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const { toast } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('steward')
  const sso = useQuery({ queryKey: ['sso'], queryFn: api.sso, staleTime: Infinity })
  const [ssoOnly, setSsoOnly] = useState(false)
  const add = useMutation({
    mutationFn: () => api.addUser(ssoOnly ? { username, role } : { username, password, role }),
    onSuccess: (u) => {
      toast({ title: `Added ${u.username}`, description: ssoOnly ? `as ${u.role}: they sign in with ${sso.data?.label ?? 'single sign-on'}` : `as ${u.role}: hand them their password` })
      client.invalidateQueries({ queryKey: ['users'] })
      onClose()
    },
  })
  return (
    <Modal
      title="Add a user"
      subtitle="Who may sign in, and what they may do"
      onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="add-user" disabled={add.isPending}><UserPlus className="h-4 w-4" /> {add.isPending ? 'Adding…' : 'Add user'}</Button>
      </>}
    >
      <form id="add-user" className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate() }}>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Username</span>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={ssoOnly ? 'e.g. jsmith@example.com' : 'e.g. jsmith'} autoComplete="off" autoFocus required />
          <span className="mt-1 block text-[11px] text-ink-muted">
            Two or more letters, digits, <code>.</code>, <code>_</code>, <code>-</code>, <code>@</code> or <code>+</code>; kept in small letters.
            {ssoOnly && ' Their work email: it finds this account the first time they sign in.'}
          </span>
        </label>
        {sso.data?.enabled && (
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" className="mt-0.5" checked={ssoOnly} onChange={(e) => setSsoOnly(e.target.checked)} />
            <span>Signs in with {sso.data.label} only<span className="block text-xs text-ink-muted">No password here: one can be given later.</span></span>
          </label>
        )}
        {!ssoOnly && <PasswordField label="First password, ten characters or more" value={password} onChange={setPassword} canMake />}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Role</span>
          <RolePicker value={role} onChange={setRole} />
        </div>
        {add.error && <Failed error={add.error} />}
      </form>
    </Modal>
  )
}

function EditUserModal({ user, onClose }: { user: Member; onClose: () => void }) {
  const { user: me } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const itsMe = user.id === me.id
  const [role, setRole] = useState<Role>(user.role)
  const [password, setPassword] = useState('')
  const [setTo, setSetTo] = useState<string | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const done = () => client.invalidateQueries({ queryKey: ['users'] })
  const saveRole = useMutation({
    mutationFn: () => api.setRole(user.id, role),
    onSuccess: (u) => { toast({ title: `${u.username} is now ${u.role === 'admin' ? 'an' : 'a'} ${u.role}` }); done(); onClose() },
  })
  const reset = useMutation({
    mutationFn: () => api.resetPassword(user.id, password),
    onSuccess: () => { toast({ title: `A new password for ${user.username}`, description: 'Their sessions are ended: they sign in with it.' }); setSetTo(password); setPassword(''); done() },
  })
  const deactivate = useMutation({
    mutationFn: () => api.deactivateUser(user.id),
    onSuccess: () => { toast({ title: `Deactivated ${user.username}`, description: 'They are signed out, and their API keys stop working. The audit keeps their name.' }); done(); onClose() },
  })
  const reactivate = useMutation({
    mutationFn: () => api.reactivateUser(user.id),
    onSuccess: () => { toast({ title: `Reactivated ${user.username}`, description: 'They can sign in again, and their API keys work.' }); done(); onClose() },
  })
  const unlink = useMutation({
    mutationFn: () => api.unlinkSso(user.id),
    onSuccess: () => { toast({ title: `${user.username} is no longer linked`, description: 'Their sessions are ended. The next to sign in with their email is linked instead.' }); done(); onClose() },
  })
  const sso = useQuery({ queryKey: ['sso'], queryFn: api.sso, staleTime: Infinity })
  const allow = useMutation({
    mutationFn: () => api.allowSso(user.id),
    onSuccess: () => { toast({ title: `Single sign-on allowed for ${user.username}`, description: 'Their email links them the next time they sign in through it. Their password still works.' }); done(); onClose() },
  })
  return (
    <Modal
      title={`Edit ${user.username}`}
      subtitle={`Added ${dateOf(user.created_ms)} · last signed in ${user.last_login_ms ? dateOf(user.last_login_ms) : 'never'}`}
      onClose={onClose}
      footer={<>
        {!itsMe && (!user.active ? (
          <Button variant="outline" className="mr-auto" onClick={() => reactivate.mutate()} disabled={reactivate.isPending}><UserCheck className="h-4 w-4" /> Reactivate</Button>
        ) : deactivating ? (
          <Button variant="destructive" className="mr-auto" onClick={() => deactivate.mutate()} disabled={deactivate.isPending}><UserX className="h-4 w-4" /> Deactivate {user.username}</Button>
        ) : (
          <Button variant="ghost" className="mr-auto text-danger-600 hover:text-danger-700" onClick={() => setDeactivating(true)}
            title="They can't sign in or use their API keys; the audit and history keep their name. You can reactivate them."><UserX className="h-4 w-4" /> Deactivate</Button>
        ))}
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={() => saveRole.mutate()} disabled={itsMe || role === user.role || saveRole.isPending}>{saveRole.isPending ? 'Saving…' : 'Save role'}</Button>
      </>}
    >
      <div>
        <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Role</span>
        <RolePicker value={role} onChange={setRole} disabled={itsMe} />
        {itsMe && <p className="mt-2 text-xs text-ink-muted">This is you: an admin cannot change their own role, so another admin does.</p>}
        {saveRole.error && <div className="mt-2"><Failed error={saveRole.error} /></div>}
      </div>
      {(user.sso || sso.data?.enabled) && (
        <div className="border-t border-border pt-4">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Single sign-on</span>
          {user.sso ? (
            <>
              <p className="mb-2 text-sm text-ink-secondary">Linked to someone at the identity provider: they sign in there. Unlink when their account there was made anew.</p>
              <Button variant="secondary" size="sm" onClick={() => unlink.mutate()} disabled={unlink.isPending}><Link2Off className="h-3.5 w-3.5" /> {unlink.isPending ? 'Unlinking…' : 'Unlink'}</Button>
              {unlink.error && <div className="mt-2"><Failed error={unlink.error} /></div>}
            </>
          ) : user.for_sso ? (
            <p className="text-sm text-ink-secondary">Not linked yet: the first to sign in at the identity provider with the confirmed email {user.username} is linked to this account.</p>
          ) : !user.username.includes('@') ? (
            <p className="text-sm text-ink-secondary">They sign in with their password. Single sign-on finds an account by its username, an email, and theirs is not one.</p>
          ) : (
            <>
              <p className="mb-2 text-sm text-ink-secondary">They sign in with their password: single sign-on links only an account made for it, or allowed it. Allow it once you know {user.username} is their email at the identity provider; the first to sign in there with it is linked to this account.</p>
              <Button variant="secondary" size="sm" onClick={() => allow.mutate()} disabled={allow.isPending}><Link2 className="h-3.5 w-3.5" /> {allow.isPending ? 'Allowing…' : 'Allow single sign-on'}</Button>
              {allow.error && <div className="mt-2"><Failed error={allow.error} /></div>}
            </>
          )}
        </div>
      )}
      <div className="border-t border-border pt-4">
        <span className="mb-1.5 block text-xs font-medium text-ink-secondary">{user.password ? 'A new password' : 'A password (they have none: they sign in through single sign-on)'}</span>
        {itsMe ? (
          <p className="text-sm text-ink-secondary">Your own is changed on <NavLink to="/change-password" className="font-medium text-brand-700 hover:underline" onClick={onClose}>Change password</NavLink>, with the one you have now.</p>
        ) : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); reset.mutate() }}>
            {setTo && (
              <div className="space-y-2 rounded-lg bg-emerald-50 p-3 ring-1 ring-inset ring-emerald-200">
                <p className="text-xs font-medium text-emerald-900">Set. Hand it to {user.username}: it is not shown again once this closes.</p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-md bg-white px-2 py-1.5 font-mono text-sm text-ink ring-1 ring-emerald-200">{setTo}</code>
                  <Button type="button" variant="outline" size="sm" onClick={() => { navigator.clipboard?.writeText(setTo); toast({ title: 'Copied' }) }} aria-label="Copy the new password"><Copy className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
            )}
            <PasswordField label={user.password ? 'For a password forgotten: ten characters or more' : 'To let them sign in with a password too: ten characters or more'} value={password} onChange={setPassword} canMake />
            {reset.error && <Failed error={reset.error} />}
            <Button type="submit" variant="secondary" size="sm" disabled={!password || reset.isPending}><KeyRound className="h-3.5 w-3.5" /> {reset.isPending ? 'Setting…' : 'Set this password'}</Button>
          </form>
        )}
        {deactivate.error && <div className="mt-2"><Failed error={deactivate.error} /></div>}
        {reactivate.error && <div className="mt-2"><Failed error={reactivate.error} /></div>}
      </div>
    </Modal>
  )
}

export function UsersPage() {
  const { user: me } = useSession()
  const { data, error, isLoading } = useQuery({ queryKey: ['users'], queryFn: api.users })
  const sso = useQuery({ queryKey: ['sso'], queryFn: api.sso, staleTime: Infinity })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Member | null>(null)
  return (
    <Page
      title="Users"
      subtitle="Who may sign in, and what each may do: a viewer reads, a steward also decides reviews and adds records, an admin also keeps the users and keys."
      actions={<Button onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" /> Add user</Button>}
    >
      {error ? <Failed error={error} /> : isLoading ? <Loading /> : (
        <>
          <span className="inline-flex w-fit items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
            {data?.length ?? 0} user{data?.length === 1 ? '' : 's'}
          </span>
          <Card className="overflow-hidden">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>User</TableHeader>
                  <TableHeader>Role</TableHeader>
                  <TableHeader className="hidden sm:table-cell">Added</TableHeader>
                  <TableHeader className="hidden md:table-cell">Last signed in</TableHeader>
                  <TableHeader />
                </TableRow>
              </TableHead>
              <TableBody>
                {data?.map((u) => (
                  <TableRow key={u.id} className={u.active ? undefined : 'opacity-60'}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{u.username[0]?.toUpperCase()}</div>
                        <span className="font-medium text-ink">{u.username}</span>
                        {u.id === me.id && <span className="text-xs text-ink-muted">you</span>}
                        {!u.active && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200" title="Can't sign in or use API keys until an admin reactivates them">Deactivated</span>}
                        {u.sso && <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200" title="Linked to someone at the identity provider">SSO</span>}
                        {!u.sso && u.for_sso && sso.data?.enabled && <span className="rounded-md border border-dashed border-sky-300 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700" title="Not linked yet: their email links them the first time they sign in through single sign-on">SSO</span>}
                        {!u.password && <span className="text-xs text-ink-muted" title="Signs in through single sign-on alone">no password</span>}
                      </div>
                    </TableCell>
                    <TableCell><RoleChip role={u.role} /></TableCell>
                    <TableCell className="hidden sm:table-cell text-ink-secondary">{dateOf(u.created_ms)}</TableCell>
                    <TableCell className="hidden md:table-cell text-ink-secondary">{dateOf(u.last_login_ms)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => setEditing(u)} aria-label={`Edit ${u.username}`}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
      {adding && <AddUserModal onClose={() => setAdding(false)} />}
      {editing && <EditUserModal user={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}

export function KeysPage() {
  const client = useQueryClient()
  const { toast } = useToast()
  const { data, error, isLoading } = useQuery({ queryKey: ['keys'], queryFn: api.keys })
  const [name, setName] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const add = useMutation({
    mutationFn: () => api.addKey(name),
    onSuccess: (k) => {
      setShown(k.key)
      setName('')
      client.invalidateQueries({ queryKey: ['keys'] })
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.removeKey(id),
    onSuccess: () => {
      setShown(null)
      client.invalidateQueries({ queryKey: ['keys'] })
    },
  })
  return (
    <Page title="API keys" subtitle="For programs: sent as an X-API-Key header, each acting as the admin who made it. A key is kept only as its hash, so it is shown once.">
      {shown && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="space-y-3">
            <p className="text-sm font-medium text-amber-900">The new key. Keep it now: it will not be shown again.</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-ink ring-1 ring-amber-200">{shown}</code>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard?.writeText(shown); toast({ title: 'Copied' }) }}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShown(null)}>Done</Button>
            </div>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate() }}>
            <label className="min-w-[12rem] flex-1">
              <span className="mb-1.5 block text-xs font-medium text-ink-secondary">What it is for</span>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="nightly import" required />
            </label>
            <Button type="submit" disabled={add.isPending}><KeyRound className="h-4 w-4" /> Make a key</Button>
          </form>
        </CardContent>
      </Card>
      <Card className="overflow-hidden">
        {error ? <CardContent><Failed error={error} /></CardContent> : isLoading ? <Loading /> : !data?.length ? (
          <CardContent className="text-sm text-ink-muted">No keys yet.</CardContent>
        ) : (
          <Table>
            <TableHead>
              <TableRow><TableHeader>Name</TableHeader><TableHeader>Made by</TableHeader><TableHeader className="hidden sm:table-cell">Made</TableHeader><TableHeader>Last used</TableHeader><TableHeader /></TableRow>
            </TableHead>
            <TableBody>
              {data.map((k) => (
                <TableRow key={k.id}>
                  <TableCell className="font-medium text-ink">{k.name}</TableCell>
                  <TableCell>{k.owner}</TableCell>
                  <TableCell className="hidden sm:table-cell text-ink-secondary">{new Date(k.created_ms).toLocaleDateString()}</TableCell>
                  <TableCell className="text-ink-secondary">{k.last_used_ms ? new Date(k.last_used_ms).toLocaleString() : 'never'}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => remove.mutate(k.id)} aria-label={`Revoke ${k.name}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </Page>
  )
}
