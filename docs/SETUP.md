# Putting it live

Do these in order. Prices were checked on 29 December 2026.

| | What | Why | Cost |
| --- | --- | --- | --- |
| 1 | A web address | Needed for sign-in emails and for Google | About £10 a year |
| 2 | [Supabase](https://supabase.com) project, London region | Database, sign-in and files | Free to try, but free projects pause after a week without use. Pro is from $25 a month |
| 3 | An email service, such as Resend or Postmark | Supabase's own email only reaches your project team, two an hour | Free to start with most |
| 4 | [Vercel](https://vercel.com) project | Runs the site | Pro, $20 a month per developer. The scheduled jobs here run every five minutes, which the free plan refuses |
| 5 | YouTube channel | Created by its owner, who must also be the one to connect it | Free |
| 6 | Google Cloud project | Lets the studio publish and read figures | Free |

## 1. Database

1. Create the project, then run `npx supabase login`, `npx supabase link` and `npm run db:push`.
2. Copy the project address, the publishable key and a secret key from **Project settings > API keys**.
3. In **Authentication > URL configuration**, set the site address to your web address.

## 2. Email

1. Verify your web address with the email service.
2. In Supabase, **Authentication > Emails > SMTP settings**, add its details. In **Rate limits**, raise emails per hour from 30 to suit.
3. In **Templates**, paste `supabase/templates/sign-in.html` into "Magic link" and `supabase/templates/confirm.html` into "Confirm signup". The standard templates won't work with this site.
4. Use the same service for `SMTP_URL` and `EMAIL_FROM` below.

## 3. The site

Import this repository into Vercel and add every setting in `.env.example`. `SITE_URL` is your web address, with `https://`. Put your own email in `ADMIN_EMAILS`. Then open the site and sign up with that address: you'll be the admin.

## 4. YouTube

1. In [Google Cloud](https://console.cloud.google.com), create a project and enable **YouTube Data API v3** and **YouTube Analytics API**.
2. Set up the consent screen as **External**, then press **Publish app**. If it stays in "Testing", Google cuts the connection every seven days.
3. Create an OAuth client of type **Web application**. Its redirect address is `https://YOUR-ADDRESS/api/youtube/callback`. Put the ID and secret in Vercel and redeploy.
4. In **Studio > Settings**, press **Connect a channel** and sign in as the channel's owner. Google will warn that the app isn't verified. Because it is your own app, choose **Advanced** and continue, and tick every box.
5. In YouTube, verify the channel's phone number, or custom thumbnails will be refused.

The first upload should be a short test clip. It arrives private, so nobody sees it. The connection to Google has only been tested against a stand-in, so check that clip in YouTube Studio before relying on it.

## 5. Before you invite anyone

- Fill in the legal name, address and contact email in **Studio > Settings**. The privacy notice uses them, and emails can't be sent without them.
- Read the privacy notice at `/privacy` and have it checked. It is a working draft, not legal advice.
- Check whether you need to register with the [ICO](https://ico.org.uk/for-organisations/data-protection-fee/).

## Loading the video plan and looks

With the live settings in `.env.local`:

```bash
npm run content -- <folder with catalogue.json and scripts>
npm run looks -- <folder of looks>
```
