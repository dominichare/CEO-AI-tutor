import type { Metadata } from 'next'
import { ActionForm, Submit } from '@/components/form'
import { unsubscribe } from '../actions'

export const metadata: Metadata = { title: 'Stop emails', robots: { index: false } }

export default async function Unsubscribe({ searchParams }: PageProps<'/unsubscribe'>) {
  const t = (await searchParams).t
  return (
    <div className="wrap page narrow">
      <h1>Stop emails</h1>
      <ActionForm action={unsubscribe}><p>You can still sign in and use everything.</p><input type="hidden" name="t" value={typeof t === 'string' ? t : ''} /><Submit>Stop sending me emails</Submit></ActionForm>
    </div>
  )
}
