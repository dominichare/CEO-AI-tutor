import type { Metadata } from 'next'
import { enquire } from '../actions'
import { ActionForm, Area, Choice, Field, Submit } from '@/components/form'
import { ArrivalFields } from '@/components/visit'

export const metadata: Metadata = { title: 'Workshops and leaders’ programmes', description: 'Half-day workshops for leadership teams, and a small-group programme for CEOs and MDs.' }

const ABOUT = [['workshop', 'A workshop for my team'], ['programme', 'The leaders’ programme'], ['consultancy', 'Help in my organisation'], ['speaking', 'Speaking'], ['sponsorship', 'Sponsoring a video'], ['other', 'Something else']] as const

export default async function Work({ searchParams }: PageProps<'/work-with-us'>) {
  const { about } = await searchParams, chosen = ABOUT.find(([k]) => k === about)?.[0] ?? 'workshop'
  return (
    <div className="wrap page two">
      <div>
        <h1>Workshops and leaders&apos; programmes</h1>
        <p className="lead">Tell us what you run and what you want AI to do for it. We’ll reply by email to arrange a first conversation.</p>
        <h2>Leadership workshop</h2>
        <p>A half day for your senior team, on your own work rather than ours.</p>
        <h2>Leaders&apos; programme</h2>
        <p>A small group of CEOs and MDs who build their own systems over several sessions.</p>
        <h2>Sponsors and speaking</h2>
        <p>Use the same form. We say no to products we wouldn&apos;t use ourselves, and every sponsored video says so on screen.</p>
      </div>
      <ActionForm action={enquire} resetOnOk>
        <Field label="Your name" name="full_name" autoComplete="name" required maxLength={120} />
        <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <Field label="Organisation (optional)" name="organisation" autoComplete="organization" maxLength={160} />
        <Choice label="It's about" name="kind" defaultValue={chosen} options={ABOUT} />
        <Area label="What do you have in mind?" name="message" required maxLength={4000} rows={6} />
        <div className="trap" aria-hidden><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <ArrivalFields />
        <Submit>Send</Submit>
      </ActionForm>
    </div>
  )
}
