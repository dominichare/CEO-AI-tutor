import 'server-only'

const read = (name: string) => process.env[name]?.trim() || undefined

export const env = {
  siteUrl: (read('SITE_URL') ?? 'http://localhost:3000').replace(/\/+$/, ''),
  supabaseUrl: read('NEXT_PUBLIC_SUPABASE_URL'),
  supabasePublishable: read('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
  supabaseSecret: read('SUPABASE_SECRET_KEY'),
  adminEmails: (read('ADMIN_EMAILS') ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
  appSecret: read('APP_SECRET'),
  cronSecret: read('CRON_SECRET'),
  smtpUrl: read('SMTP_URL'),
  emailFrom: read('EMAIL_FROM'),
  googleId: read('GOOGLE_CLIENT_ID'),
  googleSecret: read('GOOGLE_CLIENT_SECRET'),
}

export const configured = {
  database: Boolean(env.supabaseUrl && env.supabasePublishable && env.supabaseSecret && env.appSecret),
  email: Boolean(env.smtpUrl && env.emailFrom),
  youtube: Boolean(env.googleId && env.googleSecret && env.appSecret),
  jobs: Boolean(env.cronSecret),
}
