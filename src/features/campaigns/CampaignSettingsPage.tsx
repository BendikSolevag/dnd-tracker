import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useUser } from '@/app/auth'
import { ErrorNote } from '@/components/ErrorNote'
import {
  inviteExpiresAt,
  inviteUrl,
  RULESET_LABELS,
  useCreateInvite,
  useDeleteInvite,
  useInvites,
  useRemoveMember,
  useUpdateCampaign,
  type CampaignDetail,
  type Role,
  type Ruleset,
} from './api'
import { useCampaignContext } from './CampaignLayout'
import { MemberList } from './MemberList'

export function CampaignSettingsPage() {
  const { campaign, isDm } = useCampaignContext()

  return (
    <div className="grid gap-10">
      {isDm && <DetailsSection key={campaign.id} campaign={campaign} />}
      <MembersSection campaign={campaign} isDm={isDm} />
      {isDm && <InvitesSection campaignId={campaign.id} />}
    </div>
  )
}

function DetailsSection({ campaign }: { campaign: CampaignDetail }) {
  const [name, setName] = useState(campaign.name)
  const [ruleset, setRuleset] = useState(campaign.ruleset as Ruleset)
  const update = useUpdateCampaign(campaign)
  const dirty = name.trim() !== campaign.name || ruleset !== campaign.ruleset

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (name.trim()) update.mutate({ name, ruleset })
  }

  return (
    <section aria-labelledby="details-heading">
      <h2 id="details-heading" className="mb-3 text-xl font-semibold">
        Campaign
      </h2>
      <form onSubmit={onSubmit} className="card grid gap-4 p-5 sm:grid-cols-[1fr_16rem_auto] sm:items-end">
        <div>
          <label htmlFor="settings-name" className="label">
            Name
          </label>
          <input
            id="settings-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
          />
        </div>
        <div>
          <label htmlFor="settings-ruleset" className="label">
            Ruleset
          </label>
          <select
            id="settings-ruleset"
            className="input"
            value={ruleset}
            onChange={(e) => setRuleset(e.target.value as Ruleset)}
          >
            {Object.entries(RULESET_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={!dirty || !name.trim() || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </button>
        <div className="sm:col-span-3 empty:hidden">
          <ErrorNote error={update.error} />
        </div>
      </form>
    </section>
  )
}

function MembersSection({ campaign, isDm }: { campaign: CampaignDetail; isDm: boolean }) {
  const user = useUser()
  const navigate = useNavigate()
  const remove = useRemoveMember()
  // Removing is a two-step action: the first click arms the button for that row.
  const [armed, setArmed] = useState<string | null>(null)

  return (
    <section aria-labelledby="members-heading">
      <h2 id="members-heading" className="mb-3 text-xl font-semibold">
        Members
      </h2>
      <MemberList
        members={campaign.campaign_members}
        currentUserId={user.id}
        action={(member) => {
          const isSelf = member.user_id === user.id
          // Mirrors the RLS delete policy: only player rows, by the DM or the player.
          if (member.role !== 'player' || !(isDm || isSelf)) return null
          if (armed !== member.id) {
            return (
              <button type="button" className="btn btn-ghost btn-danger" onClick={() => setArmed(member.id)}>
                {isSelf ? 'Leave' : 'Remove'}
              </button>
            )
          }
          return (
            <span className="flex gap-2">
              <button type="button" className="btn" onClick={() => setArmed(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(member.id, {
                    onSuccess: () => (isSelf ? navigate('/campaigns', { replace: true }) : setArmed(null)),
                  })
                }
              >
                {isSelf ? 'Leave campaign' : `Remove ${member.profiles.display_name}`}
              </button>
            </span>
          )
        }}
      />
      <div className="mt-3 empty:hidden">
        <ErrorNote error={remove.error} />
      </div>
    </section>
  )
}

function InvitesSection({ campaignId }: { campaignId: string }) {
  const { data: invites, error } = useInvites(campaignId, true)
  const create = useCreateInvite(campaignId)
  const remove = useDeleteInvite(campaignId)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('player')
  const [copied, setCopied] = useState<string | null>(null)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    create.mutate({ email: email.trim() || null, role }, { onSuccess: () => setEmail('') })
  }

  async function copy(inviteId: string, token: string) {
    await navigator.clipboard.writeText(inviteUrl(token))
    setCopied(inviteId)
    window.setTimeout(() => setCopied((current) => (current === inviteId ? null : current)), 2000)
  }

  const now = new Date()
  const open = invites?.filter((i) => !i.accepted_at && inviteExpiresAt(i) > now) ?? []
  const closed = invites?.filter((i) => i.accepted_at || inviteExpiresAt(i) <= now) ?? []
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

  return (
    <section aria-labelledby="invites-heading">
      <h2 id="invites-heading" className="mb-1 text-xl font-semibold">
        Invites
      </h2>
      <p className="mb-3 max-w-2xl text-sm text-muted">
        Each link works once and for 7 days. This app sends no email: copy the link and send it to the player
        privately. Add their email only if you know which address their sign-in account uses; the invite will
        then work for that account alone.
      </p>

      <form onSubmit={onSubmit} className="card grid gap-4 p-5 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <div>
          <label htmlFor="invite-email" className="label">
            Email <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="invite-email"
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Anyone with the link"
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="invite-role" className="label">
            Role
          </label>
          <select id="invite-role" className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="player">Player</option>
            <option value="dm">Dungeon Master</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create invite link'}
        </button>
        <div className="sm:col-span-3 empty:hidden">
          <ErrorNote error={create.error ?? remove.error ?? error} />
        </div>
      </form>

      {open.length > 0 && (
        <ul className="card mt-4 divide-y divide-border">
          {open.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {invite.email ?? 'Anyone with the link'}
                  <span className="font-normal text-muted">
                    {' '}
                    · {invite.role === 'dm' ? 'Dungeon Master' : 'Player'}
                  </span>
                </p>
                <p className="text-sm text-muted">Expires {dateFormat.format(inviteExpiresAt(invite))}</p>
              </div>
              <button type="button" className="btn" onClick={() => void copy(invite.id, invite.token)}>
                <span aria-live="polite">{copied === invite.id ? 'Copied' : 'Copy link'}</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate(invite.id)}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted">Used and expired invites ({closed.length})</summary>
          <ul className="mt-2 grid gap-1 text-muted">
            {closed.map((invite) => (
              <li key={invite.id} className="flex items-center justify-between gap-3">
                <span className="truncate">
                  {invite.email ?? 'Open link'} ·{' '}
                  {invite.accepted_at
                    ? `accepted ${dateFormat.format(new Date(invite.accepted_at))}`
                    : `expired ${dateFormat.format(inviteExpiresAt(invite))}`}
                </span>
                <button
                  type="button"
                  className="underline"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(invite.id)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
