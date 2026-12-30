import 'server-only'
import { env } from './env'
import { seal, unseal } from './crypto'
import { serverDb } from './supabase'
import { nextOffset } from './youtube-text'

// Tests point this at a local stand-in. Anything that isn't this machine is ignored.
const override = process.env.GOOGLE_API_TEST_ORIGIN
const test = override && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(override) ? override : null
const API = test ?? 'https://www.googleapis.com'
const ANALYTICS = test ?? 'https://youtubeanalytics.googleapis.com'
const TOKEN = test ? `${test}/token` : 'https://oauth2.googleapis.com/token'
const REVOKE = test ? `${test}/revoke` : 'https://oauth2.googleapis.com/revoke'
const CONSENT = test ? `${test}/consent` : 'https://accounts.google.com/o/oauth2/v2/auth'

export const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
]
const redirectUri = () => `${env.siteUrl}/api/youtube/callback`

export class YouTubeError extends Error {
  constructor(message: string, readonly status: number, readonly reason = '') { super(message) }
}

const EXPLAIN: Record<string, string> = {
  quotaExceeded: "YouTube's daily limit for this app is used up. It resets at midnight Pacific time.",
  uploadLimitExceeded: 'This channel has reached the number of uploads YouTube allows for now. Try again tomorrow.',
  youtubeSignupRequired: 'That Google account has no YouTube channel yet. Create the channel first, then connect again.',
  invalid_grant: 'YouTube access has expired or been withdrawn. Connect the channel again in Settings.',
  forbidden: 'YouTube refused this. Check that you connected as the owner of the channel.',
}

async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => null) as { error?: string | { message?: string; errors?: { reason?: string }[] }; error_description?: string } | null
  const err = body?.error
  const reason = typeof err === 'string' ? err : err?.errors?.[0]?.reason ?? ''
  const detail = typeof err === 'object' ? err?.message : body?.error_description
  throw new YouTubeError(EXPLAIN[reason] ?? `YouTube answered: ${detail ?? `error ${res.status}`}`, res.status, reason)
}

export function consentUrl(state: string) {
  const q = new URLSearchParams({
    client_id: env.googleId!, redirect_uri: redirectUri(), response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', state,
  })
  return `${CONSENT}?${q}`
}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: env.googleId!, client_secret: env.googleSecret!, ...params }) })
  if (!res.ok) await fail(res)
  return (await res.json()) as { access_token: string; refresh_token?: string; scope: string }
}

async function call<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers }, cache: 'no-store' })
  if (!res.ok) await fail(res)
  return (await res.json()) as T
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

type Channel = { id: string; snippet: { title: string; customUrl?: string }; statistics: { subscriberCount?: string; hiddenSubscriberCount?: boolean; viewCount: string; videoCount: string } }

export async function connect(code: string) {
  const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() })
  if (!t.refresh_token) throw new YouTubeError('Google did not give lasting access. Try connecting again.', 400)
  const missing = SCOPES.filter((s) => !t.scope.split(' ').includes(s))
  if (missing.length) throw new YouTubeError('Some permissions were left unticked. Connect again and tick every box.', 400)
  const me = await call<{ items?: Channel[] }>(t.access_token, `${API}/youtube/v3/channels?part=snippet,statistics&mine=true`)
  const channel = me.items?.[0]
  if (!channel) throw new YouTubeError(EXPLAIN.youtubeSignupRequired, 400)
  const db = serverDb()
  const { data: before } = await db.from('youtube_connection').select('channel_id').maybeSingle()
  // Figures from two channels must never be mixed.
  if (before && before.channel_id !== channel.id) await forgetYouTubeData()
  const { error } = await db.from('youtube_connection').upsert({
    id: true, channel_id: channel.id, channel_title: channel.snippet.title, channel_handle: channel.snippet.customUrl ?? null,
    refresh_token_enc: seal(t.refresh_token, env.appSecret!), scopes: t.scope, connected_at: new Date().toISOString(), last_sync_error: null,
  })
  if (error) throw new Error(error.message)
}

async function forgetYouTubeData() {
  const db = serverDb()
  for (const [table, col] of [['youtube_channel_daily', 'day'], ['youtube_channel_totals', 'day'], ['youtube_video_stats', 'video_id'], ['youtube_public_subscribers', 'channel_id']] as const) {
    const { error } = await db.from(table).delete().not(col, 'is', null)
    if (error) throw new Error(error.message)
  }
}

/** Withdraws access at Google and deletes what came from YouTube, as its policies require. */
export async function disconnect() {
  const db = serverDb()
  const { data } = await db.from('youtube_connection').select('refresh_token_enc').maybeSingle()
  if (data) await fetch(REVOKE, { method: 'POST', body: new URLSearchParams({ token: unseal(data.refresh_token_enc, env.appSecret!) }) }).catch(() => {})
  await forgetYouTubeData()
  await db.from('youtube_connection').delete().eq('id', true)
}

export async function accessToken() {
  const { data, error } = await serverDb().from('youtube_connection').select('refresh_token_enc').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new YouTubeError('No YouTube channel is connected yet. Connect one in Settings.', 400)
  return (await tokenRequest({ grant_type: 'refresh_token', refresh_token: unseal(data.refresh_token_enc, env.appSecret!) })).access_token
}

export type Details = { title: string; description: string; tags: string[]; synthetic: boolean; paid: boolean }
const snippet = (d: Details) => ({ title: d.title.replace(/[<>]/g, ''), description: d.description, tags: d.tags, categoryId: '27', defaultLanguage: 'en-GB', defaultAudioLanguage: 'en-GB' })
type Status = { privacyStatus: 'private' | 'unlisted' | 'public'; publishAt?: string }
const status = (s: Status, synthetic: boolean) => ({ ...s, selfDeclaredMadeForKids: false, containsSyntheticMedia: synthetic, embeddable: true, license: 'youtube' })

/** Opens an upload. It always arrives private: going public is a separate, deliberate step. */
export async function startUpload(d: Details, size: number, type: string) {
  const token = await accessToken()
  const res = await fetch(`${API}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails&notifySubscribers=true`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(size), 'x-upload-content-type': type },
    body: JSON.stringify({ snippet: snippet(d), status: status({ privacyStatus: 'private' }, d.synthetic), paidProductPlacementDetails: { hasPaidProductPlacement: d.paid } }),
  })
  if (!res.ok) await fail(res)
  const location = res.headers.get('location')
  if (!location || new URL(location).origin !== new URL(API).origin) throw new YouTubeError('YouTube did not open an upload. Try again.', 502)
  return location
}

export type ChunkResult = { done: true; youtubeId: string } | { done: false; offset: number }

async function readChunk(res: Response): Promise<ChunkResult> {
  if (res.status === 308) return { done: false, offset: nextOffset(res.headers.get('range')) }
  if (res.ok) return { done: true, youtubeId: ((await res.json()) as { id: string }).id }
  return fail(res)
}
export const sendChunk = async (url: string, part: ArrayBuffer, offset: number, total: number) =>
  readChunk(await fetch(url, { method: 'PUT', body: part, headers: { 'content-range': `bytes ${offset}-${offset + part.byteLength - 1}/${total}` } }))
export const uploadProgress = async (url: string, total: number) =>
  readChunk(await fetch(url, { method: 'PUT', headers: { 'content-range': `bytes */${total}`, 'content-length': '0' } }))

export async function setThumbnail(youtubeId: string, image: ArrayBuffer, type: string) {
  await call(await accessToken(), `${API}/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(youtubeId)}&uploadType=media`, { method: 'POST', headers: { 'content-type': type }, body: image })
}

export async function updateDetails(youtubeId: string, d: Details) {
  await call(await accessToken(), `${API}/youtube/v3/videos?part=snippet,paidProductPlacementDetails`, json('PUT', { id: youtubeId, snippet: snippet(d), paidProductPlacementDetails: { hasPaidProductPlacement: d.paid } }))
}

/** Changes who can see a video and returns what YouTube says it did, which can differ from what we asked. */
export async function setVisibility(youtubeId: string, s: Status, synthetic: boolean) {
  const r = await call<{ status: Status }>(await accessToken(), `${API}/youtube/v3/videos?part=status`, json('PUT', { id: youtubeId, status: status(s, synthetic) }))
  return r.status
}

export async function readVideo(youtubeId: string) {
  const r = await call<{ items?: { status: Status & { uploadStatus: string } }[] }>(await accessToken(), `${API}/youtube/v3/videos?part=status&id=${encodeURIComponent(youtubeId)}`)
  return r.items?.[0]?.status ?? null
}

export async function postComment(youtubeId: string, text: string) {
  const r = await call<{ id: string }>(await accessToken(), `${API}/youtube/v3/commentThreads?part=snippet`, json('POST', { snippet: { videoId: youtubeId, topLevelComment: { snippet: { textOriginal: text } } } }))
  return r.id
}

type Report = { columnHeaders: { name: string }[]; rows?: (string | number)[][] }
async function report(token: string, params: Record<string, string>) {
  const r = await call<Report>(token, `${ANALYTICS}/v2/reports?${new URLSearchParams({ ids: 'channel==MINE', ...params })}`)
  return (r.rows ?? []).map((row) => Object.fromEntries(r.columnHeaders.map((h, i) => [h.name, row[i]])) as Record<string, string | number>)
}

/** Money is only reported to channels in YouTube's Partner Programme; others get a 401 or 403. */
async function revenueReport(token: string, params: Record<string, string>) {
  try {
    return await report(token, params)
  } catch (e) {
    if (e instanceof YouTubeError && (e.status === 401 || e.status === 403) && e.reason !== 'quotaExceeded') return null
    throw e
  }
}

const day = (d: Date) => d.toISOString().slice(0, 10)

/** Brings views, subscribers and revenue up to date. Recent days are re-read because YouTube revises them. */
export async function syncYouTube() {
  const db = serverDb()
  const check = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message) }
  const { data: connection } = await db.from('youtube_connection').select('channel_id').maybeSingle()
  if (!connection) return { connected: false as const }
  try {
    const token = await accessToken()
    const { data: settings } = await db.from('site_settings').select('currency').single()
    const currency = settings?.currency ?? 'GBP'
    const { count } = await db.from('youtube_channel_daily').select('day', { count: 'exact', head: true })
    const range = { startDate: day(new Date(Date.now() - (count ? 45 : 400) * 86_400_000)), endDate: day(new Date()) }

    const me = await call<{ items?: Channel[] }>(token, `${API}/youtube/v3/channels?part=snippet,statistics&mine=true`)
    const channel = me.items?.[0]
    if (!channel) throw new YouTubeError(EXPLAIN.youtubeSignupRequired, 400)
    const s = channel.statistics
    check(await db.from('youtube_channel_totals').upsert({ day: day(new Date()), subscribers: s.hiddenSubscriberCount ? null : Number(s.subscriberCount ?? 0), views: Number(s.viewCount), videos: Number(s.videoCount) }))

    const base = 'views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes,comments,shares'
    const [daily, money] = await Promise.all([
      report(token, { ...range, dimensions: 'day', metrics: `${base},engagedViews`, sort: 'day' }),
      revenueReport(token, { ...range, dimensions: 'day', metrics: 'estimatedRevenue,estimatedAdRevenue', sort: 'day', currency }),
    ])
    const moneyByDay = new Map((money ?? []).map((m) => [m.day, m]))
    const now = new Date().toISOString()
    if (daily.length) check(await db.from('youtube_channel_daily').upsert(daily.map((r) => ({
      day: r.day, views: r.views, engaged_views: r.engagedViews ?? null, minutes_watched: r.estimatedMinutesWatched, subscribers_gained: r.subscribersGained,
      subscribers_lost: r.subscribersLost, likes: r.likes, comments: r.comments, shares: r.shares,
      revenue: moneyByDay.get(r.day)?.estimatedRevenue ?? null, ad_revenue: moneyByDay.get(r.day)?.estimatedAdRevenue ?? null, synced_at: now,
    }))))

    const { data: videos } = await db.from('videos').select('id, youtube_id').not('youtube_id', 'is', null)
    if (videos?.length) {
      const ids = videos.map((v) => v.youtube_id as string)
      const all = { startDate: '2026-01-01', endDate: range.endDate, dimensions: 'video', maxResults: '200' }
      const [perVideo, perVideoMoney] = await Promise.all([
        report(token, { ...all, metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained', sort: '-views' }),
        revenueReport(token, { ...all, metrics: 'estimatedRevenue', sort: '-estimatedRevenue', currency }),
      ])
      const stats = new Map<string, { viewCount?: string; likeCount?: string; commentCount?: string }>()
      for (let i = 0; i < ids.length; i += 50) {
        const r = await call<{ items: { id: string; statistics: { viewCount?: string; likeCount?: string; commentCount?: string } }[] }>(token, `${API}/youtube/v3/videos?part=statistics&id=${ids.slice(i, i + 50).join(',')}`)
        r.items.forEach((v) => stats.set(v.id, v.statistics))
      }
      const a = new Map(perVideo.map((r) => [r.video, r])), m = new Map((perVideoMoney ?? []).map((r) => [r.video, r]))
      check(await db.from('youtube_video_stats').upsert(videos.filter((v) => stats.has(v.youtube_id)).map((v) => {
        const st = stats.get(v.youtube_id)!, an = a.get(v.youtube_id)
        return { video_id: v.id, views: Number(st.viewCount ?? 0), likes: Number(st.likeCount ?? 0), comments: Number(st.commentCount ?? 0), minutes_watched: an?.estimatedMinutesWatched ?? null,
          avg_view_percent: an?.averageViewPercentage ?? null, subscribers_gained: an?.subscribersGained ?? null, revenue: m.get(v.youtube_id)?.estimatedRevenue ?? null, synced_at: now }
      })))
    }

    let page = ''
    for (let i = 0; i < 20; i++) {
      const r = await call<{ items: { snippet: { publishedAt?: string }; subscriberSnippet: { title: string; channelId: string } }[]; nextPageToken?: string }>(
        token, `${API}/youtube/v3/subscriptions?part=snippet,subscriberSnippet&myRecentSubscribers=true&maxResults=50${page && `&pageToken=${page}`}`)
      if (r.items.length) check(await db.from('youtube_public_subscribers').upsert(r.items.map((x) => ({ channel_id: x.subscriberSnippet.channelId, title: x.subscriberSnippet.title, subscribed_at: x.snippet.publishedAt ?? null, fetched_at: now }))))
      if (!r.nextPageToken) break
      page = r.nextPageToken
    }
    check(await db.from('youtube_connection').update({ last_sync_at: now, last_sync_error: null, revenue_available: money !== null }).eq('id', true))
    return { connected: true as const, days: daily.length }
  } catch (e) {
    await db.from('youtube_connection').update({ last_sync_error: e instanceof Error ? e.message : 'Unknown problem' }).eq('id', true)
    throw e
  }
}
