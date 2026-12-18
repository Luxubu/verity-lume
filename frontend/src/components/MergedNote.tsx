import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { GitMerge } from 'lucide-react'

export interface MergedFrom { id: number; into: number }

// A master merged away answers with the one it was merged into: open that
// one's page in its place, and say so there.
export function useFollowMerged(from: MergedFrom | undefined, path: (id: number) => string) {
  const navigate = useNavigate()
  useEffect(() => {
    if (from) navigate(path(from.into), { replace: true, state: { mergedFrom: from } })
  }, [from, navigate, path])
}

export function MergedNote() {
  const from = (useLocation().state as { mergedFrom?: MergedFrom } | null)?.mergedFrom
  if (!from) return null
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-ink">
      <GitMerge className="h-4 w-4 shrink-0 text-brand-600" />
      <span>Master #{from.id} was merged into #{from.into}, so this is #{from.into}.</span>
    </div>
  )
}
