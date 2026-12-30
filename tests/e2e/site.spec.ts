import { expect, test, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter((l) => /^[A-Z]/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
if (!/127\.0\.0\.1|localhost/.test(env.NEXT_PUBLIC_SUPABASE_URL)) throw new Error('These tests only run on a local database.')
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const run = Date.now().toString(36), google = 'http://localhost:4010', mail = 'http://127.0.0.1:54324'
const cron = (job: string) => fetch(`http://localhost:3000/api/cron/${job}`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
const googleState = async () => (await fetch(`${google}/_state`)).json()

async function latestMail(to: string) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()
    if (list.messages?.length) return (await fetch(`${mail}/api/v1/message/${list.messages[0].ID}`)).json()
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`No mail for ${to}`)
}
const linkIn = (m: { HTML: string }) => m.HTML.match(/href="([^"]*auth\/confirm[^"]*)"/)![1].replace(/&amp;/g, '&')

async function signInAs(page: Page, email: string) {
  await fetch(`${mail}/api/v1/messages`, { method: 'DELETE' })
  await db.from('rate_limits').delete().neq('bucket', '')
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await expect(page.getByRole('status')).toContainText('on their way')
  const code = (await latestMail(email)).HTML.match(/letter-spacing:3px">(\d+)</)![1]
  await page.getByLabel('Code from the email').fill(code)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(/members/)
}

const N = 900000 + Math.floor(Math.random() * 90000)
let live: string, target: string
test.beforeAll(async () => {
  await fetch(`${google}/_reset`)
  await db.from('youtube_connection').delete().eq('id', true)
  await db.auth.admin.createUser({ email: 'admin@example.com', email_confirm: true })
  await db.from('site_settings').update({ look: 'plain', legal_name: 'Test Ltd', legal_address: '1 Road', brand_name: 'Test brand', subtitle: 'Useful words', search_title: 'Useful words for busy people', search_description: 'What a busy person finds here.' }).eq('id', true)
  await db.from('contacts').update({ marketing_consent: false }).eq('marketing_consent', true)
  const v = await db.from('videos').insert([{ number: N, slug: `live-${run}`, title: `Live ${run}`, status: 'published', summary: 'Sum' }, { number: N + 1, slug: `new-${run}`, title: `New ${run}`, status: 'production', summary: 'Next one' }]).select('id')
  ;[live, target] = v.data!.map((x) => x.id)
  await db.from('resources').insert([{ video_id: live, kind: 'prompt', title: 'Open prompt', body: 'OPEN TEXT', access: 'public' }, { video_id: live, kind: 'prompt', title: 'Member prompt', body: 'MEMBER TEXT', access: 'member' }])
})
test.afterAll(async () => { await db.from('videos').delete().gte('number', 900000) })

test('a visitor from YouTube joins, confirms and gets the member prompt', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const email = `join-${run}@example.com`
  await page.goto(`/videos/live-${run}?utm_source=youtube&utm_medium=description&utm_campaign=v01`)
  await expect(page.getByText('OPEN TEXT')).toBeVisible()
  await expect(page.getByText('MEMBER TEXT')).toHaveCount(0)
  await page.getByRole('link', { name: 'Join free to open everything' }).click()
  await page.getByLabel('Your name').fill('Jo Bloggs')
  await page.getByLabel('Email', { exact: true }).fill(email)
  expect(await page.getByRole('checkbox').isChecked()).toBe(false)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Join free' }).click()
  await expect(page.getByRole('status')).toContainText('Nearly there')
  await page.goto(linkIn(await latestMail(email)))
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForURL(`**/videos/live-${run}`)
  await expect(page.getByText('MEMBER TEXT')).toBeVisible()
  const { data } = await db.from('contacts').select('*').eq('email', email).single()
  expect(data).toMatchObject({ source: 'youtube', utm_campaign: 'v01', stage: 'member', marketing_consent: true, full_name: 'Jo Bloggs' })
  expect(data.consent_wording).toContain('new video')
  await page.goto('/studio')
  await expect(page).toHaveURL(/members/) // a member can't reach the studio
  expect(errors).toEqual([])
})

test('someone else can’t change a member’s record from the join form, and strangers learn nothing', async ({ page }) => {
  const email = `join-${run}@example.com`
  await db.from('rate_limits').delete().neq('bucket', '')
  await new Promise((r) => setTimeout(r, 1100))
  await page.goto('/join')
  await page.getByLabel('Your name').fill('Impostor')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Join free' }).click()
  await expect(page.getByRole('status')).toContainText('Nearly there')
  expect((await db.from('contacts').select('full_name').eq('email', email).single()).data!.full_name).toBe('Jo Bloggs')
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(`nobody-${run}@example.com`)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await expect(page.getByRole('status')).toContainText('If that address belongs to a member')
})

test('the subtitle goes wherever people find the name', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Test brand: Useful words for busy people')
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', 'What a busy person finds here.')
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'Test brand: Useful words for busy people')
  await expect(page.locator('header .wordmark')).toContainText('Useful words')
  await page.goto('/videos')
  await expect(page).toHaveTitle('Videos | Test brand')
})

test('a mistake in a form keeps what was typed', async ({ page }) => {
  await page.goto('/work-with-us')
  await page.getByLabel('Your name').fill('Pat Lee')
  await page.getByLabel('Email').fill('pat@example.com')
  await page.getByLabel('What do you have in mind?').fill('Short')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('status')).toContainText('Tell us a little more')
  await expect(page.getByLabel('Your name')).toHaveValue('Pat Lee')
})

test('an enquiry becomes a person, a note and an opportunity', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Ask about the programme' }).click()
  await expect(page.getByLabel("It's about")).toHaveValue('programme')
  await page.getByLabel('Your name').fill('Pat Lee')
  await page.getByLabel('Email').fill(`pat-${run}@example.com`)
  await page.getByLabel('What do you have in mind?').fill('Three of our directors would like to join.')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('status')).toContainText('Thank you')
  const { data } = await db.from('contacts').select('stage, marketing_consent, deals(kind, stage), contact_notes(body)').eq('email', `pat-${run}@example.com`).single()
  expect(data).toMatchObject({ stage: 'lead', marketing_consent: false, deals: [{ kind: 'programme', stage: 'new' }] })
})

test('staff connect YouTube, upload through a dropped connection, publish, schedule and see the figures', async ({ page }) => {
  await signInAs(page, 'admin@example.com')
  await page.goto('/studio/settings')
  await page.getByRole('button', { name: 'Connect a channel' }).click()
  await expect(page.getByText('Your channel is connected.')).toBeVisible()
  expect(JSON.stringify((await db.from('youtube_connection').select('*').single()).data)).not.toContain('refresh-1')

  await page.goto(`/studio/videos/${target}`)
  await page.getByLabel('First comment').fill('Here is the prompt')
  await page.getByRole('button', { name: 'Save details' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  const add = page.locator('.panel', { hasText: 'Add one' })
  await add.getByLabel('Title').fill('Big file')
  await add.getByLabel('Kind').selectOption('document')
  await add.locator('input[type=file]').setInputFiles({ name: 'Board pack.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(3_900_000, 1) })
  await add.getByRole('button', { name: 'Add' }).click()
  await expect(add.getByText('Added.')).toBeVisible()
  const { data: file } = await db.from('resources').select('id').eq('title', 'Big file').eq('video_id', target).single()
  expect((await (await page.request.get(`/api/files/${file!.id}`)).body()).length).toBe(3_900_000)
  await fetch(`${google}/_set`, { method: 'POST', body: JSON.stringify({ dropNext: 1 }) })
  await page.getByLabel('Finished video file').setInputFiles({ name: 'cut.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(9 * 1024 * 1024 + 17, 1) })
  await page.getByRole('button', { name: 'Upload to YouTube as private' }).click()
  await expect(page.getByRole('button', { name: 'Make it public now' })).toBeVisible({ timeout: 25_000 })
  let g = await googleState()
  let [id, sent] = Object.entries(g.videos)[0] as [string, { snippet: { description: string }; status: Record<string, unknown>; paidProductPlacementDetails: unknown }]
  expect(sent.status).toMatchObject({ privacyStatus: 'private', containsSyntheticMedia: true, selfDeclaredMadeForKids: false })
  expect(sent.paidProductPlacementDetails).toEqual({ hasPaidProductPlacement: false })
  expect(sent.snippet.description).toContain(`/videos/new-${run}?utm_source=youtube&utm_medium=description&utm_campaign=v${N + 1}`)
  expect((await fetch(`http://localhost:3000/videos/new-${run}`)).status).toBe(404) // still hidden from the public

  // schedule, then let YouTube release it
  await page.getByLabel('Date and time (UK)').fill('2027-07-10T09:30')
  await page.getByRole('button', { name: 'Schedule it' }).click()
  await expect(page.getByText('Scheduled.')).toBeVisible()
  g = await googleState()
  expect(g.videos[id].status).toMatchObject({ privacyStatus: 'private', publishAt: '2027-07-10T08:30:00.000Z', containsSyntheticMedia: true })
  await fetch(`${google}/_release`, { method: 'POST' })
  await db.from('videos').update({ publish_at: new Date(Date.now() - 1000).toISOString() }).eq('id', target)
  expect((await cron('tick')).status).toBe(200)
  expect((await cron('tick')).status).toBe(200)
  g = await googleState()
  expect(g.comments).toEqual([{ video: id, text: 'Here is the prompt' }]) // once, not twice
  expect((await fetch(`http://localhost:3000/videos/new-${run}`)).status).toBe(200)

  await page.reload()
  await page.getByRole('button', { name: 'Take it down (make private)' }).click()
  await expect(page.getByText('hidden on this site')).toBeVisible()
  expect((await googleState()).videos[id].status.privacyStatus).toBe('private')
  await page.reload()
  await page.getByRole('button', { name: 'Make it public now' }).click()
  await expect(page.getByText('The video is public, here and on YouTube.')).toBeVisible()

  expect((await cron('daily')).status).toBe(200)
  await page.goto('/studio')
  await expect(page.getByText('Not yet', { exact: true })).toBeVisible() // no revenue is not £0
  await fetch(`${google}/_set`, { method: 'POST', body: JSON.stringify({ monetised: true }) })
  await cron('daily')
  await page.reload()
  await expect(page.getByText('£2.50 of it from adverts')).toBeVisible()
  await fetch(`${google}/_set`, { method: 'POST', body: JSON.stringify({ dead: true }) })
  expect((await cron('daily')).status).toBe(500)
  await page.reload()
  await expect(page.getByText(/Connect the channel again in Settings/)).toBeVisible()
  await fetch(`${google}/_set`, { method: 'POST', body: JSON.stringify({ dead: false }) })
})

test('an email goes once to those who asked, and unsubscribing works', async ({ page }) => {
  await signInAs(page, 'admin@example.com')
  await page.goto('/studio/email')
  const box = page.locator('section', { hasText: 'Write a new one' })
  await box.getByLabel('Subject').fill(`News ${run}`)
  await box.getByLabel('Message').fill('Hello {name}\n\nNew video.')
  await box.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Nothing has been sent')).toBeVisible()
  const draft = page.locator('section.panel').filter({ has: page.getByRole('button', { name: 'Send', exact: true }) }).first()
  await draft.getByRole('checkbox').check()
  await draft.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('cell', { name: `News ${run}` })).toBeVisible()
  await cron('tick'); await cron('tick')
  const found = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`subject:"News ${run}"`)}`)).json()
  expect(found.messages).toHaveLength(1)
  const m = await latestMail(`join-${run}@example.com`)
  expect(m.Text).toContain('Hello Jo')
  await page.goto(m.Text.match(/https?:\S+unsubscribe\S+/)[0])
  await page.getByRole('button', { name: 'Stop sending me emails' }).click()
  await expect(page.getByText("You won't get any more")).toBeVisible()
  expect((await db.from('contacts').select('marketing_consent').eq('email', `join-${run}@example.com`).single()).data!.marketing_consent).toBe(false)
})

test('a member can take their data and leave', async ({ page }) => {
  await signInAs(page, `join-${run}@example.com`)
  const got = await page.request.get('/api/export/me')
  expect((await got.json()).details.email).toBe(`join-${run}@example.com`)
  expect((await page.request.get('/api/export/contacts')).status()).toBe(403)
  await page.goto('/account')
  await page.getByRole('checkbox', { name: /Delete my account/ }).check()
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await page.waitForURL(/goodbye/)
  expect((await db.from('contacts').select('id').eq('email', `join-${run}@example.com`)).data).toHaveLength(0)
})

test('jobs and uploads refuse strangers', async ({ request }) => {
  expect((await request.get('/api/cron/tick')).status()).toBe(401)
  expect((await request.post('/api/youtube/upload', { headers: { origin: 'http://localhost:3000' }, data: {} })).status()).toBe(403)
  expect((await request.post('/api/event', { headers: { origin: 'https://evil.example' }, data: {} })).status()).toBe(403)
})
