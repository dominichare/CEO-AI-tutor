import { toCsv } from '@/lib/safe'
import { must } from '@/lib/result'
import { getViewer, userDb } from '@/lib/supabase'

const COLUMNS = ['email', 'full_name', 'organisation', 'job_title', 'stage', 'tags', 'source', 'utm_campaign', 'marketing_consent', 'consent_at', 'confirmed_at', 'last_seen_at', 'created_at']

export async function GET() {
  const viewer = await getViewer()
  if (viewer?.role !== 'admin') return new Response('Admins only', { status: 403 })
  const db = await userDb(), rows: Record<string, unknown>[] = []
  for (let from = 0; ; from += 1000) {
    const page = must(await db.from('contacts').select(COLUMNS.join(',')).order('created_at').order('id').range(from, from + 999)) as unknown as Record<string, unknown>[]
    rows.push(...page)
    if (page.length < 1000) break
  }
  return new Response('\ufeff' + toCsv(rows, COLUMNS), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="people-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } })
}
