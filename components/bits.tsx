'use client'
import { useState } from 'react'
import { promptCopied } from '@/app/(site)/actions'

export function CopyPrompt({ id, text }: { id: string; text: string }) {
  const [done, setDone] = useState(false)
  return <button type="button" className="button small" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); void promptCopied(id).catch(() => {}); setTimeout(() => setDone(false), 2000) }}>{done ? 'Copied' : 'Copy prompt'}</button>
}

/** Nothing loads from YouTube until someone presses play. */
export function Player({ id, title, poster }: { id: string; title: string; poster: React.ReactNode }) {
  const [on, setOn] = useState(false)
  if (on) return <div className="player"><iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>
  return (
    <button type="button" className="player" onClick={() => { setOn(true); void fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'watch_click', path: location.pathname }) }).catch(() => {}) }}>
      {poster}<span className="play">Play video</span>
    </button>
  )
}
