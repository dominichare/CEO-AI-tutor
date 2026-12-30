import 'server-only'
import { cache } from 'react'
import plain from '@/looks/plain.json'
import { lookSchema, type Look } from './look-schema'
import { userDb } from './supabase'

export const PLAIN: Look = { ...lookSchema.parse(plain), slug: 'plain', css: '', art: '' }

/** Visitors can read only the look in use; staff can read them all. */
export const allLooks = cache(async (): Promise<Look[]> => {
  const { data, error } = await (await userDb()).from('looks').select('*').order('slug')
  if (error) throw new Error(error.message)
  const good = data.flatMap((row) => { const p = lookSchema.safeParse(row.data); return p.success ? [{ ...p.data, slug: row.slug, css: row.css, art: row.art }] : [] })
  return [PLAIN, ...good]
})
export const findLook = async (slug: string) => (await allLooks()).find((l) => l.slug === slug) ?? PLAIN
