import { allowedJob } from '@/lib/cron'
import { sendQueued } from '@/lib/mail'
import { settleReleases } from '@/lib/publishing'

export const maxDuration = 120
/** Every few minutes: finish scheduled releases and send queued emails. */
export async function GET(request: Request) {
  if (!allowedJob(request)) return new Response('Not allowed', { status: 401 })
  const [releases, email] = await Promise.allSettled([settleReleases(), sendQueued()])
  const failed = [releases, email].filter((r) => r.status === 'rejected')
  failed.forEach((f) => console.error('tick', (f as PromiseRejectedResult).reason))
  return Response.json({ releases: releases.status === 'fulfilled' ? releases.value : 'failed', email: email.status === 'fulfilled' ? email.value : 'failed' }, { status: failed.length ? 500 : 200 })
}
