import { getLook } from '@/lib/site'

export async function GET() {
  const look = await getLook()
  const icon = look.avatar || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="${look.colours.accent}"/><path d="M38 28v44l36-22z" fill="${look.colours.accentInk}"/></svg>`
  return new Response(icon, { headers: { 'content-type': 'image/svg+xml', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'public, max-age=300' } })
}
