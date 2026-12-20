import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { useAuth } from '@/app/auth'
import { ErrorNote } from '@/components/ErrorNote'
import { FullPageMessage } from '@/components/FullPageMessage'
import { safeNextPath } from '@/lib/navigation'
import { supabase } from '@/lib/supabase'

export function LoginPage() {
  const { session, loading } = useAuth()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))

  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(params.get('error'))

  if (loading) return <FullPageMessage>Loading…</FullPageMessage>
  if (session) return <Navigate to={next} replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const address = email.trim()
    setPending(true)
    setError(null)
    // One call covers both cases: it signs in an existing account and creates a new one.
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      // The link comes straight back to where the visitor was going (e.g. /invite/:token).
      options: { emailRedirectTo: window.location.origin + next },
    })
    if (error) setError(error.message)
    else setSentTo(address)
    setPending(false)
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-8">
      <main className="card w-full max-w-sm p-8">
        <h1 className="text-center text-3xl font-semibold">Campaign Tracker</h1>

        {sentTo ? (
          <div className="mt-6 text-center" role="status">
            <p className="font-display text-xl">Check your email</p>
            <p className="mt-2 text-sm text-muted">
              We sent a sign-in link to <span className="font-medium text-text">{sentTo}</span>. Open it on this
              device to continue. The link works once and expires after an hour.
            </p>
            <button type="button" className="btn mt-6" onClick={() => setSentTo(null)}>
              Use a different email
            </button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-center text-sm text-muted">
              Enter your email and we will send you a sign-in link. No password needed.
            </p>
            <form onSubmit={onSubmit} className="mt-8 grid gap-4">
              <div>
                <label htmlFor="login-email" className="label">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <ErrorNote error={error} />
              <button type="submit" className="btn btn-primary min-h-11" disabled={pending}>
                {pending ? 'Sending…' : 'Email me a sign-in link'}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  )
}
