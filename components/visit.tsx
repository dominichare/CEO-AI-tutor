'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

type Arrival = { utm_source?: string; utm_medium?: string; utm_campaign?: string; referrer?: string; landing_path?: string }
// Held in memory only for as long as the page is open: nothing is stored on the visitor's device.
let arrival: Arrival | null = null
function readArrival() {
  if (!arrival) {
    const q = new URLSearchParams(location.search)
    arrival = { utm_source: q.get('utm_source') ?? undefined, utm_medium: q.get('utm_medium') ?? undefined, utm_campaign: q.get('utm_campaign') ?? undefined, referrer: document.referrer || undefined, landing_path: location.pathname }
  }
  return arrival
}

export function CountVisit() {
  const path = usePathname()
  useEffect(() => {
    void fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'page_view', path, ...readArrival() }), keepalive: true }).catch(() => {})
  }, [path])
  return null
}

/** Carries how someone found the site into the sign-up form. */
export function ArrivalFields() {
  const [a, set] = useState<Arrival>({})
  useEffect(() => set(readArrival()), [])
  return <>{(['utm_source', 'utm_medium', 'utm_campaign', 'referrer', 'landing_path'] as const).map((k) => <input key={k} type="hidden" name={k} value={a[k] ?? ''} readOnly />)}</>
}
