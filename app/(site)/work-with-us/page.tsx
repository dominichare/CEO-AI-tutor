import type { Metadata } from 'next'
import { enquire } from '../actions'
import { ActionForm, Area, Choice, Field, Submit } from '@/components/form'
import { ArrivalFields } from '@/components/visit'

export const metadata: Metadata = { title: 'Work with us' }

export default function Work() {
  return (
    <div className="wrap page two">
      <div>
        <h1>Work with us</h1>
        <p className="lead">Sponsor a video, book a session for your team, or ask for help setting this up in your own organisation.</p>
        <p>We say no to products we wouldn&apos;t use ourselves, and every sponsored video says so on screen.</p>
      </div>
      <ActionForm action={enquire} resetOnOk>
        <Field label="Your name" name="full_name" autoComplete="name" required maxLength={120} />
        <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <Field label="Organisation (optional)" name="organisation" autoComplete="organization" maxLength={160} />
        <Choice label="It's about" name="kind" options={[['consultancy', 'Help in my organisation'], ['workshop', 'A workshop or training'], ['sponsorship', 'Sponsoring a video'], ['speaking', 'Speaking'], ['other', 'Something else']]} />
        <Area label="What do you have in mind?" name="message" required maxLength={4000} rows={6} />
        <div className="trap" aria-hidden><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <ArrivalFields />
        <Submit>Send</Submit>
      </ActionForm>
    </div>
  )
}
