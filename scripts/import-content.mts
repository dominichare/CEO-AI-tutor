// Loads the video plan into the database:  npm run content -- <folder with catalogue.json and NN.md scripts>
// Videos already in the database are left alone, so edits made in the studio are never overwritten.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'

const folder = process.argv[2]
if (!folder) throw new Error('Say which folder holds catalogue.json')
const plan = z.array(z.object({
  number: z.number().int(), title: z.string().max(100), level_name: z.string(), length: z.string(), message: z.string(),
  prompts: z.array(z.object({ title: z.string(), text: z.string() })), download_name: z.string().optional(), download: z.string().optional(),
})).parse(JSON.parse(readFileSync(join(folder, 'catalogue.json'), 'utf8')))
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } })
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data }

const minutes = (s: string) => Number(s.match(/(\d+) minute/)?.[1] ?? 0) + Number(s.match(/(\d+) second/)?.[1] ?? 0) / 60
const slug = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const have = new Set((ok(await db.from('videos').select('number')) ?? []).map((v) => v.number))
let added = 0
for (const v of plan.filter((p) => !have.has(p.number))) {
  const summary = v.message[0].toUpperCase() + v.message.slice(1)
  const row = ok(await db.from('videos').insert({ number: v.number, slug: slug(v.title), title: v.title, summary, level: v.level_name, minutes: Math.round(minutes(v.length) * 10) / 10 || null, status: 'scripted' }).select('id').single())!
  const file = join(folder, `${String(v.number).padStart(2, '0')}.md`)
  const first = v.prompts[0]
  ok(await db.from('video_production').update({ script: existsSync(file) ? readFileSync(file, 'utf8') : '', first_comment: first ? `The prompt from this video:\n\n${first.text}` : '' }).eq('video_id', row.id))
  // The first prompt is open to everyone, as it is on YouTube. The rest come with free membership.
  const resources = v.prompts.map((p, i) => ({ video_id: row.id, kind: 'prompt', title: p.title, description: '', body: p.text as string | null, access: i === 0 ? 'public' : 'member', position: i }))
  if (v.download_name) resources.push({ video_id: row.id, kind: 'template', title: v.download_name, description: (v.download ?? '').replace(`"${v.download_name}", `, '').replace(/^./, (c) => c.toUpperCase()), body: null, access: 'member', position: 90 })
  ok(await db.from('resources').insert(resources))
  added++
}
console.log(`${added} videos added, ${plan.length - added} already there and left alone.`)
