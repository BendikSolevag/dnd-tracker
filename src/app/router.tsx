import { createBrowserRouter, Navigate } from 'react-router'
import { FullPageMessage } from '@/components/FullPageMessage'
import { LoginPage } from '@/features/auth/LoginPage'
import { CampaignHomePage } from '@/features/campaigns/CampaignHomePage'
import { CampaignLayout } from '@/features/campaigns/CampaignLayout'
import { CampaignPickerPage } from '@/features/campaigns/CampaignPickerPage'
import { CampaignSettingsPage } from '@/features/campaigns/CampaignSettingsPage'
import { HomeRedirect } from '@/features/campaigns/HomeRedirect'
import { InvitePage } from '@/features/campaigns/InvitePage'
import { CharacterSheetPage } from '@/features/characters/CharacterSheetPage'
import { CharactersPage } from '@/features/characters/CharactersPage'
import { WikiIndexPage } from '@/features/wiki/WikiIndexPage'
import { WikiPage } from '@/features/wiki/WikiPage'
import { AppShell } from './AppShell'
import { RequireAuth } from './RequireAuth'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <HomeRedirect /> },
          { path: '/campaigns', element: <CampaignPickerPage /> },
          { path: '/invite/:token', element: <InvitePage /> },
          {
            path: '/c/:campaign',
            element: <CampaignLayout />,
            children: [
              { index: true, element: <Navigate to="wiki" replace /> },
              { path: 'wiki', element: <WikiIndexPage /> },
              { path: 'wiki/:slug', element: <WikiPage /> },
              { path: 'characters', element: <CharactersPage /> },
              { path: 'characters/:id', element: <CharacterSheetPage /> },
              { path: 'party', element: <CampaignHomePage /> },
              { path: 'settings', element: <CampaignSettingsPage /> },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: (
      <FullPageMessage title="Page not found">
        <a className="underline" href="/">
          Back to your campaigns
        </a>
      </FullPageMessage>
    ),
  },
])
