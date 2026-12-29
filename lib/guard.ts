import 'server-only'
import { redirect } from 'next/navigation'
import { getViewer, userDb } from './supabase'

export async function requireMember(next = '/members') {
  const viewer = await getViewer()
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(next)}`)
  return viewer
}

/** Every studio page and action calls this itself; the layout alone is not a safeguard. */
export async function requireStaff() {
  const viewer = await requireMember('/studio')
  if (!viewer.staff) redirect('/members')
  return { viewer, db: await userDb() }
}

export async function requireAdmin() {
  const staff = await requireStaff()
  if (staff.viewer.role !== 'admin') redirect('/studio')
  return staff
}
