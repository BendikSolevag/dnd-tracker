import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { env } from './env'

// The publishable key is public by design; Row Level Security is the only
// thing that authorises access.
//
// Implicit flow on purpose: a PKCE magic link only works in the browser that
// requested it, and on a phone the mail app often opens links in another one.
export const supabase = createClient<Database>(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { flowType: 'implicit' } },
)
