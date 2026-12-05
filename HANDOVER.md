# Handover notes

The site and dashboard moved to Joshua's accounts and launched on https://joshstudio.org on 5 December 2026.
This page records how it is set up now, how to change it, and what is still open.

## Where everything lives

| Piece | Where |
| --- | --- |
| Website and dashboard | Cloudflare Worker `joshua-arts-studio` on Joshua's Cloudflare account, https://joshstudio.org |
| Domain | `joshstudio.org`, Cloudflare Registrar, registered to Joshua. Paid to **5 December 2028** |
| Content (works, text, images, videos) | Sanity project `6r5xr1xl`, dataset `production`, in Joshua's organization "Joshua Lindenblatt Studio" |
| Code | GitHub `TosinISOGUN/joshua_arts_studio` (kept by Isogun Labs) |
| Dashboard sign-in | Cloudflare Access on Joshua's account, team `joshstudio`, application "Joshua Lindenblatt Studio", emailed one-time code, 1 week session |
| Enquiry emails | Cloudflare Email Routing on `joshstudio.org`, sent from `enquiries@joshstudio.org` to the email saved in the dashboard |
| Google | Search Console domain property `joshstudio.org`. Joshua and Isogun Labs are owners |

Joshua's Cloudflare reads the code through Isogun Labs' GitHub connection. If the repository ever moves, reconnect it
under Worker > Settings > Builds. Cloudflare does not allow one repository to be connected to two Cloudflare accounts.

## Domain renewal

Auto-renew is **off**. Renewal is about US$11.20 a year. Set a reminder for **November 2028**: either renew by hand or
turn auto-renew on, with a card on Joshua's account. If the domain lapses, the site and the enquiry emails stop.

## Making changes

- **Content:** Joshua edits in the dashboard, presses **Save**, then **Publish**. The site updates in about 4 minutes.
- **Code:** work on `dev` and test on localhost. Merging `dev` into `main` and pushing puts it live; Cloudflare builds `main`.

## Settings on the Worker

Worker > Settings > Variables and secrets.

| Name | Kind | What it is |
| --- | --- | --- |
| `SANITY_PROJECT_ID`, `SANITY_DATASET` | Variable (in `wrangler.jsonc`) | `6r5xr1xl`, `production` |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | Variable (in `wrangler.jsonc`) | Joshua's team domain and the Access application's AUD tag |
| `ENQUIRY_FROM` | Variable (in `wrangler.jsonc`) | `enquiries@joshstudio.org`. The `EMAIL` binding is in the same file |
| `SANITY_WRITE_TOKEN` | **Secret** | Sanity project token `Dashboard (joshstudio.org)`, Editor |
| `DEPLOY_HOOK_URL` | **Secret** | Deploy hook `Dashboard publish` on `main` (Settings > Builds) |
| `ENQUIRY_ALSO` | **Secret**, temporary | Extra address that gets a copy of every enquiry, added for testing (see below) |

Change `wrangler.jsonc` variables in the file, not in Cloudflare: each build overwrites them. Never copy secrets into
`wrangler.jsonc`, even if Cloudflare's yellow "sync" box suggests it, and add them in Cloudflare as **Secret** so a
build does not remove them.

## Other settings made at launch

- `www.joshstudio.org` redirects to `https://joshstudio.org` (Rules > Redirect Rules), and **Always Use HTTPS** is on.
- Both addresses are custom domains on the Worker. The `workers.dev` and preview addresses are off.
- Access protects only `joshstudio.org/dashboard` and `joshstudio.org/api/*`. The Allow policy `Joshua` lists exact
  email addresses (Joshua, and Isogun Labs for support). Never use "Emails ending in".
- Email can only be delivered to **verified destination addresses**. If Joshua changes the email in the dashboard
  (Contact and links), verify the new address under Email Routing > Destination addresses too.
- Search engines: the sitemap is https://joshstudio.org/sitemap.xml (read by Google, 65 pages at launch). Keep the
  `google-site-verification` TXT record in Cloudflare DNS.
- Share images: collections and works use their own art. The Home, Work, Commissions/Enquire and About cards are
  fixed files in `public/og/` and do not change when the portrait or artworks change in the dashboard.
- Not set up (optional): Turnstile spam check. Add the site key as build variable `PUBLIC_TURNSTILE_SITE_KEY` and the
  secret key as the Secret `TURNSTILE_SECRET`. The form already has quiet bot traps.
- Sanity may show a trial of its paid plan. Nothing needs upgrading; the free plan is enough for this site.

## Checked at launch

- [x] The site opens without sign-in; `/dashboard` and `/api` ask for one.
- [x] Sign-in with an emailed code, **Save** and **Publish** work (tested by Isogun Labs).
- [x] A test enquiry arrived as the branded email (seen in the test copy).
- [x] `www` and `http` redirect to `https://joshstudio.org`.
- [x] No `noindex`; `robots.txt`, the sitemap and the share images load.
- [x] Search Console verified, sitemap read.

## Still open

Waiting on Joshua:

- [ ] Confirm the test enquiry reached his inbox (if in spam, mark it "Not spam").
- [ ] Sign in to the dashboard with his own email, make a small change, **Save** and **Publish**.
- [ ] Turn on two-step sign-in on Cloudflare and Sanity.

To agree with Joshua:

- [ ] Whether Isogun Labs keeps access to his Cloudflare and Sanity for support. If not, remove it, including the
      Isogun Labs entry in the Access policy and in Search Console.
- [ ] Whether Isogun Labs keeps receiving enquiry copies. If not, delete the `ENQUIRY_ALSO` secret and that
      destination address.
- [ ] The payment card Isogun Labs added to his Cloudflare billing: remove it or have him replace it.

Cleanup of the old setup (deleting cannot be undone; check the account name first):

- [ ] Isogun Labs' Cloudflare: the old Worker `joshua-arts-studio` and its Access application
      `joshua-arts-studio - Cloudflare Workers`.
- [ ] Isogun Labs' Zero Trust: the policy `Joshua`.
- [ ] Sanity project tokens `Dashboard (Cloudflare Worker)` and `Content import (Isogun Labs)`. Keep
      `Dashboard (joshstudio.org)`.
- [ ] Local copies of old tokens: `.env` and `.dev.vars` in this folder.
- [ ] Later: check Search Console > Indexing > Pages to see pages being listed.

## For Joshua

- **Your site:** https://joshstudio.org
- **Your dashboard:** https://joshstudio.org/dashboard. Shortcut: click the **©** at the very bottom of any page of
  your site (it looks like plain text on purpose). Type your email, enter the 6-digit code from the email (check spam
  the first time). You stay signed in for a week.
- **Making a change:** edit, press **Save**, and when you are happy press **Publish**. The site updates in about 4 minutes.
- **Your domain:** paid to 5 December 2028. It will not renew by itself.
- **Help:** Isogun Labs.
