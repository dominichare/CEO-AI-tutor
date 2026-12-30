// A local stand-in for Google, so publishing can be tested without a channel. It checks what we send as strictly as we know how.
import { createServer } from 'node:http'

let state
const reset = () => (state = { videos: {}, comments: [], uploads: {}, dropNext: 0, monetised: false, revoked: false, dead: false, log: [] })
reset()
const read = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts) }
const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)) }
const refuse = (res, status, reason) => send(res, status, { error: { message: reason, errors: [{ reason }] } })
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:4010'), q = url.searchParams, path = url.pathname, body = await read(req)
  const json = () => JSON.parse(body.toString())
  if (path === '/_state') return send(res, 200, state)
  if (path === '/_reset') { reset(); return send(res, 200, {}) }
  if (path === '/_set') { Object.assign(state, json()); return send(res, 200, {}) }
  if (path === '/_release') { Object.values(state.videos).forEach((v) => { if (v.status.publishAt) v.status = { ...v.status, privacyStatus: 'public' } }); return send(res, 200, {}) }
  if (path === '/consent') { res.writeHead(302, { location: `${q.get('redirect_uri')}?code=good&state=${q.get('state')}` }); return res.end() }
  if (path === '/token') {
    const f = new URLSearchParams(body.toString())
    if (state.dead || (f.get('grant_type') === 'refresh_token' && f.get('refresh_token') !== 'refresh-1')) return send(res, 400, { error: 'invalid_grant' })
    return send(res, 200, { access_token: 'access-1', ...(f.get('code') && { refresh_token: 'refresh-1' }), scope: ['youtube.upload', 'youtube.force-ssl', 'yt-analytics.readonly', 'yt-analytics-monetary.readonly'].map((s) => `https://www.googleapis.com/auth/${s}`).join(' ') })
  }
  if (path === '/revoke') { state.revoked = true; return send(res, 200, {}) }
  if (path === '/session') {
    const up = state.uploads[q.get('id')], range = req.headers['content-range']
    if (!up) return refuse(res, 404, 'notFound')
    const so = () => send(res, 308, undefined, up.got ? { range: `bytes=0-${up.got - 1}` } : {})
    if (range.startsWith('bytes */')) return so()
    const [, a, b, total] = range.match(/bytes (\d+)-(\d+)\/(\d+)/).map(Number)
    if (state.dropNext-- > 0) return refuse(res, 503, 'backendError')
    if (a !== up.got || b - a + 1 !== body.length || total !== up.size) return refuse(res, 400, 'badRange')
    if (b + 1 < total && body.length % 262144) return refuse(res, 400, 'badChunkSize')
    up.got = b + 1
    if (up.got < total) return so()
    const id = `vid${String(Object.keys(state.videos).length + 1).padStart(8, '0')}`
    state.videos[id] = up.meta
    return send(res, 200, { id })
  }
  if (req.headers.authorization !== 'Bearer access-1') return refuse(res, 401, 'authError')
  if (path === '/upload/youtube/v3/videos') {
    const id = Object.keys(state.uploads).length + 1
    state.uploads[id] = { got: 0, size: Number(req.headers['x-upload-content-length']), meta: json() }
    return send(res, 200, undefined, { location: `http://localhost:4010/session?id=${id}` })
  }
  if (path === '/upload/youtube/v3/thumbnails/set') { state.log.push(`thumbnail ${q.get('videoId')} ${body.length}`); return send(res, 200, {}) }
  if (path === '/youtube/v3/channels') return send(res, 200, { items: [{ id: 'UCtest', snippet: { title: 'Test channel', customUrl: '@test' }, statistics: { subscriberCount: '321', viewCount: '9000', videoCount: '3' } }] })
  if (path === '/youtube/v3/videos' && req.method === 'PUT') {
    const v = json()
    if (!state.videos[v.id]) return refuse(res, 404, 'videoNotFound')
    for (const part of q.get('part').split(',')) state.videos[v.id][part] = v[part]
    return send(res, 200, state.videos[v.id])
  }
  if (path === '/youtube/v3/videos') return send(res, 200, { items: q.get('id').split(',').filter((i) => state.videos[i]).map((id) => ({ id, status: state.videos[id].status, statistics: { viewCount: '150', likeCount: '12', commentCount: '3' } })) })
  if (path === '/youtube/v3/commentThreads') {
    const s = json().snippet
    if (state.videos[s.videoId]?.status.privacyStatus !== 'public') return refuse(res, 403, 'forbidden')
    state.comments.push({ video: s.videoId, text: s.topLevelComment.snippet.textOriginal })
    return send(res, 200, { id: 'comment-1' })
  }
  if (path === '/youtube/v3/subscriptions') return send(res, 200, { items: [{ snippet: { publishedAt: '2026-12-01T10:00:00Z' }, subscriberSnippet: { title: 'A public fan', channelId: 'UCfan' } }] })
  if (path === '/v2/reports') {
    const metrics = q.get('metrics').split(',')
    if (metrics.some((m) => /Revenue/.test(m)) && !state.monetised) return refuse(res, 403, 'forbidden')
    const dim = q.get('dimensions'), keys = dim === 'day' ? [day(3), day(2)] : Object.keys(state.videos)
    return send(res, 200, { columnHeaders: [dim, ...metrics].map((name) => ({ name })), rows: keys.map((k) => [k, ...metrics.map((m) => (/Revenue/.test(m) ? 1.25 : m === 'averageViewPercentage' ? 48.5 : 100))]) })
  }
  refuse(res, 404, 'notFound')
}).listen(4010, () => console.log('fake Google on 4010'))
