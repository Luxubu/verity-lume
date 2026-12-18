import { createContext, useContext, useState } from 'react'
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Loader2, LogIn, ShieldCheck } from 'lucide-react'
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

// Why single sign-on did not sign someone in, by the word the service sent
// the browser back with (`/?sso=`): never anything the provider said.
const SSO_REFUSED: Record<string, string> = {
  off: 'Single sign-on is not set up here.',
  refused: 'The sign-in was cancelled or refused at the identity provider.',
  expired: 'That sign-in was begun too long ago, or in another browser: try again.',
  'no-account': 'There is no account for that email address here: ask an admin to add you, with your email as the username.',
  unconfirmed: 'The identity provider has not confirmed that email address is yours.',
  elsewhere: 'The account for that email is linked to someone else at the identity provider: ask an admin.',
  password: 'The account for that email signs in with its password here: sign in with it, or ask an admin to allow single sign-on for it.',
  outside: 'That account at the identity provider is not one of the organisation\'s: sign in with your work account.',
  deactivated: 'Your account here was deactivated: ask an admin to reactivate it.',
  failed: 'Single sign-on did not work: try again, or ask an admin to look at the service\'s log.',
}

// The word single sign-on came back with, if any, taken out of the address
// so a reload does not show it again.
function ssoRefusal(): string | null {
  const params = new URLSearchParams(window.location.search)
  const word = params.get('sso')
  if (word === null) return null
  params.delete('sso')
  const rest = params.toString()
  window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash)
  return SSO_REFUSED[word] ?? SSO_REFUSED.failed
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [refused] = useState(ssoRefusal)
  const login = useMutation({ mutationKey: ['login'], mutationFn: () => api.login(username, password), onSuccess: onDone })
  const sso = useQuery({ queryKey: ['sso'], queryFn: api.sso, retry: false, staleTime: Infinity })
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
          {refused && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">{refused}</p>}
          {sso.data?.enabled && (
            <>
              {/* a plain link: the browser goes to the provider and back */}
              <a href="/api/sso/start" className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700">
                <KeyRound className="h-4 w-4" /> Sign in with {sso.data.label}
              </a>
              <div className="flex items-center gap-3 text-xs text-ink-muted">
                <span className="h-px flex-1 bg-border" /> or with a password <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}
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
          <Button type="submit" variant={sso.data?.enabled ? 'outline' : 'default'} className="w-full" disabled={login.isPending}>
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
