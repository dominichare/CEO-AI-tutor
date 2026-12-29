'use server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { env } from '@/lib/env'
import { visitorDay } from '@/lib/crypto'
import { CONSENT_WORDING, readSource, safeNext } from '@/lib/safe'
import { requireMember } from '@/lib/guard'
import { serverDb, userDb } from '@/lib/supabase'
import type { FormState } from '@/lib/result'
import { visitorIp } from '@/lib/visitor'

const text = (max: number) => z.string().trim().max(max).transform((s) => s || null)
const email = z.string().trim().toLowerCase().max(254).email('Check the email address.')
const TRY_LATER = 'That was a lot of tries. Please wait a few minutes and try again.'
const BROKEN = "Something went wrong at our end and nothing was saved. Please try again."

async function tooMany(what: string, max: number, seconds = 600) {
  const h = await headers()
  const who = visitorDay(visitorIp(h), '', env.appSecret!)
  const { data } = await serverDb().rpc('hit_rate_limit', { p_bucket: `${what}:${who}`, p_seconds: seconds, p_max: max })
  return data === true
}

async function sendLink(address: string, create: boolean, next: string) {
  const { error } = await (await userDb()).auth.signInWithOtp({ email: address, options: { shouldCreateUser: create } })
  if (next !== '/members') (await cookies()).set('next', next, { httpOnly: true, sameSite: 'lax', secure: env.siteUrl.startsWith('https'), maxAge: 3600, path: '/' })
  if (!error) return null
  if (error.code === 'otp_disabled' || error.code === 'signup_disabled' || error.code === 'user_not_found') return null // not a member: say nothing that reveals it
  if (error.status === 429) return TRY_LATER
  console.error('sign-in email failed', error.code, error.status)
  return "We couldn't send the email just now. Please try again in a few minutes."
}

const joinSchema = z.object({ full_name: z.string().trim().min(1, 'Please add your name.').max(120), email, organisation: text(160), job_title: text(120) })

export async function join(_: FormState, form: FormData): Promise<FormState> {
  if (form.get('website')) return { ok: 'Check your email for a link to finish joining.' } // a bot filled the hidden box
  const parsed = joinSchema.safeParse({ full_name: form.get('full_name'), email: form.get('email'), organisation: form.get('organisation') ?? '', job_title: form.get('job_title') ?? '' })
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  if (await tooMany('join', 8)) return { error: TRY_LATER }
  const p = parsed.data, consent = form.get('consent') === 'yes'
  const arrival = readSource({ utm_source: form.get('utm_source'), utm_medium: form.get('utm_medium'), utm_campaign: form.get('utm_campaign'), referrer: form.get('referrer') }, new URL(env.siteUrl).hostname)
  const landing = String(form.get('landing_path') ?? '').slice(0, 300) || null
  const details = {
    full_name: p.full_name, organisation: p.organisation, job_title: p.job_title,
    ...(consent && { marketing_consent: true, consent_at: new Date().toISOString(), consent_wording: CONSENT_WORDING, consent_source: 'join form', unsubscribed_at: null }),
  }
  const db = serverDb()
  const { data: existing, error } = await db.from('contacts').select('id, confirmed_at').eq('email', p.email).maybeSingle()
  if (error) return { error: BROKEN }
  if (!existing) {
    const { data, error } = await db.from('contacts').insert({ email: p.email, ...details, ...arrival, landing_path: landing }).select('id').single()
    if (error) return { error: BROKEN }
    await db.from('contact_events').insert([{ contact_id: data.id, kind: 'joined' }, ...(consent ? [{ contact_id: data.id, kind: 'consent_given' }] : [])])
    await db.from('site_events').insert({ kind: 'join_started', path: landing ?? '/join', ...arrival })
  } else if (!existing.confirmed_at) {
    // A confirmed member's record is only ever changed by that member, after signing in.
    await db.from('contacts').update(details).eq('id', existing.id)
  }
  const problem = await sendLink(p.email, true, safeNext(form.get('next') as string))
  return problem ? { error: problem } : { ok: `Nearly there. We've sent a link to ${p.email}. Open it to finish joining.` }
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const next = safeNext(form.get('next') as string)
  const address = email.safeParse(form.get('email'))
  if (!address.success) return { error: address.error.issues[0].message }
  const code = String(form.get('code') ?? '').replace(/\s/g, '')
  if (code) {
    if (await tooMany('code', 10)) return { error: TRY_LATER }
    const { error } = await (await userDb()).auth.verifyOtp({ email: address.data, token: code, type: 'email' })
    if (error) return { error: "That code didn't work. It may have expired, so ask for a new one." }
    await afterSignIn()
    redirect(next)
  }
  if (await tooMany('sign-in', 8)) return { error: TRY_LATER }
  const problem = await sendLink(address.data, false, next)
  return problem ? { error: problem } : { ok: "If that address belongs to a member, a link and a code are on their way." }
}

/** The link in the email opens a page with a button, because some mail systems open links to scan them and would use it up. */
export async function confirmEmail(_: FormState, form: FormData): Promise<FormState> {
  const { error } = await (await userDb()).auth.verifyOtp({ token_hash: String(form.get('token_hash') ?? ''), type: 'email' })
  if (error) return { error: 'That link has expired or has already been used. Ask for a new one on the sign-in page.' }
  await afterSignIn()
  const store = await cookies(), next = safeNext(store.get('next')?.value)
  store.delete('next')
  redirect(next)
}

async function afterSignIn() {
  const user = await userDb()
  const { data } = await user.auth.getUser()
  const address = data.user?.email?.toLowerCase()
  if (address && data.user?.email_confirmed_at && env.adminEmails.includes(address)) {
    await serverDb().from('profiles').update({ role: 'admin' }).eq('id', data.user.id)
  }
  await user.rpc('record_my_event', { p_kind: 'signed_in' })
}

/** Copying a prompt counts as using it, for members only. */
export async function promptCopied(id: string) {
  if (!z.uuid().safeParse(id).success) return
  const db = await userDb()
  const { data: r } = await db.from('resources').select('title').eq('id', id).maybeSingle()
  if (r) await db.rpc('record_my_event', { p_kind: 'resource_opened', p_detail: { title: r.title } })
}

export async function signOut() {
  await (await userDb()).auth.signOut({ scope: 'local' })
  redirect('/')
}

export async function saveDetails(_: FormState, form: FormData): Promise<FormState> {
  await requireMember('/account')
  const get = (k: string, max: number) => String(form.get(k) ?? '').slice(0, max)
  const { error } = await (await userDb()).rpc('update_my_details', {
    p_name: get('full_name', 120), p_organisation: get('organisation', 160), p_job_title: get('job_title', 120), p_youtube: get('youtube_handle', 100),
    p_consent: form.get('consent') === 'yes', p_wording: CONSENT_WORDING,
  })
  if (error) return { error: BROKEN }
  revalidatePath('/account')
  return { ok: 'Saved.' }
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireMember('/account')
  if (viewer.role === 'admin') return { error: "An admin account can't be deleted here." }
  if (form.get('sure') !== 'yes') return { error: 'Tick the box first, so this never happens by accident.' }
  const db = serverDb()
  const { data: profile } = await db.from('profiles').select('contact_id').eq('id', viewer.id).single()
  const { error } = await db.auth.admin.deleteUser(viewer.id)
  if (error || !profile) return { error: BROKEN }
  await db.from('contacts').delete().eq('id', profile.contact_id)
  await (await userDb()).auth.signOut({ scope: 'local' })
  redirect('/?goodbye=1')
}

const KINDS = ['sponsorship', 'consultancy', 'workshop', 'programme', 'speaking', 'other'] as const
const enquirySchema = z.object({ full_name: z.string().trim().min(1, 'Please add your name.').max(120), email, organisation: text(160), kind: z.enum(KINDS), message: z.string().trim().min(10, 'Tell us a little more.').max(4000) })

export async function enquire(_: FormState, form: FormData): Promise<FormState> {
  const thanks = { ok: "Thank you. We've got your message and will reply by email." }
  if (form.get('website')) return thanks
  const parsed = enquirySchema.safeParse(Object.fromEntries(['full_name', 'email', 'organisation', 'kind', 'message'].map((k) => [k, form.get(k) ?? ''])))
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  if (await tooMany('enquiry', 4, 3600)) return { error: TRY_LATER }
  const p = parsed.data, db = serverDb()
  const arrival = readSource({ utm_source: form.get('utm_source'), utm_medium: form.get('utm_medium'), utm_campaign: form.get('utm_campaign'), referrer: form.get('referrer') }, new URL(env.siteUrl).hostname)
  let { data: contact } = await db.from('contacts').select('id, stage').eq('email', p.email).maybeSingle()
  if (!contact) contact = (await db.from('contacts').insert({ email: p.email, full_name: p.full_name, organisation: p.organisation, stage: 'lead', ...arrival }).select('id, stage').single()).data
  else if (contact.stage !== 'customer') await db.from('contacts').update({ stage: 'lead' }).eq('id', contact.id)
  if (!contact) return { error: BROKEN }
  const saved = await Promise.all([
    db.from('deals').insert({ contact_id: contact.id, kind: p.kind, title: `${p.kind[0].toUpperCase()}${p.kind.slice(1)}: ${p.organisation ?? p.full_name}`, next_step: 'Reply to the enquiry' }),
    db.from('contact_notes').insert({ contact_id: contact.id, body: `Website enquiry from ${p.full_name}${p.organisation ? `, ${p.organisation}` : ''} (${p.kind}):\n\n${p.message}`, author: null }),
    db.from('contact_events').insert({ contact_id: contact.id, kind: 'enquiry', detail: { kind: p.kind } }),
    db.from('site_events').insert({ kind: 'enquiry', path: '/work-with-us', ...arrival }),
  ])
  return saved.some((r) => r.error) ? { error: BROKEN } : thanks
}

export async function unsubscribe(_: FormState, form: FormData): Promise<FormState> {
  const { stopEmails } = await import('@/lib/unsubscribe')
  return (await stopEmails(String(form.get('t') ?? ''))) ? { ok: "Done. You won't get any more of these emails. Your membership still works." } : { error: "That link isn't one of ours, or it is incomplete." }
}
