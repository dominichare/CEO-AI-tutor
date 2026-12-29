import type { Metadata } from 'next'
import Link from 'next/link'
import { ActionForm, Submit } from '@/components/form'
import { confirmEmail } from '../../actions'

export const metadata: Metadata = { title: 'Finish signing in', robots: { index: false }, referrer: 'no-referrer' }

export default async function Confirm({ searchParams }: PageProps<'/auth/confirm'>) {
  const token = (await searchParams).token_hash
  return (
    <div className="wrap page narrow">
      <h1>One more click</h1>
      {typeof token === 'string'
        ? <ActionForm action={confirmEmail}><p>Press the button and you&apos;re in.</p><input type="hidden" name="token_hash" value={token} /><Submit>Continue</Submit></ActionForm>
        : <p>That link is incomplete. <Link href="/sign-in">Ask for a new one</Link>.</p>}
    </div>
  )
}
