import Link from 'next/link'
import { getLook, getSettings } from '@/lib/site'
import { getViewer } from '@/lib/supabase'
import { CountVisit } from '@/components/visit'

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, viewer, look] = await Promise.all([getSettings(), getViewer(), getLook()])
  // A drawn wordmark only fits its own name; any other name is set in the look's heading font.
  const drawn = (svg: string) => !!svg && look.name === s.brand_name, subtitle = !drawn(look.wordmark) && s.subtitle
  const mark = (svg: string) => (drawn(svg) ? <span role="img" aria-label={[s.brand_name, s.subtitle].filter(Boolean).join(', ')} dangerouslySetInnerHTML={{ __html: svg }} /> : s.brand_name)
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <Link href="/" className="wordmark">{mark(look.wordmark)}{subtitle && <small className="subtitle">{subtitle}</small>}</Link>
          <nav aria-label="Main">
            <Link href="/videos">Videos</Link>
            <Link href="/members">Prompts and documents</Link>
            <Link href="/work-with-us">Workshops</Link>
            {viewer?.staff && <Link href="/studio">Studio</Link>}
            {viewer ? <Link href="/account">Account</Link> : <><Link href="/sign-in">Sign in</Link><Link href="/join" className="button">Join free</Link></>}
          </nav>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <div className="wrap">
          <p><strong className="wordmark">{mark(look.wordmarkReversed || look.wordmark)}</strong><br />{subtitle && <>{subtitle}<br /></>}{s.tagline}</p>
          <p><a href="/go/youtube?from=footer">Subscribe on YouTube</a><br /><Link href="/join">Join free</Link><br /><Link href="/privacy">Privacy</Link></p>
        </div>
      </footer>
      <CountVisit />
    </>
  )
}
