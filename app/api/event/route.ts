import { z } from 'zod'
import { configured, env } from '@/lib/env'
import { visitorDay } from '@/lib/crypto'
import { readSource } from '@/lib/safe'
import { serverDb } from '@/lib/supabase'
import { visitorIp } from '@/lib/visitor'

const s = z.string().max(500).optional()
const schema = z.object({ kind: z.enum(['page_view', 'watch_click']), path: z.string().startsWith('/').max(300), utm_source: s, utm_medium: s, utm_campaign: s, referrer: s })
const BOTS = /bot|crawl|spider|preview|headless|lighthouse|monitor|curl|wget/i

export async function POST(request: Request) {
  const done = new Response(null, { status: 204 })
  const h = request.headers, agent = h.get('user-agent') ?? ''
  if (!configured.database || !agent || (BOTS.test(agent) && !process.env.COUNT_TEST_BROWSERS)) return done
  if (h.get('origin') && h.get('origin') !== new URL(env.siteUrl).origin) return new Response(null, { status: 403 })
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success || body.data.path.startsWith('/studio')) return done
  const visitor = visitorDay(visitorIp(h), agent, env.appSecret!)
  const db = serverDb()
  const { data: over } = await db.rpc('hit_rate_limit', { p_bucket: `event:${visitor}`, p_seconds: 60, p_max: 60 })
  if (over) return done
  const { kind, path, ...rest } = body.data
  await db.from('site_events').insert({ kind, path, visitor_day: visitor, ...readSource(rest, new URL(env.siteUrl).hostname) })
  return done
}
