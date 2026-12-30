import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { env } from './env'

/** Acts as the visitor or signed-in person. Row level security applies. */
export async function userDb() {
  const store = await cookies()
  return createServerClient(env.supabaseUrl!, env.supabasePublishable!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          for (const { name, value, options } of all) store.set(name, value, options)
        } catch {
          // Pages can't write cookies. proxy.ts refreshes the session instead.
        }
      },
    },
  })
}

/** Bypasses row level security. Only for sign-up, scheduled jobs and the YouTube token. */
export function serverDb() {
  return createClient(env.supabaseUrl!, env.supabaseSecret!, { auth: { persistSession: false, autoRefreshToken: false } })
}

export type Viewer = { id: string; email: string; role: 'member' | 'editor' | 'admin'; plan: 'member' | 'paid'; staff: boolean }

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const db = await userDb()
  const { data } = await db.auth.getClaims()
  const id = data?.claims?.sub
  if (!id) return null
  const { data: profile } = await db.from('profiles').select('role, plan').eq('id', id).maybeSingle()
  if (!profile) return null
  return { id, email: String(data.claims.email ?? ''), role: profile.role, plan: profile.plan, staff: profile.role !== 'member' }
})
