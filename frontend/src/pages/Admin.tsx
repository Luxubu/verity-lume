import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, Trash2, UserPlus } from 'lucide-react'
import { api } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Button } from '../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { useToast } from '../components/ui/toast'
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

export function UsersPage() {
  const { user: me } = useSession()
  const client = useQueryClient()
  const { toast } = useToast()
  const { data, error, isLoading } = useQuery({ queryKey: ['users'], queryFn: api.users })
  const [form, setForm] = useState({ username: '', password: '', role: 'steward' })
  const add = useMutation({
    mutationFn: () => api.addUser(form),
    onSuccess: (u) => {
      toast({ title: `Added ${u.username}`, description: `as ${u.role}` })
      setForm({ username: '', password: '', role: 'steward' })
      client.invalidateQueries({ queryKey: ['users'] })
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.removeUser(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['users'] }),
    onError: (e) => toast({ title: 'Not removed', description: errorText(e), variant: 'destructive' }),
  })
  return (
    <Page title="Users" subtitle="Who may sign in, and what each may do: a viewer reads, a steward also decides reviews and adds records, an admin also keeps the users and keys.">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 overflow-hidden">
          {error ? <CardContent><Failed error={error} /></CardContent> : isLoading ? <Loading /> : (
            <Table>
              <TableHead>
                <TableRow><TableHeader>Username</TableHeader><TableHeader>Role</TableHeader><TableHeader /></TableRow>
              </TableHead>
              <TableBody>
                {data?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium text-ink">{u.username}{u.id === me.id && <span className="ml-2 text-xs text-ink-muted">you</span>}</TableCell>
                    <TableCell><RoleChip role={u.role} /></TableCell>
                    <TableCell className="text-right">
                      {u.id !== me.id && (
                        <Button variant="ghost" size="sm" onClick={() => remove.mutate(u.id)} aria-label={`Remove ${u.username}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader><CardTitle>Add a user</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate() }}>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Username</span>
                <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Password, ten characters or more</span>
                <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" required />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Role</span>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
                >
                  <option value="viewer">Viewer</option>
                  <option value="steward">Steward</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              {add.error && <Failed error={add.error} />}
              <Button type="submit" className="w-full" disabled={add.isPending}><UserPlus className="h-4 w-4" /> Add</Button>
            </form>
          </CardContent>
        </Card>
      </div>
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
