import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { JoinForm } from '@/components/join-form'
import { safeNext } from '@/lib/safe'
import { getViewer } from '@/lib/supabase'

export const metadata: Metadata = { title: 'Join free' }

export default async function Join({ searchParams }: PageProps<'/join'>) {
  const next = safeNext((await searchParams).next as string)
  if (await getViewer()) redirect(next)
  return (
    <div className="wrap page two">
      <div>
        <h1>Join free</h1>
        <p className="lead">Everything shown in the videos, ready to use on Monday morning.</p>
        <ul className="ticks"><li>Every prompt, ready to copy</li><li>The documents and templates we use on screen</li><li>An email when there is something new, if you want it</li></ul>
        <p>Already a member? <Link href="/sign-in">Sign in</Link>.</p>
      </div>
      <JoinForm next={next} />
    </div>
  )
}
