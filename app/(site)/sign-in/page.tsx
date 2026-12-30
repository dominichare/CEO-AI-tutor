import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SignInForm } from '@/components/sign-in-form'
import { safeNext } from '@/lib/safe'
import { getViewer } from '@/lib/supabase'

export const metadata: Metadata = { title: 'Sign in' }

export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  const next = safeNext((await searchParams).next as string)
  if (await getViewer()) redirect(next)
  return (
    <div className="wrap page narrow">
      <h1>Sign in</h1>
      <p>There is no password. We&apos;ll email you a link and a code.</p>
      <SignInForm next={next} />
      <p>Not a member yet? <Link href="/join">Join free</Link>.</p>
    </div>
  )
}
