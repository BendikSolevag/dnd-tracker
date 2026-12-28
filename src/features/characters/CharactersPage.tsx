import * as Dialog from '@radix-ui/react-dialog'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useUser } from '@/app/auth'
import { ErrorNote } from '@/components/ErrorNote'
import { useCampaignContext } from '@/features/campaigns/CampaignLayout'
import { CLASSES } from '@/rules-engine'
import { useCharacters, useCreateCharacter } from './api'

export function CharactersPage() {
  const { campaign } = useCampaignContext()
  const user = useUser()
  const { data: characters, isPending, error } = useCharacters(campaign.id)
  const playerName = (ownerId: string | null) =>
    campaign.campaign_members.find((m) => m.user_id === ownerId)?.profiles.display_name

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Characters</h2>
        <NewCharacterDialog campaignId={campaign.id} campaignSlug={campaign.slug} ruleset={campaign.ruleset} />
      </div>

      {isPending && <p className="text-muted">Loading characters…</p>}
      <ErrorNote error={error} />

      {characters?.length === 0 && (
        <div className="card px-6 py-12 text-center">
          <p className="font-display text-xl">No character sheets yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Create one and fill in the build by hand; the sheet works out the numbers.
          </p>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {characters?.map((character) => (
          <li key={character.id}>
            <Link
              to={`/c/${campaign.slug}/characters/${character.id}`}
              className="card block p-4 transition-colors hover:border-accent hover:bg-surface-2"
            >
              <p className="font-display text-xl font-semibold">{character.name}</p>
              <p className="text-sm text-muted">
                {[character.species, character.classSummary].filter(Boolean).join(' ') || 'No class yet'}
              </p>
              <p className="mt-1 text-sm text-muted">
                {character.owner_id === user.id ? 'Yours' : (playerName(character.owner_id) ?? 'No player')} ·{' '}
                {character.hp_current} HP
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function NewCharacterDialog({
  campaignId,
  campaignSlug,
  ruleset,
}: {
  campaignId: string
  campaignSlug: string
  ruleset: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [classSlug, setClassSlug] = useState('fighter')
  const create = useCreateCharacter(campaignId)
  const navigate = useNavigate()

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setName('')
      create.reset()
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    create.mutate(
      { name, classSlug, ruleset },
      { onSuccess: ({ id }) => navigate(`/c/${campaignSlug}/characters/${id}?edit=1`) },
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger className="btn btn-primary">New character</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-6 shadow-xl">
          <Dialog.Title className="text-xl font-semibold">New character</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">
            The sheet is yours. You fill in the rest of the build next.
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-5 grid gap-4">
            <div>
              <label htmlFor="new-character-name" className="label">
                Name
              </label>
              <input
                id="new-character-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="new-character-class" className="label">
                Class
              </label>
              <select
                id="new-character-class"
                className="input"
                value={classSlug}
                onChange={(e) => setClassSlug(e.target.value)}
              >
                {CLASSES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
                <option value="">Something else (enter it later)</option>
              </select>
            </div>
            <ErrorNote error={create.error} />
            <div className="flex justify-end gap-2">
              <Dialog.Close className="btn">Cancel</Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={create.isPending || !name.trim()}>
                {create.isPending ? 'Creating…' : 'Create character'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
