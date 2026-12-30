import 'server-only'
import { cache } from 'react'
import { must } from './result'
import { userDb } from './supabase'
import { cookies } from 'next/headers'
import { findLook } from './looks'

export type Settings = { brand_name: string; tagline: string; subtitle: string; search_title: string; search_description: string; headline: string; intro: string; about: string; look: string; presenter: string; contact_email: string; legal_name: string; legal_address: string; currency: string }
export const getSettings = cache(async () => must(await (await userDb()).from('site_settings').select('*').single()) as Settings)

/** Staff can preview a look for themselves before switching the site to it. */
export const getLook = cache(async () => findLook((await cookies()).get('look-preview')?.value ?? (await getSettings()).look))

export type Video = { id: string; number: number; slug: string; title: string; summary: string; level: string; minutes: number | null; what_worked: string; what_didnt: string; the_tension: string; status: string; youtube_id: string | null; publish_at: string | null; published_at: string | null }
export type CatalogueItem = { id: string; video_id: string | null; kind: 'prompt' | 'document' | 'template' | 'link'; title: string; description: string; access: 'public' | 'member' | 'paid'; position: number; ready: boolean }

// Staff can read unpublished videos, so public pages must ask for live ones explicitly.
export const liveVideos = cache(async () => must(await (await userDb()).from('videos').select('*')
  .or(`status.eq.published,and(status.eq.scheduled,publish_at.lte.${new Date().toISOString()})`).order('number')) as Video[])
export const catalogue = cache(async () => must(await (await userDb()).from('resource_catalogue').select('*').order('position')) as CatalogueItem[])

export const KIND = { prompt: 'Prompt', document: 'Document', template: 'Template', link: 'Link' } as const
export const date = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }) : '')
export const dateTime = (v: string | null) => (v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : '')
