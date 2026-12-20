import { Navigate } from 'react-router'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaigns } from './api'
import { CampaignPickerPage } from './CampaignPickerPage'

const LAST_CAMPAIGN_KEY = 'last-campaign'

export function rememberCampaign(slug: string) {
  try {
    localStorage.setItem(LAST_CAMPAIGN_KEY, slug)
  } catch {
    // Storage can be unavailable (private mode); landing then falls back to the first campaign.
  }
}

function lastCampaign(): string | null {
  try {
    return localStorage.getItem(LAST_CAMPAIGN_KEY)
  } catch {
    return null
  }
}

/** `/` lands on the wiki of the campaign you last had open. */
export function HomeRedirect() {
  const { data: campaigns, isPending, error } = useCampaigns()

  if (isPending) return <p className="text-muted">Loading…</p>
  if (error) return <ErrorNote error={error} />

  const last = lastCampaign()
  const target = campaigns.find((c) => c.slug === last) ?? campaigns[0]
  if (!target) return <CampaignPickerPage />
  return <Navigate to={`/c/${target.slug}/wiki`} replace />
}
