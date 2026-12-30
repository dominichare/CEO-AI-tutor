'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin, requireStaff } from '@/lib/guard'
import { release } from '@/lib/publishing'
import { must, type FormState } from '@/lib/result'
import { serverDb } from '@/lib/supabase'
import { disconnect, syncYouTube, updateDetails } from '@/lib/youtube'
import { detailsFor } from '@/lib/publishing'
import { londonToIso } from '@/lib/london'

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const orNull = (s: string) => s || null
const words = (s: string) => s.split(/[,\n]/).map((t) => t.trim()).filter(Boolean)
const idOf = (f: FormData, k = 'id') => z.uuid().parse(f.get(k))

/** Turns database refusals into something a person can act on. */
function explain(e: { code?: string; message: string }): string {
  if (e.code === '23505') return 'That is already in use. Choose a different one.'
  if (e.code === '23514' || e.code === '22P02' || e.code === '22001') return 'One of those boxes has something in it that doesn’t fit. Check and try again.'
  if (e.code === '42501') return 'You don’t have permission to do that.'
  return e.message
}
const outcome = (error: { code?: string; message: string } | null, ok: string, path: string): FormState => {
  if (error) return { error: explain(error) }
  revalidatePath(path)
  return { ok }
}
const caught = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : 'That didn’t work. Please try again.' })

// ------------------------------------------------------------- videos
export async function addVideo(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const title = str(f, 'title'), last = must(await db.from('videos').select('number').order('number', { ascending: false }).limit(1))
  const slug = title.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!slug) return { error: 'Give it a title first.' }
  const { data, error } = await db.from('videos').insert({ title, slug, number: (last[0]?.number ?? 0) + 1 }).select('id').single()
  if (error) return { error: explain(error) }
  redirect(`/studio/videos/${data.id}`)
}

export async function saveVideo(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = idOf(f), minutes = str(f, 'minutes')
  const { error } = await db.from('videos').update({
    title: str(f, 'title'), slug: str(f, 'slug'), number: Number(str(f, 'number')), summary: str(f, 'summary'), level: str(f, 'level') || 'Start here', minutes: minutes ? Number(minutes) : null,
    what_worked: str(f, 'what_worked'), what_didnt: str(f, 'what_didnt'), the_tension: str(f, 'the_tension'),
  }).eq('id', id)
  if (error) return { error: explain(error) }
  const second = await db.from('video_production').update({
    description: str(f, 'description'), tags: words(str(f, 'tags')), chapters: str(f, 'chapters'), first_comment: str(f, 'first_comment'), script: str(f, 'script'),
    synthetic_media: f.get('synthetic_media') === 'yes', paid_placement: f.get('paid_placement') === 'yes',
  }).eq('video_id', id)
  return outcome(second.error, 'Saved.', `/studio/videos/${id}`)
}

const STAGES = ['idea', 'scripted', 'production', 'ready', 'archived'] as const
/** Going live has its own button, so this can't publish anything. */
export async function moveVideo(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = idOf(f), status = z.enum(STAGES).safeParse(f.get('status'))
  if (!status.success) return { error: 'Choose a stage.' }
  const { data, error } = await db.from('videos').update({ status: status.data }).eq('id', id).not('status', 'in', '(published,scheduled)').select('id')
  if (!error && !data.length) return { error: 'It is live or scheduled. Take it down first, below.' }
  return outcome(error, 'Moved.', `/studio/videos/${id}`)
}

export async function linkYouTube(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = idOf(f), raw = str(f, 'youtube')
  const found = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|video\/)([\w-]{11})/)?.[1] ?? (/^[\w-]{11}$/.test(raw) ? raw : null)
  if (raw && !found) return { error: 'That doesn’t look like a YouTube link.' }
  const { error } = await db.from('videos').update({ youtube_id: found }).eq('id', id)
  return outcome(error, found ? 'Linked.' : 'Link removed. The video itself is still on YouTube.', `/studio/videos/${id}`)
}

/** Everything that changes who can see a video. The person has pressed a button naming exactly this. */
export async function releaseVideo(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff()
  const id = idOf(f), how = str(f, 'how')
  try {
    let message: string
    if (how === 'schedule') {
      const at = londonToIso(str(f, 'at'))
      if (!at) return { error: 'Choose a date and time.' }
      if (Date.parse(at) < Date.now() + 5 * 60_000) return { error: 'Choose a time at least five minutes from now.' }
      message = await release(id, { at })
    } else message = await release(id, { to: z.enum(['public', 'unlisted', 'private']).parse(how) })
    revalidatePath('/', 'layout')
    return { ok: message }
  } catch (e) { return caught(e) }
}

export async function pushDetails(_: FormState, f: FormData): Promise<FormState> {
  await requireStaff()
  try {
    const d = await detailsFor(idOf(f))
    if (!d?.youtubeId) return { error: 'Upload the video first.' }
    await updateDetails(d.youtubeId, d)
    return { ok: 'Title, description and tags are up to date on YouTube.' }
  } catch (e) { return caught(e) }
}

export async function addResource(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const video = str(f, 'video_id') ? idOf(f, 'video_id') : null, file = f.get('file')
  const body = str(f, 'body'), url = str(f, 'url'), hasFile = file instanceof File && file.size > 0
  if ([body, url, hasFile].filter(Boolean).length > 1) return { error: 'Use one of text, link or file, not several.' }
  if (hasFile && file.size > 4_000_000) return { error: 'Files here can be up to 4 MB. For something bigger, share a link instead.' }
  let path: string | null = null
  if (hasFile) {
    path = `${crypto.randomUUID()}/${file.name.replace(/[^\w.-]+/g, '-').slice(-100)}`
    const { error } = await db.storage.from('resources').upload(path, file, { contentType: file.type || 'application/octet-stream' })
    if (error) return { error: `The file didn’t upload: ${error.message}` }
  }
  const { error } = await db.from('resources').insert({ video_id: video, kind: str(f, 'kind'), title: str(f, 'title'), description: str(f, 'description'), body: orNull(body), url: orNull(url), storage_path: path, access: str(f, 'access'), position: Number(str(f, 'position')) || 0 })
  if (error && path) await db.storage.from('resources').remove([path])
  return outcome(error, 'Added.', `/studio/videos/${video ?? ''}`)
}

export async function removeResource(f: FormData) {
  const { db } = await requireStaff()
  const { data } = await db.from('resources').delete().eq('id', idOf(f)).select('storage_path, video_id').maybeSingle()
  if (data?.storage_path) await db.storage.from('resources').remove([data.storage_path])
  revalidatePath(`/studio/videos/${data?.video_id ?? ''}`)
}

// ------------------------------------------------------------- people
export async function savePerson(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = idOf(f)
  const { error } = await db.from('contacts').update({ full_name: orNull(str(f, 'full_name')), organisation: orNull(str(f, 'organisation')), job_title: orNull(str(f, 'job_title')), stage: str(f, 'stage'), tags: words(str(f, 'tags')) }).eq('id', id)
  return outcome(error, 'Saved.', `/studio/people/${id}`)
}
export async function addPerson(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const email = z.email().safeParse(str(f, 'email').toLowerCase())
  if (!email.success) return { error: 'Check the email address.' }
  // Added by hand means no marketing consent: only the person can give that.
  const { data, error } = await db.from('contacts').insert({ email: email.data, full_name: orNull(str(f, 'full_name')), organisation: orNull(str(f, 'organisation')), stage: 'lead', source: 'added by hand' }).select('id').single()
  if (error) return { error: error.code === '23505' ? 'That person is already here.' : explain(error) }
  redirect(`/studio/people/${data.id}`)
}
export async function addNote(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = idOf(f), body = str(f, 'body')
  if (!body) return { error: 'The note is empty.' }
  const { error } = await db.from('contact_notes').insert({ contact_id: id, body })
  return outcome(error, 'Note added.', `/studio/people/${id}`)
}
export async function deletePerson(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireAdmin()
  const id = idOf(f)
  if (f.get('sure') !== 'yes') return { error: 'Tick the box first.' }
  const { data: p } = await db.from('profiles').select('id, role').eq('contact_id', id).maybeSingle()
  if (p?.role === 'admin') return { error: 'An admin can’t be deleted here.' }
  if (p) { const { error } = await serverDb().auth.admin.deleteUser(p.id); if (error) return { error: error.message } }
  const { error } = await db.from('contacts').delete().eq('id', id)
  if (error) return { error: explain(error) }
  redirect('/studio/people')
}
export async function setRole(_: FormState, f: FormData): Promise<FormState> {
  const { viewer } = await requireAdmin()
  const id = idOf(f), role = z.enum(['member', 'editor', 'admin']).parse(f.get('role')), plan = z.enum(['member', 'paid']).parse(f.get('plan'))
  const db = serverDb(), { data: p } = await db.from('profiles').select('id').eq('contact_id', id).maybeSingle()
  if (!p) return { error: 'They haven’t signed in yet.' }
  if (p.id === viewer.id && role !== 'admin') return { error: 'You can’t remove your own admin access.' }
  const { error } = await db.from('profiles').update({ role, plan }).eq('id', p.id)
  return outcome(error, 'Access changed.', `/studio/people/${id}`)
}

// ------------------------------------------------------------- money
export async function saveDeal(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const id = str(f, 'id'), value = str(f, 'value')
  const row = { title: str(f, 'title'), kind: str(f, 'kind'), stage: str(f, 'stage'), value: value ? Number(value) : null, next_step: str(f, 'next_step'), next_date: orNull(str(f, 'next_date')) }
  const contact = str(f, 'contact_id')
  const { error } = id ? await db.from('deals').update(row).eq('id', idOf(f)) : await db.from('deals').insert({ ...row, contact_id: contact || null })
  return outcome(error, 'Saved.', '/studio/deals')
}
export async function addIncome(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const { error } = await db.from('income').insert({ received_on: str(f, 'on'), kind: str(f, 'kind'), amount: Number(str(f, 'amount')), description: str(f, 'description') })
  return outcome(error, 'Income recorded.', '/studio/deals')
}
export async function addCost(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireStaff()
  const { error } = await db.from('costs').insert({ spent_on: str(f, 'on'), amount: Number(str(f, 'amount')), description: str(f, 'description') })
  return outcome(error, 'Cost recorded.', '/studio/deals')
}
export async function removeLedger(f: FormData) {
  const { db } = await requireStaff()
  must(await db.from(f.get('table') === 'costs' ? 'costs' : 'income').delete().eq('id', idOf(f)).select('id'))
  revalidatePath('/studio/deals')
}

// ------------------------------------------------------------- email
export async function saveCampaign(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireAdmin()
  const row = { subject: str(f, 'subject'), body: str(f, 'body') }, id = str(f, 'id')
  const { error } = id ? await db.from('campaigns').update(row).eq('id', idOf(f)).eq('status', 'draft') : await db.from('campaigns').insert(row)
  return outcome(error, 'Draft saved. Nothing has been sent.', '/studio/email')
}
export async function sendCampaign(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireAdmin()
  const { configured } = await import('@/lib/env')
  if (!configured.email || !configured.jobs) return { error: 'Email sending isn’t set up yet. See Settings.' }
  const { data: s } = await db.from('site_settings').select('legal_name, legal_address').single()
  if (!s?.legal_name || !s.legal_address) return { error: 'Add your legal name and address in Settings first. Every marketing email has to show them.' }
  if (f.get('sure') !== 'yes') return { error: 'Tick the box to confirm.' }
  const { data, error } = await db.rpc('start_campaign', { p_id: idOf(f) })
  return outcome(error, `On its way to ${data} ${data === 1 ? 'person' : 'people'}, a few at a time.`, '/studio/email')
}

// ------------------------------------------------------------- settings
export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireAdmin()
  const { error } = await db.from('site_settings').update(Object.fromEntries(['brand_name', 'subtitle', 'search_title', 'search_description', 'tagline', 'headline', 'intro', 'presenter', 'about', 'contact_email', 'legal_name', 'legal_address'].map((k) => [k, str(f, k)]))).eq('id', true)
  if (!error) revalidatePath('/', 'layout')
  return outcome(error, 'Saved.', '/studio/settings')
}
export async function chooseLook(_: FormState, f: FormData): Promise<FormState> {
  const { db } = await requireAdmin()
  const { findLook } = await import('@/lib/looks')
  const look = await findLook(str(f, 'look')), store = await cookies()
  if (f.get('do') === 'preview') {
    store.set('look-preview', look.slug, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 })
    revalidatePath('/', 'layout')
    return { ok: `Only you can see the site in ${look.name}, for the next hour. Press View site.` }
  }
  store.delete('look-preview')
  const withWords = f.get('words') === 'yes' && look.slug !== 'plain'
  const { error } = await db.from('site_settings').update({ look: look.slug, ...(withWords && { brand_name: look.name, tagline: look.tagline, ...(look.subtitle && { subtitle: look.subtitle }), ...(look.pageTitle && { search_title: look.pageTitle }), ...(look.description && { search_description: look.description }), headline: look.headline ?? '', ...(look.intro && { intro: look.intro }) }) }).eq('id', true)
  if (!error) revalidatePath('/', 'layout')
  return outcome(error, `The site now wears ${look.name}.`, '/studio/settings')
}
export async function syncNow(): Promise<FormState> {
  await requireStaff()
  try {
    const r = await syncYouTube()
    revalidatePath('/studio', 'layout')
    return r.connected ? { ok: 'YouTube figures are up to date.' } : { error: 'Connect a channel first.' }
  } catch (e) { return caught(e) }
}
export async function disconnectYouTube(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin()
  if (f.get('sure') !== 'yes') return { error: 'Tick the box first.' }
  try { await disconnect(); revalidatePath('/studio', 'layout'); return { ok: 'Disconnected, and the YouTube figures are deleted here.' } } catch (e) { return caught(e) }
}
