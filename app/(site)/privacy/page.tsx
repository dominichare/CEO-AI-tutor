import type { Metadata } from 'next'
import { getSettings } from '@/lib/site'

export const metadata: Metadata = { title: 'Privacy' }

export default async function Privacy() {
  const s = await getSettings()
  return (
    <div className="wrap page narrow prose">
      <h1>Privacy</h1>
      <p>{s.brand_name} is run by {s.legal_name || '[legal name to be added in Studio, Settings]'}{s.legal_address && `, ${s.legal_address}`}. To ask about your data, write to {s.contact_email ? <a href={`mailto:${s.contact_email}`}>{s.contact_email}</a> : '[contact email to be added in Studio, Settings]'}.</p>
      <h2>If you just look around</h2>
      <p>We count page visits without cookies and store nothing on your device for it. Each visit is recorded with a scrambled code that changes every day, so we can&apos;t recognise you tomorrow or work out who you are. We delete these counts after 14 months.</p>
      <p>Videos come from YouTube. Nothing loads from YouTube until you press play; after that, <a href="https://policies.google.com/privacy">Google&apos;s privacy policy</a> applies.</p>
      <h2>If you join</h2>
      <p>We keep your name, email address and anything else you type in, how you found us, and which videos, prompts and documents you open while signed in. We need your name and email to give you membership. We use the rest to see what is useful, which is our legitimate interest.</p>
      <p>We only send you news if you ticked the box, and every email has a link to stop them. We record what you agreed to and when.</p>
      <p>We keep this until you delete your account. If you never confirm your email address, we delete your details after 90 days.</p>
      <h2>If you send an enquiry</h2>
      <p>We keep it so that we can reply and carry on the conversation.</p>
      <h2>If you subscribe on YouTube</h2>
      <p>YouTube doesn&apos;t tell us your email address. If you chose to make your subscriptions public there, we can see your channel name, which we delete within 30 days unless YouTube still lists it. This site uses YouTube API Services, under the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</p>
      <h2>Who else handles it</h2>
      <p>Supabase stores the data, and our web host and email provider process it for us. We don&apos;t sell it or share it for advertising.</p>
      <h2>Your rights</h2>
      <p>You can see, correct, download and delete your data from your account page, or ask us to. You can also complain to the <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner&apos;s Office</a>.</p>
      <h2>Cookies</h2>
      <p>We only use cookies to keep you signed in and to take you back to the page you were on.</p>
    </div>
  )
}
