import Link from 'next/link'

/** The paid work the site exists to lead to. Prices stay out until they are decided. */
export function Offers({ heading = 'Do this with your own team' }: { heading?: string }) {
  return (
    <section className="wrap band">
      <h2>{heading}</h2>
      <div className="two">
        <div><h3>Leadership workshop</h3><p>A half day for your senior team, on your own work. You leave with jobs set up and running, and a clear view of what to keep AI away from.</p><p className="actions"><Link className="button" href="/work-with-us?about=workshop">Ask about a workshop</Link></p></div>
        <div><h3>Leaders&apos; programme</h3><p>A small group of CEOs and MDs who build their own systems over several sessions, and compare what worked and what didn&apos;t.</p><p className="actions"><Link className="button" href="/work-with-us?about=programme">Ask about the programme</Link></p></div>
      </div>
    </section>
  )
}
