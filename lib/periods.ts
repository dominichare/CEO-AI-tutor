const DAY = 86_400_000
const label = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Days for short periods, whole weeks for long ones, with quiet days shown as zero. The still-filling current week is kept. */
export function bucketDays(rows: { day: string; value: number }[], days: number) {
  if (!rows.length) return []
  const values = new Map(rows.map((r) => [r.day, r.value]))
  const first = Date.parse(rows[0].day), last = Date.parse(rows[rows.length - 1].day), size = days > 90 ? 7 : 1
  const out: { label: string; value: number }[] = []
  // Weeks are counted back from the latest day, so the last bar is always a full week.
  for (let end = last; end >= first; end -= size * DAY) {
    let value = 0
    for (let i = 0; i < size; i++) value += values.get(new Date(end - i * DAY).toISOString().slice(0, 10)) ?? 0
    const start = new Date(end - (size - 1) * DAY)
    out.unshift({ label: size === 1 ? label(start) : `${label(start)}, week`, value })
  }
  return out
}
