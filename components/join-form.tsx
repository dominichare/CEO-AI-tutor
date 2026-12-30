import Link from 'next/link'
import { join } from '@/app/(site)/actions'
import { CONSENT_WORDING } from '@/lib/safe'
import { ActionForm, Field, Submit, Tick } from './form'
import { ArrivalFields } from './visit'

export function JoinForm({ next }: { next?: string }) {
  return (
    <ActionForm action={join}>
      <Field label="Your name" name="full_name" autoComplete="name" required maxLength={120} />
      <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
      <Field label="Organisation (optional)" name="organisation" autoComplete="organization" maxLength={160} />
      <Field label="Your role (optional)" name="job_title" autoComplete="organization-title" maxLength={120} />
      <div className="trap" aria-hidden><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <Tick name="consent" value="yes">{CONSENT_WORDING}</Tick>
      {next && <input type="hidden" name="next" value={next} />}
      <ArrivalFields />
      <Submit>Join free</Submit>
      <p className="small">We&apos;ll email you a link to finish. No password needed. How we use your details is in the <Link href="/privacy">privacy notice</Link>.</p>
    </ActionForm>
  )
}
