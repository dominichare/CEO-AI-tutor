export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function renderCampaign(p: { body: string; name: string | null; unsubscribe: string; sender: { brand_name: string; legal_name: string; legal_address: string } }) {
  const first = p.name?.trim().split(/\s+/)[0]
  const body = p.body.replace(/\{name\}/g, first || 'there')
  const from = [p.sender.legal_name || p.sender.brand_name, p.sender.legal_address].filter(Boolean).join(', ')
  const why = `You asked for these emails when you joined ${p.sender.brand_name}.`
  const html = body.split(/\n{2,}/).map((para) => `<p>${escapeHtml(para).replace(/https:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>')}</p>`).join('\n')
  return {
    text: `${body}\n\n--\n${why}\nStop them: ${p.unsubscribe}\n${from}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.55;max-width:560px;margin:0 auto;color:#1a1a1a">${html}<hr style="border:0;border-top:1px solid #ddd;margin:28px 0 14px"><p style="font-size:13px;color:#666">${escapeHtml(why)} <a href="${p.unsubscribe}">Unsubscribe</a><br>${escapeHtml(from)}</p></div>`,
  }
}
