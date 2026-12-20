import { Link } from 'react-router'
import { useUser } from '@/app/auth'
import { RULESET_LABELS, type Ruleset } from './api'
import { useCampaignContext } from './CampaignLayout'
import { MemberList } from './MemberList'

export function CampaignHomePage() {
  const { campaign, isDm } = useCampaignContext()
  const user = useUser()
  const alone = campaign.campaign_members.length === 1

  return (
    <div className="grid gap-8">
      <section aria-labelledby="party-heading">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 id="party-heading" className="text-xl font-semibold">
            Party
          </h2>
          <p className="text-sm text-muted">{RULESET_LABELS[campaign.ruleset as Ruleset] ?? campaign.ruleset}</p>
        </div>
        <MemberList members={campaign.campaign_members} currentUserId={user.id} />
        {isDm && alone && (
          <p className="mt-3 text-sm text-muted">
            It is just you so far.{' '}
            <Link to="../settings" className="underline">
              Invite your players
            </Link>
            .
          </p>
        )}
      </section>
    </div>
  )
}
