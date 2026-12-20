import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Link, Outlet } from 'react-router'
import { Avatar } from '@/components/Avatar'
import { useMyProfile } from '@/features/campaigns/api'
import { supabase } from '@/lib/supabase'

export function AppShell() {
  const { data: profile } = useMyProfile()
  const name = profile?.display_name ?? 'Account'

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <Link to="/" className="font-display text-lg font-semibold">
            Campaign Tracker
          </Link>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="btn btn-ghost px-2" aria-label={`Account menu for ${name}`}>
              <Avatar name={name} src={profile?.avatar_path} size={28} />
              <span className="hidden max-w-40 truncate sm:inline">{name}</span>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="card z-50 min-w-44 p-1 shadow-lg"
              >
                <DropdownMenu.Item asChild>
                  <Link
                    to="/campaigns"
                    className="block cursor-pointer rounded px-3 py-2 text-sm data-highlighted:bg-surface-2 data-highlighted:outline-none"
                  >
                    Your campaigns
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={() => void supabase.auth.signOut()}
                  className="cursor-pointer rounded px-3 py-2 text-sm data-highlighted:bg-surface-2 data-highlighted:outline-none"
                >
                  Sign out
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
