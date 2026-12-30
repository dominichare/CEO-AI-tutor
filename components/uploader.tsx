'use client'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type Reply = { error?: string; job?: string; chunk?: number; done?: boolean; offset?: number }

/** Sends the file in small pieces, so a dropped connection costs seconds rather than the whole upload. */
export function Uploader({ video }: { video: string }) {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [state, setState] = useState<{ sent: number; busy?: boolean; error?: string; done?: boolean }>({ sent: 0 })
  const job = useRef<{ id: string; chunk: number } | null>(null)

  async function send(url: string, init: RequestInit): Promise<Reply> {
    const res = await fetch(url, init)
    const body = (await res.json().catch(() => ({ error: `The server answered ${res.status}.` }))) as Reply
    if (res.ok) return body
    if (res.status === 409 || res.status === 410) job.current = null
    throw Object.assign(new Error(body.error), { retry: res.status >= 500 && res.status !== 500 })
  }

  async function run() {
    if (!file) return
    setState((s) => ({ ...s, busy: true, error: undefined }))
    try {
      let offset = 0
      if (job.current) {
        const at = await send(`/api/youtube/upload?job=${job.current.id}`, { method: 'PUT' })
        if (at.done) return finish()
        offset = at.offset ?? 0
      } else {
        const r = await send('/api/youtube/upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ video, name: file.name, type: file.type, size: file.size }) })
        job.current = { id: r.job!, chunk: r.chunk! }
      }
      let failures = 0
      while (offset < file.size) {
        const { id, chunk } = job.current
        setState((s) => ({ ...s, sent: offset }))
        try {
          const r = await send(`/api/youtube/upload?job=${id}&offset=${offset}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: file.slice(offset, offset + chunk) })
          if (r.done) return finish()
          offset = r.offset ?? 0
          failures = 0
        } catch (e) {
          const network = e instanceof TypeError || (e as { retry?: boolean }).retry
          if (!network || !job.current || ++failures > 4) throw e
          await new Promise((ok) => setTimeout(ok, 1000 * 2 ** failures))
          const at = await send(`/api/youtube/upload?job=${id}`, { method: 'PUT' }).catch(() => null)
          if (at?.done) return finish()
          if (at) offset = at.offset ?? 0
        }
      }
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: e instanceof Error ? e.message : 'The upload stopped.' }))
    }
  }
  function finish() {
    job.current = null
    setState({ sent: file!.size, done: true })
    router.refresh()
  }

  const percent = file ? Math.floor((state.sent / file.size) * 100) : 0
  return (
    <div className="stack">
      <label className="field"><span>Finished video file</span><input type="file" accept="video/*" disabled={state.busy} onChange={(e) => { setFile(e.target.files?.[0] ?? null); job.current = null; setState({ sent: 0 }) }} /></label>
      {(state.busy || state.sent > 0) && <label className="field"><span>{state.done ? 'Uploaded. It is private on YouTube.' : `${percent}% sent. Keep this page open.`}</span><progress max={100} value={percent} /></label>}
      {state.error && <p className="note bad" role="alert">{state.error}</p>}
      {!state.done && <button type="button" className="button" disabled={!file || state.busy} onClick={run}>{state.busy ? 'Uploading…' : state.error && job.current ? 'Carry on uploading' : 'Upload to YouTube as private'}</button>}
    </div>
  )
}

export function ThumbnailPicker({ video }: { video: string }) {
  const [state, setState] = useState<{ ok?: string; error?: string; busy?: boolean }>({})
  return (
    <div className="stack">
      <label className="field"><span>Thumbnail (JPG or PNG, 1280 by 720, under 4 MB)</span>
        <input type="file" accept="image/jpeg,image/png" disabled={state.busy} onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          if (f.size > 4_000_000) return setState({ error: 'The picture must be under 4 MB.' })
          setState({ busy: true })
          const res = await fetch(`/api/youtube/thumbnail?video=${video}`, { method: 'POST', headers: { 'content-type': f.type }, body: f }).catch(() => null)
          const body = await res?.json().catch(() => null)
          setState(res?.ok ? { ok: 'Thumbnail set on YouTube.' } : { error: body?.error ?? 'That didn’t work. Please try again.' })
        }} /></label>
      <p role="status" className={state.error ? 'note bad' : 'note'} hidden={!state.ok && !state.error}>{state.error ?? state.ok}</p>
    </div>
  )
}
