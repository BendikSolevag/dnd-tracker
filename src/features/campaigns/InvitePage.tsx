import { Link, useNavigate, useParams } from 'react-router'
import { ErrorNote } from '@/components/ErrorNote'
import { useAcceptInvite, useInvitePreview } from './api'

export function InvitePage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { data: invite, isPending, error } = useInvitePreview(token)
  const accept = useAcceptInvite()

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8 text-center">
        {isPending && <p className="text-muted">Checking your invite…</p>}
        <ErrorNote error={error} />

        {invite === null && (
          <>
            <h1 className="text-2xl font-semibold">This invite can&rsquo;t be used</h1>
            <p className="mt-2 text-sm text-muted">
              The link is wrong, has already been used, or is more than 7 days old. Ask your DM for a new one.
            </p>
            <Link to="/" className="btn mt-6">
              Your campaigns
            </Link>
          </>
        )}

        {invite && (
          <>
            <p className="text-sm text-muted">You have been invited to join</p>
            <h1 className="mt-1 text-3xl font-semibold">{invite.campaignName}</h1>
            <p className="mt-2 text-sm text-muted">
              as {invite.role === 'dm' ? 'a Dungeon Master' : 'a player'}
            </p>
            <button
              type="button"
              className="btn btn-primary mt-6 min-h-11 w-full"
              disabled={accept.isPending}
              onClick={() =>
                accept.mutate(token, { onSuccess: (slug) => navigate(`/c/${slug}`, { replace: true }) })
              }
            >
              {accept.isPending ? 'Joining…' : 'Join campaign'}
            </button>
            <div className="mt-4 text-left">
              <ErrorNote error={accept.error} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
