import { z } from 'zod'

const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
const font = z.object({ family: z.string().regex(/^[A-Za-z0-9 ]+$/), weights: z.array(z.number()).min(1), axes: z.string().optional() })

/** Everything a look can change. docs/LOOKS.md explains each part. */
export const lookSchema = z.object({
  name: z.string().min(1),
  tagline: z.string(),
  subtitle: z.string().max(70).optional(),
  /** May carry a name in front, as in "Name: AI for everyone". Only the part after it is kept, so the name stays in one place. */
  pageTitle: z.string().optional().transform((t) => t?.replace(/^[^:]*:\s*/, '')),
  description: z.string().max(200).optional(),
  headline: z.string().optional(),
  intro: z.string().optional(),
  wordmark: z.string().default(''),
  wordmarkReversed: z.string().default(''),
  avatar: z.string().default(''),
  findings: z.tuple([z.string(), z.string(), z.string()]).default(['What worked', "What didn't", 'The tension']),
  fonts: z.object({ display: font, body: font, mono: font }),
  colours: z.object({ bg: hex, surface: hex, ink: hex, muted: hex, line: hex, accent: hex, accentInk: hex, accent2: hex, good: hex, warn: hex }),
  radius: z.object({ card: z.number(), button: z.number() }),
  headingWeight: z.number(),
  headingTracking: z.string().regex(/^-?[\d.]+(em)?$/),
  headingCase: z.enum(['none', 'uppercase']),
  hero: z.enum(['split', 'statement', 'index']),
  videoList: z.enum(['grid', 'rows', 'numbered']),
  header: z.enum(['bar', 'centred', 'masthead']),
})
export type LookData = z.infer<typeof lookSchema>
export type Look = LookData & { slug: string; css: string; art: string }

export function lookCss(look: Look) {
  const serif = /serif/i, vars = Object.entries(look.colours).map(([k, v]) => `--${k}:${v}`)
  for (const [k, f] of Object.entries(look.fonts)) vars.push(`--font-${k}:"${f.family}",${serif.test(f.family) ? 'Georgia,serif' : 'Arial,sans-serif'}`)
  vars.push(`--r-card:${look.radius.card}px`, `--r-button:${look.radius.button}px`, `--h-weight:${look.headingWeight}`, `--h-track:${look.headingTracking}`, `--h-case:${look.headingCase}`)
  // A stylesheet can't be allowed to close its own tag.
  return `:root{${vars.join(';')}}\n${look.css}`.replace(/<\//g, '<\\/')
}
