# Members' website, CRM and video studio

One Next.js site on a Supabase database:

- **Public site:** videos, prompts and documents, free sign-up by email link, enquiries.
- **Members:** everything unlocked, their own details, and download or delete of their data.
- **Studio** (`/studio`, staff only): the dashboard and funnel, video plan, upload and release to YouTube, people, opportunities, income and costs, member emails, and settings.

To put it live, follow [docs/SETUP.md](docs/SETUP.md). To change how it looks, see [docs/LOOKS.md](docs/LOOKS.md).

> This repository is public. Scripts, brand names under consideration, people and figures live in the database, never here.

## Run it on your own machine

Needs Node 22 and Docker.

```bash
npm install
npm run db:start               # local Supabase; prints the addresses and keys
cp .env.example .env.local     # fill in the Supabase values, APP_SECRET and CRON_SECRET
npm run demo                   # optional: invented people and figures (local only)
npm run build && npm start
```

Sign-in emails sent locally arrive at http://127.0.0.1:54324. An address listed in `ADMIN_EMAILS` becomes an admin when it signs in.

## Tests

| Command | Checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm test` | Helpers, and who can reach what in the database (needs the local database) |
| `npm run e2e` | Joining, sign-in, publishing, email and deletion in a browser, against a stand-in for Google. Needs a build made with `GOOGLE_API_TEST_ORIGIN=http://localhost:4010`. The full list of settings is in `.github/workflows/check.yml` |

## Where things are

| Path | What |
| --- | --- |
| `supabase/migrations` | Tables, access rules, funnel |
| `lib/youtube.ts` | Everything that talks to YouTube |
| `lib/publishing.ts` | Releasing, scheduling and the first comment |
| `app/(site)` | Public and member pages |
| `app/studio` | Staff pages |
| `app/api/cron` | Jobs that run every five minutes and once a day |

## Choices worth knowing

- **YouTube subscribers and members are separate.** YouTube never gives out a subscriber's email address, and names only those who made their subscriptions public. The two lists can't be matched automatically. Tagged links in each video's description show which videos bring members.
- **Uploads always arrive private.** Making a video public or scheduling it is a separate button.
- **YouTube's figures are shown as given.** Its [developer policies](https://developers.google.com/youtube/terms/developer-policies) don't allow new measures to be made from them, or rewards for subscribing.
- **Visits are counted without cookies.** The visitor code changes daily and can't be traced back.
