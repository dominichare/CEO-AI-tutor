import Link from 'next/link'
import { ActionForm, Field, Submit } from '@/components/form'
import { requireStaff } from '@/lib/guard'
import { must } from '@/lib/result'
import { date } from '@/lib/site'
import { STAGES } from '@/lib/stages'
import { addPerson } from '../actions'

const PAGE = 50
export default async function People({ searchParams }: PageProps<'/studio/people'>) {
  const { db, viewer } = await requireStaff()
  const q = await searchParams, one = (k: string) => (typeof q[k] === 'string' ? q[k].trim() : '')
  const stage = STAGES.some(([s]) => s === one('stage')) ? one('stage') : '', page = Math.max(1, Number(one('page')) || 1)
  const find = one('q').replace(/[^\p{L}\p{N}@.+_' -]/gu, '').slice(0, 80)
  let query = db.from('contacts').select('id, email, full_name, organisation, job_title, stage, source, utm_campaign, marketing_consent, confirmed_at, last_seen_at, created_at', { count: 'exact' })
  if (stage) query = query.eq('stage', stage)
  if (find) query = query.or(['email', 'full_name', 'organisation'].map((c) => `${c}.ilike."%${find}%"`).join(','))
  const res = await query.order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1)
  const people = must(res), total = res.count ?? 0
  const to = (p: number) => `/studio/people?${new URLSearchParams({ q: find, stage, page: String(p) })}`
  return (
    <>
      <div className="bar-row"><h1>People</h1>{viewer.role === 'admin' && <a href="/api/export/contacts">Download everyone as a spreadsheet</a>}</div>
      <form className="filters" role="search"><label className="field"><span>Search</span><input name="q" type="search" defaultValue={find} /></label><label className="field"><span>Stage</span><select name="stage" defaultValue={stage}><option value="">Everyone</option>{STAGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label><button className="button quiet">Show</button></form>
      <p>{total.toLocaleString('en-GB')} {total === 1 ? 'person' : 'people'}</p>
      <div className="scroll"><table><thead><tr><th>Name</th><th>Organisation</th><th>Stage</th><th>Came from</th><th>Wants emails</th><th>Joined</th><th>Last here</th></tr></thead>
        <tbody>{people.map((c) => <tr key={c.id}><td><Link href={`/studio/people/${c.id}`}>{c.full_name || c.email}</Link><br /><small>{c.job_title}</small></td><td>{c.organisation}</td><td><span className="tag">{STAGES.find(([s]) => s === c.stage)?.[1]}</span></td><td>{c.source}{c.utm_campaign && `, ${c.utm_campaign}`}</td><td>{c.marketing_consent ? 'Yes' : 'No'}</td><td>{c.confirmed_at ? date(c.created_at) : 'Not confirmed'}</td><td>{date(c.last_seen_at)}</td></tr>)}</tbody></table></div>
      <p className="actions" style={{ marginTop: '1rem' }}>{page > 1 && <Link href={to(page - 1)}>Newer</Link>}{page * PAGE < total && <Link href={to(page + 1)}>Older</Link>}</p>
      <div className="panel"><h2>Add someone</h2><ActionForm action={addPerson}><div className="form-grid"><Field label="Email" name="email" type="email" required /><Field label="Name" name="full_name" /><Field label="Organisation" name="organisation" /></div><p className="small">They won&apos;t get marketing emails unless they ask for them.</p><Submit>Add</Submit></ActionForm></div>
    </>
  )
}
