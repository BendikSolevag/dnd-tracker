import type { ReactNode } from 'react'
import { Avatar } from '@/components/Avatar'
import type { CampaignMember } from './api'

export function MemberList({
  members,
  currentUserId,
  action,
}: {
  members: CampaignMember[]
  currentUserId: string
  action?: (member: CampaignMember) => ReactNode
}) {
  return (
    <ul className="card divide-y divide-border">
      {members.map((member) => (
        <li key={member.id} className="flex items-center gap-3 px-4 py-3">
          <Avatar name={member.profiles.display_name} src={member.profiles.avatar_path} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {member.profiles.display_name}
              {member.user_id === currentUserId && <span className="font-normal text-muted"> (you)</span>}
            </p>
            <p className="text-sm text-muted">{member.role === 'dm' ? 'Dungeon Master' : 'Player'}</p>
          </div>
          {action?.(member)}
        </li>
      ))}
    </ul>
  )
}
