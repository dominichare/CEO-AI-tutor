const NEEDED = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'APP_SECRET']
export function Setup() {
  return (
    <main className="wrap narrow">
      <h1>Almost there</h1>
      <p>The site is running but isn&apos;t connected to its database yet. These settings are still empty:</p>
      <ul>{NEEDED.filter((n) => !process.env[n]).map((n) => <li key={n}><code>{n}</code></li>)}</ul>
      <p>The steps are in <code>docs/SETUP.md</code>.</p>
    </main>
  )
}
