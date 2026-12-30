# Changing the look and name

Go to **Studio > Settings > Look**. "Preview it, just for me" shows you the site in a look for an hour without changing it for anyone else. "Use this look" switches the site, and its name, headline and introduction too if you tick that. Everything stays editable under "Name and words".

The subtitle appears beside the name and in the footer. The search title and search description are what search engines and shared links show for the home page. The name itself is stored once, so renaming the site is one edit.

## Adding a look

Make a folder per look and run `npm run looks -- <folder>`:

| File | What it holds |
| --- | --- |
| `<slug>/look.json` | Name, tagline, optional `subtitle`, `pageTitle` and `description`, wordmark, fonts, colours, corner sizes and layout choices. `lib/look-schema.ts` lists every field, and `looks/plain.json` is an example |
| `<slug>/site.json` | Optional: `headline`, `intro` and the three `findings` titles |
| `<slug>/site.css` | Optional: finishing touches |
| `<slug>/art.svg` | Optional: the drawing behind or beside the home page headline |

The command also downloads the fonts into `public/fonts`. Commit those, because the site serves them itself.

Looks are kept in the database, and visitors can only read the one in use, so names still being considered stay private.
