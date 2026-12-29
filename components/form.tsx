'use client'
import { createContext, startTransition, useContext, useActionState, useEffect, useRef } from 'react'
import { useFormStatus } from 'react-dom'
import type { FormState } from '@/lib/result'

const Busy = createContext(false)

export function Submit({ children, quiet, name, value }: { children: React.ReactNode; quiet?: boolean; name?: string; value?: string }) {
  const status = useFormStatus(), pending = useContext(Busy) || status.pending
  return <button className={quiet ? 'button quiet' : 'button'} disabled={pending} name={name} value={value}>{pending ? 'One moment…' : children}</button>
}

/** A form that reports back in place and works without JavaScript too. */
export function ActionForm({ action, children, className, resetOnOk }: { action: (prev: FormState, data: FormData) => Promise<FormState>; children: React.ReactNode; className?: string; resetOnOk?: boolean }) {
  const [state, run, busy] = useActionState(action, {})
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => { if (state.ok && resetOnOk) ref.current?.reset() }, [state, resetOnOk])
  // React empties a form after its action runs, which would throw away what someone typed if there's a mistake to fix.
  const submit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget, e.nativeEvent.submitter)
    startTransition(() => run(data))
  }
  return (
    <form ref={ref} action={run} onSubmit={submit} className={className ?? 'stack'} aria-busy={busy}>
      <Busy value={busy}>{children}</Busy>
      <p role="status" className={state.error ? 'note bad' : 'note'} hidden={!state.ok && !state.error}>{state.error ?? state.ok}</p>
    </form>
  )
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field"><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label>
}
export function Area({ label, hint, ...props }: { label: string; hint?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <label className="field"><span>{label}</span><textarea rows={4} {...props} />{hint && <small>{hint}</small>}</label>
}
export function Choice({ label, options, ...props }: { label: string; options: readonly (readonly [string, string])[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <label className="field"><span>{label}</span><select {...props}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
}
export function Tick({ children, ...props }: { children: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="tick"><input type="checkbox" {...props} /><span>{children}</span></label>
}
