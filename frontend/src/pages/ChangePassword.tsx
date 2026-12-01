import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, KeyRound } from 'lucide-react'
import { api } from '../api/client'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Failed, Page } from '../components/bits'
import { PasswordField } from './Admin'
import { useSession } from '../auth'

// One's own password changed, as Verity's Change Password page does: the
// one there is now, then the new one twice. This session stays; every other
// of one's own ends.
export default function ChangePassword() {
  const navigate = useNavigate()
  const { user } = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [mismatch, setMismatch] = useState(false)
  const change = useMutation({
    mutationFn: () => api.changePassword(current, next),
    onSuccess: () => setTimeout(() => navigate('/'), 2000),
  })
  return (
    <Page title="Change password" subtitle={`For ${user.username}. Signed in elsewhere, you are signed out there; here, you stay signed in.`}>
      <Card className="max-w-md">
        <CardHeader><CardTitle>A new password</CardTitle></CardHeader>
        <CardContent>
          {change.isSuccess ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-500" />
              <p className="font-medium text-ink">Your password is changed</p>
              <p className="mt-1 text-sm text-ink-muted">Back to the dashboard…</p>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (next !== again) {
                  setMismatch(true)
                  return
                }
                setMismatch(false)
                change.mutate()
              }}
            >
              <PasswordField label="The password you have now" value={current} onChange={setCurrent} autoComplete="current-password" />
              <PasswordField label="A new password, ten characters or more" value={next} onChange={setNext} />
              <PasswordField label="The new password again" value={again} onChange={setAgain} />
              {mismatch && <p className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">The two new passwords are not the same.</p>}
              {change.error && <Failed error={change.error} />}
              <div className="flex gap-2">
                <Button type="submit" disabled={change.isPending}><KeyRound className="h-4 w-4" /> {change.isPending ? 'Changing…' : 'Change password'}</Button>
                <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </Page>
  )
}
