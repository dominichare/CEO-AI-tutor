import { stopEmails } from '@/lib/unsubscribe'
/** One-click unsubscribe, called by mail apps such as Gmail. */
export async function POST(request: Request) {
  const ok = await stopEmails(new URL(request.url).searchParams.get('t') ?? '')
  return new Response(ok ? 'Unsubscribed' : 'Unknown link', { status: ok ? 200 : 404 })
}
