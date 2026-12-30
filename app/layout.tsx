import type { Metadata } from 'next'
import './globals.css'
import { configured, env } from '@/lib/env'
import { lookCss } from '@/lib/look-schema'
import { PLAIN } from '@/lib/looks'
import { getLook, getSettings } from '@/lib/site'
import { Setup } from '@/components/setup'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  if (!configured.database) return { title: 'Set-up' }
  const s = await getSettings()
  // The subtitle says what this is and who it is for, which a name alone rarely does in search results.
  const about = s.search_title || s.subtitle, full = about ? `${s.brand_name}: ${about}` : s.brand_name
  return { metadataBase: new URL(env.siteUrl), title: { default: full, template: `%s | ${s.brand_name}` }, description: s.search_description || s.tagline, icons: '/api/icon', openGraph: { siteName: full, type: 'website' } }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const look = configured.database ? await getLook() : PLAIN
  return (
    <html lang="en-GB" data-hero={look.hero} data-list={look.videoList} data-header={look.header} data-look={look.slug}>
      <head>
        <link rel="stylesheet" href="/fonts/fonts.css" precedence="default" />
        <style dangerouslySetInnerHTML={{ __html: lookCss(look) }} />
      </head>
      <body>{configured.database ? children : <Setup />}</body>
    </html>
  )
}
