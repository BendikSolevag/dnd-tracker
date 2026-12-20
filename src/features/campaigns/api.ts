import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUser } from '@/app/auth'
import { randomSuffix, slugify } from '@/lib/slug'
import { supabase } from '@/lib/supabase'

export type Role = 'dm' | 'player'
export type Ruleset = '2014' | '2024'

export const RULESET_LABELS: Record<Ruleset, string> = {
  '2024': '2024 rules (SRD 5.2)',
  '2014': '2014 rules (SRD 5.1)',
}

const UNIQUE_VIOLATION = '23505'

const keys = {
  profile: (userId: string) => ['profile', userId] as const,
  campaigns: ['campaigns'] as const,
  campaign: (slug: string) => ['campaigns', slug] as const,
  invites: (campaignId: string) => ['invites', campaignId] as const,
  invite: (token: string) => ['invite', token] as const,
}

// --- Profile ---------------------------------------------------------------

export function useMyProfile() {
  const user = useUser()
  return useQuery({
    queryKey: keys.profile(user.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_path')
        .eq('id', user.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

// --- Campaigns -------------------------------------------------------------

export function useCampaigns() {
  const user = useUser()
  return useQuery({
    queryKey: keys.campaigns,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaigns')
        .select('id, name, slug, ruleset, campaign_members(user_id, role)')
        .order('name')
      if (error) throw error
      return data.map(({ campaign_members, ...campaign }) => ({
        ...campaign,
        memberCount: campaign_members.length,
        myRole: (campaign_members.find((m) => m.user_id === user.id)?.role ?? 'player') as Role,
      }))
    },
  })
}

async function fetchCampaign(slug: string) {
  const { data, error } = await supabase
    .from('campaigns')
    .select(
      'id, name, slug, ruleset, owner_id, campaign_members(id, user_id, role, created_at, profiles(display_name, avatar_path))',
    )
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const members = [...data.campaign_members].sort(
    (a, b) => Number(b.role === 'dm') - Number(a.role === 'dm') || a.created_at.localeCompare(b.created_at),
  )
  return { ...data, campaign_members: members }
}

export type CampaignDetail = NonNullable<Awaited<ReturnType<typeof fetchCampaign>>>
export type CampaignMember = CampaignDetail['campaign_members'][number]

/** Resolves to null when the campaign does not exist or the user is not a member. */
export function useCampaign(slug: string) {
  return useQuery({ queryKey: keys.campaign(slug), queryFn: () => fetchCampaign(slug) })
}

export function useCreateCampaign() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, ruleset }: { name: string; ruleset: Ruleset }) => {
      const base = slugify(name)
      // The slug is unique across all campaigns; on a clash, retry with a suffix.
      for (let attempt = 0; ; attempt++) {
        const slug = attempt === 0 ? base : `${base}-${randomSuffix()}`
        const { data, error } = await supabase
          .from('campaigns')
          .insert({ name: name.trim(), slug, ruleset })
          .select('slug')
          .single()
        if (!error) return data
        if (error.code !== UNIQUE_VIOLATION || attempt >= 3) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.campaigns }),
  })
}

export function useUpdateCampaign(campaign: { id: string }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: { name: string; ruleset: Ruleset }) => {
      const { error } = await supabase
        .from('campaigns')
        .update({ name: patch.name.trim(), ruleset: patch.ruleset })
        .eq('id', campaign.id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.campaigns }),
  })
}

/** DM removes a player, or a player leaves. RLS decides which rows may go. */
export function useRemoveMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (memberId: string) => {
      const { data, error } = await supabase
        .from('campaign_members')
        .delete()
        .eq('id', memberId)
        .select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('That member could not be removed.')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.campaigns }),
  })
}

// --- Invites ---------------------------------------------------------------

export const INVITE_LIFETIME_DAYS = 7

export function inviteExpiresAt(invite: { created_at: string }): Date {
  return new Date(new Date(invite.created_at).getTime() + INVITE_LIFETIME_DAYS * 86_400_000)
}

export function inviteUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`
}

/** DM only: RLS returns nothing for anyone else. */
export function useInvites(campaignId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.invites(campaignId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaign_invites')
        .select('id, email, role, token, accepted_at, created_at')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useCreateInvite(campaignId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ email, role }: { email: string | null; role: Role }) => {
      const { error } = await supabase
        .from('campaign_invites')
        .insert({ campaign_id: campaignId, email, role })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.invites(campaignId) }),
  })
}

export function useDeleteInvite(campaignId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { error } = await supabase.from('campaign_invites').delete().eq('id', inviteId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.invites(campaignId) }),
  })
}

/** What the invite page shows. Null for an unknown, used or expired token. */
export function useInvitePreview(token: string) {
  return useQuery({
    queryKey: keys.invite(token),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_invite', { p_token: token })
      if (error) throw error
      const invite = data[0]
      return invite ? { campaignName: invite.campaign_name, role: invite.role as Role } : null
    },
  })
}

const INVITE_ERRORS: Record<string, string> = {
  invite_not_found: 'This invite link is not valid.',
  invite_used: 'This invite has already been used. Ask your DM for a new link.',
  invite_expired: 'This invite has expired. Ask your DM for a new link.',
  invite_email_mismatch:
    'This invite was made for a different email address than the one on the account you signed in with.',
}

export function useAcceptInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (token: string) => {
      const { data, error } = await supabase.rpc('accept_invite', { p_token: token })
      if (error) throw new Error(INVITE_ERRORS[error.message] ?? error.message)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.campaigns }),
  })
}
