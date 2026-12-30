import 'server-only'
import nodemailer from 'nodemailer'
import { env } from './env'
import { serverDb } from './supabase'
import { renderCampaign } from './mail-text'

/** Sends queued emails in small batches. Called every few minutes by the scheduled job. */
export async function sendQueued(limit = 50) {
  if (!env.smtpUrl || !env.emailFrom) return { sent: 0, failed: 0 }
  const db = serverDb()
  const { data: settings } = await db.from('site_settings').select('brand_name, legal_name, legal_address').single()
  const { data: batch, error } = await db.rpc('claim_campaign_batch', { p_limit: limit })
  if (error) throw new Error(error.message)
  let sent = 0, failed = 0
  if (batch.length) {
    const post = nodemailer.createTransport(env.smtpUrl)
    for (const r of batch as { campaign_id: string; contact_id: string; email: string; full_name: string | null; unsubscribe_token: string; subject: string; body: string }[]) {
      const oneClick = `${env.siteUrl}/api/unsubscribe?t=${r.unsubscribe_token}`
      const mail = renderCampaign({ body: r.body, name: r.full_name, unsubscribe: `${env.siteUrl}/unsubscribe?t=${r.unsubscribe_token}`, sender: settings! })
      const row = db.from('campaign_recipients')
      try {
        await post.sendMail({ from: env.emailFrom, to: r.email, subject: r.subject, ...mail, headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } })
        await row.update({ status: 'sent', sent_at: new Date().toISOString() }).eq('campaign_id', r.campaign_id).eq('contact_id', r.contact_id)
        sent++
      } catch (e) {
        await row.update({ status: 'failed', error: e instanceof Error ? e.message.slice(0, 300) : 'failed' }).eq('campaign_id', r.campaign_id).eq('contact_id', r.contact_id)
        failed++
      }
    }
    post.close()
  }
  const { data: open } = await db.from('campaigns').select('id').eq('status', 'sending')
  for (const c of open ?? []) {
    const { count } = await db.from('campaign_recipients').select('*', { count: 'exact', head: true }).eq('campaign_id', c.id).in('status', ['queued', 'sending'])
    if (count === 0) await db.from('campaigns').update({ status: 'sent', finished_at: new Date().toISOString() }).eq('id', c.id)
  }
  return { sent, failed }
}
