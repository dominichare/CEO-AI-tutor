'use client'
export default function Problem({ reset }: { reset: () => void }) {
  return <main className="wrap page narrow"><h1>Something went wrong</h1><p>It&apos;s our end, not yours.</p><button className="button" onClick={reset}>Try again</button></main>
}
