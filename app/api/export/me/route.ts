import { getViewer, serverDb } from '@/lib/supabase'

export async function GET() {
  const viewer = await getViewer()
  if (!viewer) return new Response('Please sign in first.', { status: 401 })
  const db = serverDb()
  const { data: p } = await db.from('profiles').select('contact_id, plan, created_at').eq('id', viewer.id).single()
  const [contact, events, notes, deals, emails] = await Promise.all([
    db.from('contacts').select('*').eq('id', p!.contact_id).single(),
    db.from('contact_events').select('kind, detail, created_at').eq('contact_id', p!.contact_id).order('created_at'),
    db.from('contact_notes').select('body, created_at').eq('contact_id', p!.contact_id),
    db.from('deals').select('title, kind, stage, created_at').eq('contact_id', p!.contact_id),
    db.from('campaign_recipients').select('status, sent_at, campaigns(subject)').eq('contact_id', p!.contact_id),
  ])
  if ([contact, events, notes, deals, emails].some((r) => r.error)) return new Response('Something went wrong. Please try again.', { status: 500 })
  return new Response(JSON.stringify({ details: contact.data, membership: p, activity: events.data, notes: notes.data, enquiries: deals.data, emails: emails.data }, null, 2), {
    headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="my-data.json"', 'cache-control': 'no-store' },
  })
}
