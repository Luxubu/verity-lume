import { createContext, useContext, useState } from 'react'
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, LogIn, ShieldCheck } from 'lucide-react'
import { api, ApiError, type User } from './api/client'
import { Input } from './components/ui/input'
import { Button } from './components/ui/button'

interface Session {
  user: User
  mayDecide: boolean
  isAdmin: boolean
  signOut: () => void
}

// Forget what was read under the old session, and show the sign-in page.
export function signedOut(client: QueryClient) {
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  client.setQueryData(['me'], null)
}

const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside the signed-in app')
  return s
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const login = useMutation({ mutationKey: ['login'], mutationFn: () => api.login(username, password), onSuccess: onDone })
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">Verity</span>
          <span className="text-sm font-medium text-slate-500">on Lume</span>
        </div>
        <form
          className="space-y-4 rounded-2xl border border-slate-800 bg-white p-6 shadow-modal"
          onSubmit={(e) => {
            e.preventDefault()
            login.mutate()
          }}
        >
          <div>
            <h1 className="text-base font-semibold text-ink">Sign in</h1>
            <p className="mt-1 text-sm text-ink-secondary">to the master records and the review queue.</p>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Username</span>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Password</span>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {login.error && (
            <p className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">{login.error instanceof Error ? login.error.message : 'Could not sign in'}</p>
          )}
          <Button type="submit" className="w-full" disabled={login.isPending}>
            {login.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Sign in
          </Button>
        </form>
        <p className="mt-6 text-center text-xs text-slate-500">
          No account, or a password forgotten? An admin adds you, or gives you a new one, on Users;
          or from the command line: <span className="font-mono">lume run -- user password &lt;name&gt;</span>
        </p>
      </div>
    </div>
  )
}

// The app for a signed-in user; the sign-in page for anyone else.
export function SessionGate({ children }: { children: React.ReactNode }) {
  const client = useQueryClient()
  const { data: user, error, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    retry: false,
    staleTime: 60_000,
  })
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }
  const refused = error instanceof ApiError && error.status === 401
  if (!user || refused) {
    return <SignIn onDone={() => client.invalidateQueries()} />
  }
  const session: Session = {
    user,
    mayDecide: user.role !== 'viewer',
    isAdmin: user.role === 'admin',
    signOut: async () => {
      await api.logout().catch(() => null)
      signedOut(client)
    },
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}
