/** Only ever redirect within this site. */
export function safeNext(value: string | null | undefined, fallback = '/members') {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x1f]/.test(value)) return fallback
  return value
}

const label = (v: unknown, max: number) => {
  const s = typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9._ -]/g, '').slice(0, max) : ''
  return s || null
}

/** Turns link tags and the referring site into one tidy source name. */
export function readSource(input: { utm_source?: unknown; utm_medium?: unknown; utm_campaign?: unknown; referrer?: unknown }, ownHost: string) {
  let source = label(input.utm_source, 80)
  if (!source && typeof input.referrer === 'string' && input.referrer) {
    try {
      const host = new URL(input.referrer).hostname.replace(/^(www|m|l|lm)\./, '')
      if (host && host !== ownHost.replace(/^www\./, '')) {
        source =
          host === 'youtube.com' || host === 'youtu.be' ? 'youtube'
          : /(^|\.)google\./.test(host) ? 'google'
          : host === 'linkedin.com' || host === 'lnkd.in' ? 'linkedin'
          : label(host, 80)
      }
    } catch {}
  }
  return { source: source ?? 'direct', utm_medium: label(input.utm_medium, 80), utm_campaign: label(input.utm_campaign, 120) }
}

/** CSV that a spreadsheet can't mistake for a formula. */
export function toCsv(rows: Record<string, unknown>[], columns: string[]) {
  const cell = (v: unknown) => {
    let s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n'
}

export const CONSENT_WORDING = 'Email me when there is a new video, and occasionally about related events or offers. I can stop at any time.'
