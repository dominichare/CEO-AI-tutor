import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

/** Keeps a signed-in session fresh. Access itself is checked in every page and action. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key || !request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) return response
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all, headers) => {
        for (const { name, value } of all) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of all) response.cookies.set(name, value, options)
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v)
      },
    },
  })
  await db.auth.getClaims()
  return response
}

export const config = { matcher: ['/((?!_next/static|_next/image|fonts/|favicon|api/cron|api/event|.*\\.(?:png|jpg|svg|webp|ico)$).*)'] }
