import Link from 'next/link'
export default function NotFound() {
  return <main className="wrap page narrow"><h1>That page isn&apos;t here</h1><p>It may have moved, or the video may not be out yet. <Link href="/videos">See the videos</Link>.</p></main>
}
