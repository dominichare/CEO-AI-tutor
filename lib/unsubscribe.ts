import 'server-only'
import { serverDb } from './supabase'

export async function stopEmails(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false
  const db = serverDb()
  const { data } = await db.from('contacts').select('id, marketing_consent').eq('unsubscribe_token', token).maybeSingle()
  if (!data) return false
  if (data.marketing_consent) {
    const { error } = await db.from('contacts').update({ marketing_consent: false, unsubscribed_at: new Date().toISOString() }).eq('id', data.id)
    if (error) throw new Error(error.message)
    await db.from('contact_events').insert({ contact_id: data.id, kind: 'consent_withdrawn' })
  }
  return true
}
