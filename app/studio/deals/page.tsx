import Link from 'next/link'
import { ActionForm, Choice, Field, Submit } from '@/components/form'
import { requireStaff } from '@/lib/guard'
import { must } from '@/lib/result'
import { date, getSettings } from '@/lib/site'
import { addCost, addIncome, removeLedger, saveDeal } from '../actions'

const KINDS = [['sponsorship', 'Sponsorship'], ['consultancy', 'Consultancy'], ['workshop', 'Workshop'], ['programme', 'Programme'], ['speaking', 'Speaking'], ['other', 'Other']] as const
const STAGE = [['new', 'New'], ['talking', 'Talking'], ['proposal', 'Proposal sent'], ['won', 'Won'], ['lost', 'Lost']] as const
const INCOME = [['sponsorship', 'Sponsorship'], ['workshop', 'Workshop'], ['programme', 'Programme'], ['membership', 'Membership'], ['consultancy', 'Consultancy'], ['affiliate', 'Affiliate links'], ['speaking', 'Speaking'], ['other', 'Other']] as const
type Deal = { id: string; title: string; kind: string; stage: string; value: number | null; next_step: string; next_date: string | null; contacts: { id: string; full_name: string | null; email: string } | null }

function DealForm({ d }: { d?: Deal }) {
  return (
    <ActionForm action={saveDeal} resetOnOk={!d}>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="form-grid"><Field label="Title" name="title" defaultValue={d?.title} required /><Choice label="Kind" name="kind" defaultValue={d?.kind} options={KINDS} /><Choice label="Stage" name="stage" defaultValue={d?.stage} options={STAGE} /><Field label="Value" name="value" type="number" step="0.01" min={0} defaultValue={d?.value ?? ''} /><Field label="Next step" name="next_step" defaultValue={d?.next_step} /><Field label="By" name="next_date" type="date" defaultValue={d?.next_date ?? ''} /></div>
      <Submit quiet>{d ? 'Save' : 'Add'}</Submit>
    </ActionForm>
  )
}

export default async function Money() {
  const { db } = await requireStaff()
  const [s, deals, income, costs] = await Promise.all([getSettings(),
    db.from('deals').select('id, title, kind, stage, value, next_step, next_date, contacts(id, full_name, email)').order('next_date', { nullsFirst: false }).then((r) => must(r) as unknown as Deal[]),
    db.from('income').select('*').order('received_on', { ascending: false }).limit(100).then(must), db.from('costs').select('*').order('spent_on', { ascending: false }).limit(100).then(must)])
  const money = (v: number) => Number(v).toLocaleString('en-GB', { style: 'currency', currency: s.currency })
  const open = deals.filter((d) => !['won', 'lost'].includes(d.stage)), today = new Date().toISOString().slice(0, 10)
  const remove = (table: string, id: string) => <form action={removeLedger}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><Submit quiet>Remove</Submit></form>
  return (
    <>
      <h1>Money</h1>
      <section>
        <h2>Open opportunities</h2>
        <p>{open.length ? `${open.length} open, worth ${money(open.reduce((n, d) => n + Number(d.value ?? 0), 0))} if they all come off.` : 'None open. Enquiries from the website land here by themselves.'}</p>
        {STAGE.filter(([k]) => deals.some((d) => d.stage === k)).map(([k, t]) => (
          <div key={k}><h3>{t}</h3>{deals.filter((d) => d.stage === k).map((d) => (
            <details key={d.id} id={d.id}><summary><strong>{d.title}</strong>{d.value != null && `, ${money(d.value)}`}. {d.next_step}{d.next_date && ` by ${date(d.next_date)}`}{d.next_date && d.next_date < today && !['won', 'lost'].includes(d.stage) && ' (overdue)'}</summary>{d.contacts && <p><Link href={`/studio/people/${d.contacts.id}`}>{d.contacts.full_name || d.contacts.email}</Link></p>}<DealForm d={d} /></details>
          ))}</div>
        ))}
        <details style={{ marginBlock: '1.25rem 2.5rem' }}><summary>Add an opportunity</summary><DealForm /></details>
      </section>
      <div className="split">
        <section>
          <h2>Income</h2><p className="small">YouTube revenue is added to the dashboard by itself. Record everything else here.</p>
          <ActionForm action={addIncome} resetOnOk><div className="form-grid"><Field label="Date" name="on" type="date" defaultValue={today} required /><Choice label="From" name="kind" options={INCOME} /><Field label="Amount" name="amount" type="number" step="0.01" min={0} required /><Field label="Note" name="description" /></div><Submit quiet>Record income</Submit></ActionForm>
          <div className="scroll"><table><tbody>{income.map((i) => <tr key={i.id}><td>{date(i.received_on)}</td><td>{i.kind}</td><td>{i.description}</td><td className="num">{money(i.amount)}</td><td>{remove('income', i.id)}</td></tr>)}</tbody></table></div>
        </section>
        <section>
          <h2>Costs</h2><p className="small">Hosting, tools, editing and so on.</p>
          <ActionForm action={addCost} resetOnOk><div className="form-grid"><Field label="Date" name="on" type="date" defaultValue={today} required /><Field label="Amount" name="amount" type="number" step="0.01" min={0.01} required /><Field label="What for" name="description" required /></div><Submit quiet>Record cost</Submit></ActionForm>
          <div className="scroll"><table><tbody>{costs.map((i) => <tr key={i.id}><td>{date(i.spent_on)}</td><td>{i.description}</td><td className="num">{money(i.amount)}</td><td>{remove('costs', i.id)}</td></tr>)}</tbody></table></div>
        </section>
      </div>
    </>
  )
}
