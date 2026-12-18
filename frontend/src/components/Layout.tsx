import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BookA, Database, ChevronRight, Circle, FileUp, Gauge, GitMerge, History, KeyRound, Layers, Lock, Merge, Scale, ShieldAlert, LayoutDashboard, LogOut, Menu, ScrollText, Search, ShieldCheck, Sparkles, UserPlus, Users, X } from 'lucide-react'
import { useSession } from '../auth'
import { RoleChip } from '../pages/Admin'
import { api } from '../api/client'
import { cn } from '../lib/utils'

const LABELS: Record<string, string> = {
  masters: 'Master records',
  tree: 'Merge tree',
  reviews: 'Review queue',
  history: 'Decisions',
  merges: 'Merge history',
  nicknames: 'Nicknames',
  match: 'Match a record',
  add: 'Add a record',
  load: 'Load a file',
  batches: 'Batches',
  survivorship: 'Survivorship',
  'data-quality': 'Data quality',
  quality: 'Data quality',
  problems: 'Problems',
  rules: 'Rules',
  users: 'Users',
  keys: 'API keys',
  audit: 'Audit',
  schema: 'Schema',
  'change-password': 'Change password',
}

function NavItem({ to, icon, label, end, badge }: { to: string; icon: React.ReactNode; label: string; end?: boolean; badge?: number }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150',
          isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-white/5',
        )
      }
    >
      <span className="w-4 h-4 flex-shrink-0">{icon}</span>
      <span className="flex-1">{label}</span>
      {badge ? <span className="rounded-full bg-amber-500/90 px-1.5 text-[10px] font-semibold text-white">{badge}</span> : null}
    </NavLink>
  )
}

function NavSection({ label }: { label: string }) {
  return (
    <div className="px-3 pt-5 pb-1">
      <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest">{label}</span>
    </div>
  )
}

function Breadcrumb() {
  const segments = useLocation().pathname.split('/').filter(Boolean)
  if (segments.length === 0) return <span className="text-sm font-medium text-ink">Dashboard</span>
  let path = ''
  return (
    <nav className="flex items-center gap-1 text-sm min-w-0">
      <NavLink to="/" className="text-ink-muted hover:text-ink transition-colors">Dashboard</NavLink>
      {segments.map((seg, i) => {
        path += '/' + seg
        const label = LABELS[seg] ?? (/^\d+$/.test(seg) ? `#${seg}` : seg)
        return (
          <span key={path} className="flex items-center gap-1 min-w-0">
            <ChevronRight className="w-3.5 h-3.5 text-ink-disabled flex-shrink-0" />
            {i === segments.length - 1 ? (
              <span className="font-medium text-ink truncate">{label}</span>
            ) : (
              <NavLink to={path} className="text-ink-muted hover:text-ink transition-colors">{label}</NavLink>
            )}
          </span>
        )
      })}
    </nav>
  )
}

export default function Layout() {
  const { data: healthy } = useQuery({ queryKey: ['health'], queryFn: api.health, retry: false, refetchInterval: 30_000 })
  const { data: summary } = useQuery({ queryKey: ['summary'], queryFn: api.summary })
  const [open, setOpen] = useState(false)
  const session = useSession()
  const location = useLocation()
  useEffect(() => setOpen(false), [location.pathname])

  return (
    <div className="flex h-screen bg-surface-subtle overflow-hidden">
      {open && <div className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" onClick={() => setOpen(false)} />}
      <nav
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-60 bg-slate-950 flex flex-col border-r border-slate-800 transition-transform lg:static lg:translate-x-0 lg:w-56',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-slate-800">
          <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <span className="text-white text-sm font-bold tracking-tight">Verity</span>
            <span className="ml-1 text-slate-500 text-xs font-medium">on Lume</span>
          </div>
          <span title={healthy ? 'API healthy' : 'API unreachable'} className="ml-auto">
            <Circle className={cn('w-2 h-2', healthy ? 'text-emerald-400 fill-emerald-400' : 'text-slate-600 fill-slate-600')} />
          </span>
          <button className="ml-2 text-slate-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close the menu">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 py-3 px-2 overflow-y-auto space-y-0.5">
          <NavSection label="Overview" />
          <NavItem to="/" end icon={<LayoutDashboard className="w-4 h-4" />} label="Dashboard" />
          <NavSection label="Identity" />
          <NavItem to="/masters" icon={<Sparkles className="w-4 h-4" />} label="Master records" />
          <NavSection label="Resolution" />
          <NavItem to="/reviews" icon={<GitMerge className="w-4 h-4" />} label="Review queue" badge={summary?.open_reviews} />
          <NavItem to="/history" icon={<History className="w-4 h-4" />} label="Decisions" />
          <NavItem to="/merges" icon={<Merge className="w-4 h-4" />} label="Merge history" />
          <NavItem to="/nicknames" icon={<BookA className="w-4 h-4" />} label="Nicknames" />
          <NavSection label="Records" />
          <NavItem to="/match" icon={<Search className="w-4 h-4" />} label="Match a record" />
          <NavItem to="/add" icon={<UserPlus className="w-4 h-4" />} label="Add a record" />
          <NavItem to="/load" icon={<FileUp className="w-4 h-4" />} label="Load a file" />
          <NavItem to="/batches" icon={<Layers className="w-4 h-4" />} label="Batches" />
          <NavSection label="Quality" />
          <NavItem to="/quality" end icon={<Gauge className="w-4 h-4" />} label="Overview" />
          <NavItem to="/quality/problems" icon={<AlertTriangle className="w-4 h-4" />} label="Problems" />
          <NavItem to="/quality/rules" icon={<ShieldAlert className="w-4 h-4" />} label="Rules" />
          {session.isAdmin && (
            <>
              <NavSection label="Access" />
              <NavItem to="/survivorship" icon={<Scale className="w-4 h-4" />} label="Survivorship" />
              <NavItem to="/users" icon={<Users className="w-4 h-4" />} label="Users" />
              <NavItem to="/keys" icon={<KeyRound className="w-4 h-4" />} label="API keys" />
              <NavItem to="/audit" icon={<ScrollText className="w-4 h-4" />} label="Audit" />
              <NavItem to="/schema" icon={<Database className="w-4 h-4" />} label="Schema" />
            </>
          )}
        </div>
        <div className="px-2 py-3 border-t border-slate-800 space-y-1">
          <div className="flex items-center gap-2.5 px-2 py-2">
            <div className="w-7 h-7 rounded-full bg-brand-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {session.user.username[0]?.toUpperCase()}
            </div>
            <span className="text-slate-300 text-xs font-medium truncate flex-1">{session.user.username}</span>
            <RoleChip role={session.user.role} />
          </div>
          <NavLink
            to="/change-password"
            className={({ isActive }) => `w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-colors text-xs ${isActive ? 'text-white bg-white/10' : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'}`}
          >
            <Lock className="w-3.5 h-3.5" /> Change password
          </NavLink>
          <button
            onClick={session.signOut}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors text-xs"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </nav>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="h-12 bg-surface border-b border-border flex items-center gap-3 px-4 sm:px-6 flex-shrink-0">
          <button className="text-ink-secondary lg:hidden" onClick={() => setOpen(true)} aria-label="Open the menu">
            <Menu className="w-5 h-5" />
          </button>
          <Breadcrumb />
        </header>
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
