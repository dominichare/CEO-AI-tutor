import type { Metadata } from 'next'
import { ActionForm, Field, Submit, Tick } from '@/components/form'
import { requireMember } from '@/lib/guard'
import { must } from '@/lib/result'
import { CONSENT_WORDING } from '@/lib/safe'
import { userDb } from '@/lib/supabase'
import { deleteAccount, saveDetails, signOut } from '../actions'

export const metadata: Metadata = { title: 'Your account' }

export default async function Account() {
  await requireMember('/account')
  const me = must(await (await userDb()).rpc('my_details')) as Record<'email' | 'full_name' | 'organisation' | 'job_title' | 'youtube_handle', string | null> & { marketing_consent: boolean }
  return (
    <div className="wrap page narrow">
      <h1>Your account</h1>
      <p>Signed in as <strong>{me.email}</strong></p>
      <form action={signOut}><Submit quiet>Sign out</Submit></form>
      <h2>Your details</h2>
      <ActionForm action={saveDetails}>
        <Field label="Your name" name="full_name" defaultValue={me.full_name ?? ''} maxLength={120} />
        <Field label="Organisation" name="organisation" defaultValue={me.organisation ?? ''} maxLength={160} />
        <Field label="Your role" name="job_title" defaultValue={me.job_title ?? ''} maxLength={120} />
        <Field label="Your YouTube handle (optional)" name="youtube_handle" defaultValue={me.youtube_handle ?? ''} maxLength={100} placeholder="@name" />
        <Tick name="consent" value="yes" defaultChecked={me.marketing_consent}>{CONSENT_WORDING}</Tick>
        <Submit>Save</Submit>
      </ActionForm>
      <h2>Your data</h2>
      <p><a href="/api/export/me">Download what we hold about you</a></p>
      <ActionForm action={deleteAccount}>
        <Tick name="sure" value="yes">Delete my account and everything held about me. This can&apos;t be undone.</Tick>
        <Submit quiet>Delete my account</Submit>
      </ActionForm>
    </div>
  )
}
