import { ActionForm, Area, Field, Submit, Tick } from '@/components/form'
import { configured } from '@/lib/env'
import { requireAdmin } from '@/lib/guard'
import { must } from '@/lib/result'
import { dateTime } from '@/lib/site'
import { saveCampaign, sendCampaign } from '../actions'

export default async function Email() {
  const { db } = await requireAdmin()
  const [campaigns, audience, results] = await Promise.all([
    db.from('campaigns').select('*').order('created_at', { ascending: false }).limit(30).then(must),
    db.from('contacts').select('id', { count: 'exact', head: true }).eq('marketing_consent', true).not('confirmed_at', 'is', null).then((r) => r.count ?? 0),
    db.from('campaigns').select('id, sent:campaign_recipients(count)').eq('campaign_recipients.status', 'sent').then(must),
  ])
  const failed = must(await db.from('campaigns').select('id, failed:campaign_recipients(count)').eq('campaign_recipients.status', 'failed'))
  const count = (rows: { id: string }[], id: string, k: string) => ((rows.find((r) => r.id === id) as Record<string, { count: number }[]> | undefined)?.[k]?.[0]?.count ?? 0)
  return (
    <>
      <h1>Email</h1>
      <p>{audience === 1 ? '1 person has' : `${audience.toLocaleString('en-GB')} people have`} asked for emails and confirmed their address. Nobody else is ever sent one.</p>
      {!configured.email && <p className="note bad">Email sending isn&apos;t connected yet. You can write drafts now.</p>}
      {campaigns.filter((c) => c.status === 'draft').map((c) => (
        <section key={c.id} className="panel">
          <ActionForm action={saveCampaign}><input type="hidden" name="id" value={c.id} /><Field label="Subject" name="subject" defaultValue={c.subject} required maxLength={200} /><Area label="Message" name="body" defaultValue={c.body} rows={10} required /><Submit quiet>Save draft</Submit></ActionForm>
          <hr />
          <ActionForm action={sendCampaign}><input type="hidden" name="id" value={c.id} /><Tick name="sure" value="yes">Send the saved draft to {audience.toLocaleString('en-GB')} {audience === 1 ? 'person' : 'people'}. This can&apos;t be called back.</Tick><Submit>Send</Submit></ActionForm>
        </section>
      ))}
      <section className="panel"><h2>Write a new one</h2><ActionForm action={saveCampaign} resetOnOk><Field label="Subject" name="subject" required maxLength={200} /><Area label="Message" name="body" rows={8} required hint="Write {name} for their first name. Leave a blank line between paragraphs. The unsubscribe link and your address are added for you." /><Submit quiet>Save draft</Submit></ActionForm></section>
      <h2>Sent</h2>
      <div className="scroll"><table><thead><tr><th>Subject</th><th>When</th><th>Status</th><th className="num">Sent</th><th className="num">Failed</th></tr></thead><tbody>{campaigns.filter((c) => c.status !== 'draft').map((c) => <tr key={c.id}><td>{c.subject}</td><td>{dateTime(c.started_at)}</td><td>{c.status === 'sent' ? 'Finished' : 'Sending'}</td><td className="num">{count(results, c.id, 'sent')}</td><td className="num">{count(failed, c.id, 'failed')}</td></tr>)}</tbody></table></div>
    </>
  )
}
