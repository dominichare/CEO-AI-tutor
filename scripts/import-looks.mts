// Loads brand looks into the database and downloads their fonts, so visitors' browsers never call Google.
//   npm run looks -- <folder>     where <folder>/<slug>/look.json exists, with optional site.css and art.svg
// Commit public/fonts afterwards: the fonts are served by the site itself.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { lookSchema, type LookData } from '../lib/look-schema'

const root = join(import.meta.dirname, '..'), out = join(root, 'public', 'fonts'), folder = process.argv[2]
const looks: LookData[] = [lookSchema.parse(JSON.parse(readFileSync(join(root, 'looks/plain.json'), 'utf8')))]

if (folder) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } })
  for (const slug of readdirSync(folder).filter((d) => existsSync(join(folder, d, 'look.json')))) {
    const text = (name: string) => { const p = join(folder, slug, name); return existsSync(p) ? readFileSync(p, 'utf8') : '' }
    const extra = text('site.json')
    const data = lookSchema.parse({ ...JSON.parse(text('look.json')), ...(extra ? JSON.parse(extra) : {}) })
    const { error } = await db.from('looks').upsert({ slug, data, css: text('site.css'), art: text('art.svg') })
    if (error) throw new Error(`${slug}: ${error.message}`)
    looks.push(data)
    console.log(`Look loaded: ${data.name}`)
  }
}

mkdirSync(out, { recursive: true })
type Want = { weights: Set<number>; axes?: string }
const wanted = new Map<string, Want>()
for (const f of looks.flatMap((l) => Object.values(l.fonts))) {
  const w = wanted.get(f.family) ?? { weights: new Set<number>() }
  f.weights.forEach((n) => w.weights.add(n))
  w.axes ??= f.axes?.match(/^wdth (\d+\.\.\d+)/)?.[1]
  wanted.set(f.family, w)
}
const sheet = join(out, 'fonts.css')
const rules = new Map<string, string>()
if (existsSync(sheet)) for (const line of readFileSync(sheet, 'utf8').split('\n')) if (line.startsWith('@font-face')) rules.set(line.match(/url\("([^"]+)"/)![1], line)

for (const [family, w] of wanted) {
  const weights = [...w.weights].sort((a, b) => a - b), name = family.replace(/ /g, '+')
  const spec = w.axes ? `wdth,wght@${w.axes},${weights[0]}..${weights.at(-1)}` : `wght@${weights.join(';')}`
  const res = await fetch(`https://fonts.googleapis.com/css2?family=${name}:${spec}&display=swap`, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' } })
  if (!res.ok) throw new Error(`${family}: Google Fonts answered ${res.status}`)
  // Latin only: it holds every character the site uses.
  for (const [, block] of (await res.text()).matchAll(/\/\* latin \*\/\s*@font-face \{([^}]+)\}/g)) {
    const src = block.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/)![1]
    const weight = block.match(/font-weight:\s*([\d ]+)/)![1].trim(), stretch = w.axes && block.match(/font-stretch:\s*([\d.% ]+)/)?.[1]
    const file = `${family.toLowerCase().replace(/ /g, '-')}-${weight.replace(' ', '-')}.woff2`
    if (!existsSync(join(out, file))) writeFileSync(join(out, file), Buffer.from(await (await fetch(src)).arrayBuffer()))
    rules.set(`/fonts/${file}`, `@font-face{font-family:"${family}";font-weight:${weight};${stretch ? `font-stretch:${stretch};` : ''}font-display:swap;src:url("/fonts/${file}") format("woff2")}`)
  }
}
writeFileSync(sheet, ['/* Written by scripts/import-looks.mts */', ...[...rules.values()].sort()].join('\n') + '\n')
console.log(`Fonts ready: ${[...wanted.keys()].join(', ')}`)
