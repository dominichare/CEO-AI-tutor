/** Pure helpers for what we send to YouTube. YouTube rejects < and > and limits lengths. */
const clean = (s: string) => s.replace(/</g, '‹').replace(/>/g, '›').trim()
const bytes = (s: string) => new TextEncoder().encode(s).length

export function videoLink(siteUrl: string, v: { slug: string; number: number }, medium = 'description') {
  return `${siteUrl}/videos/${v.slug}?utm_source=youtube&utm_medium=${medium}&utm_campaign=v${String(v.number).padStart(2, '0')}`
}

export function buildDescription(v: { slug: string; number: number; summary: string; description: string; chapters: string; synthetic: boolean; paid: boolean }, siteUrl: string) {
  const link = videoLink(siteUrl, v)
  const head = [clean(v.summary), `Prompts, documents and templates for this video: ${link}`].filter(Boolean).join('\n\n')
  const tail = [
    v.chapters.trim() && `Chapters\n${clean(v.chapters)}`,
    v.synthetic && 'Parts of this video use an AI version of the presenter. The words are approved by the real one.',
    v.paid && 'This video includes a paid promotion.',
  ].filter(Boolean).join('\n\n')
  // The link and the disclosures always survive; the long middle gives way.
  let middle = clean(v.description)
  const join = () => [head, middle, tail].filter(Boolean).join('\n\n')
  while (bytes(join()) > 5000 && middle) middle = middle.slice(0, Math.max(0, middle.length - Math.max(50, bytes(join()) - 5000))).trimEnd()
  return join()
}

export function trimTags(tags: string[]) {
  const out: string[] = []
  let used = 0
  for (const raw of tags) {
    const tag = clean(raw).replace(/,/g, '')
    if (!tag || out.includes(tag)) continue
    const cost = tag.length + (tag.includes(' ') ? 2 : 0) + (out.length ? 1 : 0)
    if (used + cost > 500) break
    out.push(tag)
    used += cost
  }
  return out
}

/** YouTube accepts parts in multiples of 256 KB; hosts such as Vercel cap a request at 4.5 MB. */
export const CHUNK = 4 * 1024 * 1024

export function nextOffset(rangeHeader: string | null) {
  const m = rangeHeader?.match(/bytes=0-(\d+)/)
  return m ? Number(m[1]) + 1 : 0
}
