'use client'
import { useState } from 'react'
import { signIn } from '@/app/(site)/actions'
import type { FormState } from '@/lib/result'
import { ActionForm, Field, Submit } from './form'

/** Asks for the email first, then for the code we sent. */
export function SignInForm({ next }: { next: string }) {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false)
  async function go(prev: FormState, data: FormData) {
    const result = await signIn(prev, data)
    if (result?.ok) setSent(true)
    return result
  }
  return (
    <ActionForm action={go}>
      <Field label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); setSent(false) }} />
      {sent && <Field label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus hint="Or just use the link in it. Leave this empty to get a new code." />}
      <input type="hidden" name="next" value={next} />
      <Submit>{sent ? 'Sign in' : 'Email me a code'}</Submit>
    </ActionForm>
  )
}
