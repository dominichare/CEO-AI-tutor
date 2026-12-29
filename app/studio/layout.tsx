import type { Metadata } from 'next'
import Link from 'next/link'
import './studio.css'
import { requireStaff } from '@/lib/guard'
import { getSettings } from '@/lib/site'

export const metadata: Metadata = { title: 'Studio', robots: { index: false } }

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const { viewer } = await requireStaff()
  const s = await getSettings()
  return (
    <div className="studio">
      <a className="skip" href="#main">Skip to content</a>
      <header className="studio-top">
        <strong>{s.brand_name} studio</strong>
        <nav aria-label="Studio">
          <Link href="/studio">Dashboard</Link><Link href="/studio/videos">Videos</Link><Link href="/studio/people">People</Link>
          <Link href="/studio/deals">Money</Link><Link href="/studio/email">Email</Link>{viewer.role === 'admin' && <Link href="/studio/settings">Settings</Link>}
          <Link href="/">View site</Link>
        </nav>
      </header>
      <main id="main" className="studio-main">{children}</main>
    </div>
  )
}
