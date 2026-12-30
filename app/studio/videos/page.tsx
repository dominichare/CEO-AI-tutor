import Link from 'next/link'
import { ActionForm, Field, Submit } from '@/components/form'
import { requireStaff } from '@/lib/guard'
import { must } from '@/lib/result'
import { dateTime } from '@/lib/site'
import { addVideo } from '../actions'

const NEXT: Record<string, string> = { idea: 'Write the script', scripted: 'Make the video', production: 'Upload it', ready: 'Publish or schedule', scheduled: 'Waiting', published: '', archived: '' }

export default async function Videos() {
  const { db } = await requireStaff()
  const videos = must(await db.from('videos').select('id, number, title, level, status, youtube_id, publish_at, published_at, resources(id)').order('number'))
  return (
    <>
      <h1>Videos</h1>
      <div className="scroll"><table>
        <thead><tr><th>No.</th><th>Title</th><th>Level</th><th>Status</th><th>Next</th><th>On YouTube</th><th className="num">To take away</th></tr></thead>
        <tbody>{videos.map((v) => <tr key={v.id}><td>{v.number}</td><td><Link href={`/studio/videos/${v.id}`}>{v.title}</Link></td><td>{v.level}</td><td><span className="tag">{v.status}</span></td><td>{v.status === 'ready' && !v.youtube_id ? 'Upload it' : v.status === 'scheduled' ? dateTime(v.publish_at) : NEXT[v.status]}</td><td>{v.youtube_id ? 'Yes' : 'No'}</td><td className="num">{v.resources.length}</td></tr>)}</tbody>
      </table></div>
      {!videos.length && <p>No videos yet. Add the first one here, or load the whole plan with <code>npm run content</code>.</p>}
      <div className="panel" style={{ marginTop: '2rem' }}><h2>Add a video</h2><ActionForm action={addVideo}><Field label="Title" name="title" required maxLength={100} /><Submit>Add</Submit></ActionForm></div>
    </>
  )
}
