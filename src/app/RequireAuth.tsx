import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageMessage } from '@/components/FullPageMessage'
import { useAuth } from './auth'

/** Sends a signed-out visitor through /login and back to the same URL. */
export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageMessage>Loading…</FullPageMessage>

  if (!session) {
    // A failed or expired magic link comes back with error params on the return
    // URL, in the query string or in the hash.
    const returned = new URLSearchParams(location.search)
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''))
    const error =
      returned.get('error_description') ??
      hash.get('error_description') ??
      returned.get('error') ??
      hash.get('error')
    for (const key of ['error', 'error_code', 'error_description', 'code']) returned.delete(key)
    const search = returned.toString()

    const params = new URLSearchParams({ next: location.pathname + (search ? `?${search}` : '') })
    if (error) params.set('error', error)
    return <Navigate to={`/login?${params}`} replace />
  }

  return <Outlet />
}
