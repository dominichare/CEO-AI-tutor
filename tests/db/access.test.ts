// What each kind of person can and can't reach through the database's own web address, which anyone can call.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter((l) => /^[A-Z]/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const url = env.NEXT_PUBLIC_SUPABASE_URL
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('These tests only run on a local database.')
const make = (key: string) => createClient(url, key, { auth: { persistSession: false } })
const server = make(env.SUPABASE_SECRET_KEY), anon = make(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
const run = Date.now().toString(36)
let member: SupabaseClient, editor: SupabaseClient, draft: string, live: string, ids: Record<string, string>

async function person(name: string, role = 'member') {
  const email = `${name}-${run}@example.com`, password = 'long-test-password'
  const { data, error } = await server.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  if (role !== 'member') await server.from('profiles').update({ role }).eq('id', data.user.id)
  const db = make(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  await db.auth.signInWithPassword({ email, password })
  return db
}
beforeAll(async () => {
  member = await person('member'); editor = await person('editor', 'editor')
  const n = 100000 + Math.floor(Math.random() * 1e8)
  const v = await server.from('videos').insert([{ number: n, slug: `live-${run}`, title: 'Live', status: 'published' }, { number: n + 1, slug: `draft-${run}`, title: 'Draft', status: 'idea' }]).select('id')
  ;[live, draft] = v.data!.map((x) => x.id)
  const r = await server.from('resources').insert([
    { video_id: live, kind: 'prompt', title: 'open', body: 'open text', access: 'public' }, { video_id: live, kind: 'prompt', title: 'members', body: 'member text', access: 'member' },
    { video_id: live, kind: 'prompt', title: 'paid', body: 'paid text', access: 'paid' }, { video_id: draft, kind: 'prompt', title: 'draft', body: 'draft text', access: 'public' },
  ]).select('id, title')
  ids = Object.fromEntries(r.data!.map((x) => [x.title, x.id]))
})
const titles = async (db: SupabaseClient) => ((await db.from('resources').select('title').in('id', Object.values(ids))).data ?? []).map((r) => r.title).sort()

describe('content', () => {
  it('opens only what each person may open', async () => {
    expect(await titles(anon)).toEqual(['open'])
    expect(await titles(member)).toEqual(['members', 'open'])
    expect(await titles(editor)).toEqual(['draft', 'members', 'open', 'paid'])
  })
  it('shows visitors locked titles but never their contents or drafts', async () => {
    const { data } = await anon.from('resource_catalogue').select('*').in('id', Object.values(ids))
    expect(data!.map((r) => r.title).sort()).toEqual(['members', 'open', 'paid'])
    expect(JSON.stringify(data)).not.toContain('text')
  })
  it('hides unpublished videos and every script', async () => {
    expect((await anon.from('videos').select('id').in('id', [live, draft])).data).toHaveLength(1)
    expect((await anon.from('video_production').select('*')).error).toBeTruthy()
    expect((await member.from('video_production').select('*')).data ?? []).toHaveLength(0)
  })
})

describe('people and secrets', () => {
  const PRIVATE = ['contacts', 'contact_notes', 'contact_events', 'deals', 'income', 'costs', 'campaigns', 'campaign_recipients', 'site_events', 'youtube_channel_daily', 'youtube_video_stats', 'youtube_channel_totals', 'youtube_public_subscribers']
  it.each(PRIVATE)('%s is closed to visitors and members', async (t) => {
    await server.from('site_events').insert({ kind: 'page_view' })
    expect((await anon.from(t).select('*')).error).toBeTruthy()
    expect((await member.from(t).select('*')).data ?? []).toHaveLength(0)
  })
  it.each(['youtube_connection', 'publish_jobs', 'rate_limits'])('%s is closed even to staff', async (t) => {
    expect((await editor.from(t).select('*')).error).toBeTruthy()
  })
  it('a member can’t promote themselves or edit content', async () => {
    expect((await member.from('profiles').update({ role: 'admin' }).neq('role', 'x').select()).error).toBeTruthy()
    expect((await member.from('videos').update({ title: 'hacked' }).eq('id', live).select()).data ?? []).toHaveLength(0)
    expect((await member.from('resources').insert({ kind: 'prompt', title: 'x', body: 'x' })).error).toBeTruthy()
    expect((await member.from('site_settings').update({ brand_name: 'x' }).eq('id', true).select()).data ?? []).toHaveLength(0)
  })
  it('an editor can’t change settings, roles or send email', async () => {
    expect((await editor.from('site_settings').update({ brand_name: 'x' }).eq('id', true).select()).data ?? []).toHaveLength(0)
    expect((await editor.from('profiles').update({ role: 'admin' }).neq('role', 'x').select()).error).toBeTruthy()
    expect((await editor.rpc('start_campaign', { p_id: crypto.randomUUID() })).error).toBeTruthy()
  })
  it('internal functions can’t be called from outside', async () => {
    for (const [fn, args] of [['claim_campaign_batch', { p_limit: 1 }], ['housekeeping', {}], ['hit_rate_limit', { p_bucket: 'x', p_seconds: 1, p_max: 1 }]] as const) {
      expect((await anon.rpc(fn, args)).error).toBeTruthy()
      expect((await member.rpc(fn, args)).error).toBeTruthy()
    }
    expect((await member.rpc('funnel', { p_from: '2026-01-01', p_to: '2028-01-01' })).error).toBeTruthy()
    expect((await member.rpc('record_my_event', { p_kind: 'enquiry' })).error).toBeTruthy()
  })
  it('members see their own details, without the team’s labels', async () => {
    const { data } = await member.rpc('my_details')
    expect(data.email).toBe(`member-${run}@example.com`)
    expect(data).not.toHaveProperty('stage')
    expect(data).not.toHaveProperty('unsubscribe_token')
  })
  it('candidate looks stay private', async () => {
    await server.from('looks').upsert({ slug: 'secret-look', data: {} })
    expect((await anon.from('looks').select('slug').eq('slug', 'secret-look')).data).toHaveLength(0)
    expect((await editor.from('looks').select('slug').eq('slug', 'secret-look')).data).toHaveLength(1)
    await server.from('looks').delete().eq('slug', 'secret-look')
  })
})

describe('files', () => {
  it('follow the same rules as the prompts', async () => {
    const path = `${run}/file.txt`
    await server.storage.from('resources').upload(path, new Blob(['hello']))
    await server.from('resources').insert({ video_id: live, kind: 'document', title: 'file', storage_path: path, access: 'member' })
    expect((await anon.storage.from('resources').createSignedUrl(path, 60)).error).toBeTruthy()
    expect((await member.storage.from('resources').createSignedUrl(path, 60)).data?.signedUrl).toBeTruthy()
    expect((await member.storage.from('resources').upload(`${run}/mine.txt`, new Blob(['x']))).error).toBeTruthy()
  })
})

it('email only goes to people who agreed and confirmed, each once', async () => {
  const c = await server.from('contacts').insert([
    { email: `yes-${run}@example.com`, confirmed_at: new Date().toISOString(), marketing_consent: true, consent_at: new Date().toISOString(), consent_wording: 'w' },
    { email: `unconfirmed-${run}@example.com`, confirmed_at: null, marketing_consent: true, consent_at: new Date().toISOString(), consent_wording: 'w' },
    { email: `left-${run}@example.com`, confirmed_at: new Date().toISOString(), marketing_consent: true, consent_at: new Date().toISOString(), consent_wording: 'w' },
  ]).select('id, email')
  const admin = await person('admin', 'admin')
  const m = await admin.from('campaigns').insert({ subject: 's', body: 'b' }).select('id').single()
  await admin.rpc('start_campaign', { p_id: m.data!.id })
  expect((await admin.rpc('start_campaign', { p_id: m.data!.id })).error).toBeTruthy()
  await server.from('contacts').update({ marketing_consent: false }).eq('id', c.data![2].id) // changed their mind after it was queued
  const [a, b] = await Promise.all([server.rpc('claim_campaign_batch', { p_limit: 500 }), server.rpc('claim_campaign_batch', { p_limit: 500 })])
  const mine = [...a.data, ...b.data].map((r: { email: string }) => r.email).filter((e) => e.includes(run))
  expect(mine).toEqual([`yes-${run}@example.com`])
  await server.from('campaigns').delete().eq('id', m.data!.id)
})

describe('dashboard', () => {
  it('counts a visit once, under the first source, so sources add up to the total', async () => {
    const at = (h: number) => `2019-05-01T0${h}:00:00Z`
    const row = (visitor_day: string, source: string, h: number) => ({ kind: 'page_view', source, visitor_day: `${visitor_day}-${run}`, created_at: at(h) })
    expect((await server.from('site_events').insert([row('a', 'youtube', 1), row('a', 'google', 2), row('b', 'google', 1)])).error).toBeNull()
    const { data } = await editor.rpc('funnel', { p_from: '2019-05-01', p_to: '2019-05-02' })
    await server.from('site_events').delete().like('visitor_day', `%-${run}`)
    expect(data.visitor_days).toBe(2)
    expect(data.from_youtube).toBe(1)
    expect(Object.fromEntries(data.by_source.map((s: { source: string; visitor_days: number }) => [s.source, s.visitor_days]))).toEqual({ youtube: 1, google: 1 })
  })
})
