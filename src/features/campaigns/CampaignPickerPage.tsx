import * as Dialog from '@radix-ui/react-dialog'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ErrorNote } from '@/components/ErrorNote'
import { RULESET_LABELS, useCampaigns, useCreateCampaign, type Ruleset } from './api'

export function CampaignPickerPage() {
  const { data: campaigns, isPending, error } = useCampaigns()

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Your campaigns</h1>
        <CreateCampaignDialog />
      </div>

      {isPending && <p className="text-muted">Loading…</p>}
      <ErrorNote error={error} />

      {campaigns?.length === 0 && (
        <div className="card px-6 py-12 text-center">
          <p className="font-display text-xl">No campaigns yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Start one and you become its DM. To join someone else&rsquo;s campaign, open the invite link your DM
            sent you.
          </p>
        </div>
      )}

      {campaigns && campaigns.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {campaigns.map((campaign) => (
            <li key={campaign.id}>
              <Link
                to={`/c/${campaign.slug}`}
                className="card block p-5 transition-colors hover:border-accent hover:bg-surface-2"
              >
                <p className="font-display text-xl font-semibold">{campaign.name}</p>
                <p className="mt-1 text-sm text-muted">
                  {campaign.myRole === 'dm' ? 'Dungeon Master' : 'Player'} · {campaign.memberCount}{' '}
                  {campaign.memberCount === 1 ? 'member' : 'members'} · {campaign.ruleset} rules
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CreateCampaignDialog() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [ruleset, setRuleset] = useState<Ruleset>('2024')
  const create = useCreateCampaign()
  const navigate = useNavigate()

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (!next) {
      setName('')
      setRuleset('2024')
      create.reset()
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    create.mutate({ name, ruleset }, { onSuccess: ({ slug }) => navigate(`/c/${slug}`) })
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="btn btn-primary">New campaign</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-6 shadow-xl">
          <Dialog.Title className="text-xl font-semibold">New campaign</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">
            You will be the DM. You can invite players afterwards.
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-5 grid gap-4">
            <div>
              <label htmlFor="campaign-name" className="label">
                Name
              </label>
              <input
                id="campaign-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="campaign-ruleset" className="label">
                Ruleset
              </label>
              <select
                id="campaign-ruleset"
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
            <ErrorNote error={create.error} />
            <div className="flex justify-end gap-2">
              <Dialog.Close className="btn">Cancel</Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={create.isPending || !name.trim()}>
                {create.isPending ? 'Creating…' : 'Create campaign'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
