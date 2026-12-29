import 'server-only'
import { sameSecret } from './crypto'
import { env } from './env'

/** Vercel sends this header itself when CRON_SECRET is set. */
export const allowedJob = (request: Request) => Boolean(env.cronSecret) && sameSecret(request.headers.get('authorization') ?? '', `Bearer ${env.cronSecret}`)
