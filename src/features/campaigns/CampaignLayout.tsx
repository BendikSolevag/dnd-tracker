import { useEffect } from 'react'
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router'
import { useUser } from '@/app/auth'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaign, type CampaignDetail, type Role } from './api'
import { rememberCampaign } from './HomeRedirect'

type CampaignContext = { campaign: CampaignDetail; myRole: Role; isDm: boolean }

export function useCampaignContext() {
  return useOutletContext<CampaignContext>()
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `-mb-px border-b-2 px-1 pb-2 text-sm font-medium ${
    isActive ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text'
  }`

export function CampaignLayout() {
  const { campaign: slug = '' } = useParams()
  const user = useUser()
  const { data: campaign, isPending, error } = useCampaign(slug)

  const loadedSlug = campaign?.slug
  useEffect(() => {
    if (loadedSlug) rememberCampaign(loadedSlug)
  }, [loadedSlug])

  if (isPending) return <p className="text-muted">Loading campaign…</p>
  if (error) return <ErrorNote error={error} />
  if (!campaign) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Campaign not found</h1>
        <p className="mt-2 text-muted">
          It does not exist, or you are not a member of it.{' '}
          <Link to="/campaigns" className="underline">
            Back to your campaigns
          </Link>
        </p>
      </div>
    )
  }

  const myRole = (campaign.campaign_members.find((m) => m.user_id === user.id)?.role ?? 'player') as Role
  const context: CampaignContext = { campaign, myRole, isDm: myRole === 'dm' }

  return (
    <div>
      <div className="mb-6 border-b border-border">
        <p className="text-sm text-muted">{myRole === 'dm' ? 'You are the DM' : 'You are a player'}</p>
        <h1 className="mb-4 text-3xl font-semibold">{campaign.name}</h1>
        <nav aria-label="Campaign" className="flex gap-6">
          <NavLink to="wiki" className={tabClass}>
            Wiki
          </NavLink>
          <NavLink to="characters" className={tabClass}>
            Characters
          </NavLink>
          <NavLink to="party" className={tabClass}>
            Members
          </NavLink>
          <NavLink to="settings" className={tabClass}>
            Settings
          </NavLink>
        </nav>
      </div>
      <Outlet context={context} />
    </div>
  )
}
