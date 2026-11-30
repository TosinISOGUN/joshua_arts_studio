# Handover and launch checklist

How to move the site and dashboard from Isogun Labs' accounts to Joshua's, and launch on joshstudio.org.
Work through the parts in order. Tick each box as you go.

## Where everything lives today

| Piece | Today (Isogun Labs) | After handover (Joshua) |
| --- | --- | --- |
| Code | GitHub `TosinISOGUN/joshua_arts_studio`, branch `dev` | Decide in Part 1 |
| Content (works, text, images) | Sanity project `6r5xr1xl`, dataset `production` | Same project, moved to Joshua's Sanity organization |
| Website and dashboard | Cloudflare Worker `joshua-arts-studio` on Isogun's account, https://joshua-arts-studio.oluwatomisinisogun.workers.dev | New Worker on Joshua's Cloudflare account, https://joshstudio.org |
| Dashboard sign-in | Cloudflare Access, team `isogunlabs`, whole preview locked | Cloudflare Access on Joshua's account, only `/dashboard` and `/api` locked |
| Preview for sharing | None. The Vercel preview was deleted on 2026-11-30. | |

Settings the Worker needs (all in Cloudflare, Worker > Settings > Variables and Secrets):

| Name | Kind | Where it comes from |
| --- | --- | --- |
| `SANITY_PROJECT_ID` | Variable (in `wrangler.jsonc`) | `6r5xr1xl` (unchanged if the project is transferred) |
| `SANITY_DATASET` | Variable (in `wrangler.jsonc`) | `production` |
| `ACCESS_TEAM_DOMAIN` | Variable (in `wrangler.jsonc`) | Joshua's Zero Trust team domain, for example `https://joshstudio.cloudflareaccess.com` |
| `ACCESS_AUD` | Variable (in `wrangler.jsonc`) | The AUD tag of Joshua's Access application |
| `SANITY_WRITE_TOKEN` | **Secret** (never in the repo) | Sanity > API > Tokens, permission Editor |
| `DEPLOY_HOOK_URL` | **Secret** (never in the repo) | Worker > Settings > Build > Deploy Hooks |

Costs: Cloudflare Workers, Zero Trust (up to 50 people) and Sanity's free plan all cost nothing at this size. The only bill is the domain itself, once a year.

---

## Part 1. Decisions to make first

- [ ] **Who owns the code.** Either transfer the GitHub repository to Joshua (he owns everything), or keep it with Isogun Labs and give his Cloudflare account access to it (we keep maintaining it, for example under a care plan). Cloudflare needs to read the repository either way.
- [ ] **Whether Isogun Labs keeps access** to his Sanity and Cloudflare after launch, for support. If yes, Joshua invites us as members after Parts 3 and 4. If no, we remove ourselves at the end (Part 8).
- [ ] **The domain.** Joshua buys `joshstudio.org` himself, in his own name, at any registrar (Cloudflare Registrar is simplest because the domain is then already in his Cloudflare account).

## Part 2. Joshua's accounts

- [ ] Joshua creates a **Cloudflare** account with his own email.
- [ ] Joshua creates a **Sanity** account with his own email (sanity.io, free plan).
- [ ] If the code moves to him: Joshua creates a **GitHub** account.
- [ ] Joshua turns on two-step sign-in on all three.

## Part 3. Move the content (Sanity)

The aim is to move the existing project, so the project ID, every image link and all content history stay the same and no code changes.

- [ ] In Sanity, Joshua creates an organization (manage.sanity.io > Organizations). He invites us to it.
- [ ] We open project `6r5xr1xl` > Settings and use **Transfer project** to move it to Joshua's organization.
- [ ] Check: Joshua sees the project in his account, and the live site still shows all works.
- [ ] Make a fresh token for the dashboard: project > API > Tokens > **Add API token**, name `Dashboard`, permission **Editor**. Copy it straight into Part 4, do not save it anywhere else.
- [ ] Delete the old tokens (the import token and the old dashboard token), so only the new one works.

If Transfer project is not offered: export the content (`npx sanity dataset export production`), create a new project in Joshua's organization, import it there (`npx sanity dataset import`), then replace `6r5xr1xl` with the new ID in `wrangler.jsonc`, `src/lib/art.ts` and `scripts/frame-ring.mjs`. Check every image still loads before going on.

## Part 4. Set up the site on Joshua's Cloudflare

A Worker cannot be moved between Cloudflare accounts, so we create it again from the same code.

- [ ] Joshua's Cloudflare > Workers & Pages > **Create** > **Import a repository**. Connect GitHub and pick the repository.
- [ ] Build command `npm run build`, deploy command `npx wrangler deploy`, production branch: the branch we launch from (see Part 6).
- [ ] Worker > Settings > Variables and Secrets: add `SANITY_WRITE_TOKEN` as a **Secret** (the token from Part 3).
- [ ] Worker > Settings > Build > Deploy Hooks: create one named `Dashboard publish` on the production branch. Add its address as the **Secret** `DEPLOY_HOOK_URL`.
- [ ] Do not copy secrets into `wrangler.jsonc`, even if Cloudflare's yellow "sync" box suggests it. That file is public in the repository.
- [ ] Check: the first build succeeds and the new workers.dev address shows the site.

## Part 5. Connect joshstudio.org

- [ ] If the domain was bought elsewhere: Joshua's Cloudflare > **Add a domain** > `joshstudio.org` (free plan), then change the two nameservers at the registrar to the ones Cloudflare shows. Wait until Cloudflare says the domain is active (minutes to a few hours).
- [ ] Worker > Settings > **Domains & Routes** > Add > **Custom domain** `joshstudio.org`. Add `www.joshstudio.org` too.
- [ ] Send `www` to the main address: Rules > Redirect Rules, `www.joshstudio.org/*` to `https://joshstudio.org/${1}`, status 301.
- [ ] Check: https://joshstudio.org opens the site, with the padlock.

## Part 6. Lock only the dashboard (Cloudflare Access)

- [ ] Joshua's Cloudflare > Zero Trust: pick the **Free** plan. Team name: `joshstudio`.
- [ ] Zero Trust > Integrations > Identity providers > add **One-time PIN** (sign-in by emailed code).
- [ ] Access controls > Applications > **Add an application** > Self-hosted. Name `Joshua Lindenblatt Studio`. Session 1 week.
- [ ] Destinations: public hostname `joshstudio.org`, path `dashboard`; and a second one, `joshstudio.org`, path `api/*`. Nothing else, so the website stays public.
- [ ] Policy: Allow, Include > **Emails** > `joshua.m.lindenblatt@gmail.com`. Add Isogun Labs' email as a second Emails entry if we keep support access. Never use "Emails ending in".
- [ ] Authentication: One-time PIN ticked. Save, then copy the application's **AUD tag**.
- [ ] Login page (Reusable components > Custom pages > Access login page): organization name `Joshua Lindenblatt Studio`.

## Part 6b. Enquiry emails (Cloudflare Email Routing)

The enquiry form on /enquire sends each enquiry straight to Joshua as a branded email (`worker/enquiry.ts`). Until these steps are done, the form opens the visitor's own email app instead, as before.

- [ ] joshstudio.org > **Email** > Email Routing > **Enable**. Let Cloudflare add its DNS records.
- [ ] Email Routing > Destination addresses: add `joshua.m.lindenblatt@gmail.com`. Joshua clicks the link in the confirmation email Cloudflare sends him. Only verified addresses can receive enquiries.
- [ ] Optional, spam check: Turnstile > **Add widget**, hostname `joshstudio.org`, mode Managed. Add the **site key** as a build variable `PUBLIC_TURNSTILE_SITE_KEY` (Worker > Settings > Build > Variables) and the **secret key** as the **Secret** `TURNSTILE_SECRET`. Without it, the form still has its quiet bot traps.
- [ ] Optional, copies for testing: add Isogun Labs' test address as a second destination address (verify it the same way), then add it as the **Secret** `ENQUIRY_ALSO` on the Worker (several addresses: separate them with commas). Every enquiry then also arrives there. Delete the secret once testing is done (Part 9).
- [ ] If Joshua later changes his email in the dashboard (Contact and links), verify the new address here too, or enquiries cannot be delivered.

## Part 7. Code changes for launch (one commit)

- [ ] `wrangler.jsonc`: add the enquiry email binding and sender (Part 6b):
      `"send_email": [{ "name": "EMAIL" }]` at the top level, and `"ENQUIRY_FROM": "enquiries@joshstudio.org"` in `"vars"`.

- [ ] `wrangler.jsonc`: set `ACCESS_TEAM_DOMAIN` to Joshua's team domain and `ACCESS_AUD` to the tag from Part 6.
- [ ] `wrangler.jsonc`: set `"workers_dev": false` and `"preview_urls": false`, so the site only answers on joshstudio.org.
- [ ] `public/_headers`: delete the `X-Robots-Tag: noindex, nofollow` line, so search engines can list the site.
- [ ] Merge to the production branch and let Cloudflare build.

## Part 8. Launch checks

- [ ] https://joshstudio.org opens with **no** sign-in, on a computer and a phone.
- [ ] https://joshstudio.org/dashboard asks for a sign-in. Joshua signs in with his email code and sees his collections.
- [ ] https://joshstudio.org/api/me without signing in answers "Please sign in" (401).
- [ ] Joshua changes a small thing, saves, presses **Publish**, and sees it on the site after about 4 minutes. Then he changes it back.
- [ ] **Sign out** in the dashboard ends the session.
- [ ] Send a test enquiry from a piece's **Enquire** button. Joshua receives the branded email with the piece shown, and pressing Reply answers the address typed in the form.
- [ ] The response headers on joshstudio.org no longer include `X-Robots-Tag: noindex`. https://joshstudio.org/robots.txt and /sitemap.xml load.
- [ ] Share links (WhatsApp, LinkedIn) show the right image and title.
- [ ] Google Search Console: add joshstudio.org (Cloudflare can verify it in one click) and submit `https://joshstudio.org/sitemap.xml`.

## Part 9. Switch off the old setup (only after Part 8 passes)

- [ ] Isogun's Cloudflare: delete the Worker `joshua-arts-studio` and its Access application `joshua-arts-studio - Cloudflare Workers`.
- [ ] Isogun's Zero Trust: remove the policy `Joshua` (it allowed his email on our preview).
- [ ] Sanity and Cloudflare: remove Isogun Labs as a member if we agreed not to keep access (Part 1).
- [ ] Joshua's Worker: delete the `ENQUIRY_ALSO` secret and Isogun's destination address in Email Routing, unless we agreed to keep receiving copies (Part 1).
- [ ] Delete local copies of old tokens: `.env` and `.dev.vars` in this folder.

## For Joshua

- **Your site:** https://joshstudio.org
- **Your dashboard:** https://joshstudio.org/dashboard. Shortcut: click the **©** at the very bottom of any page of your site (it looks like plain text on purpose). Type your email, enter the 6-digit code from the email (check spam the first time). You stay signed in for a week.
- **Making a change:** edit, press **Save**, and when you are happy press **Publish**. The site updates in about 4 minutes.
- **Help:** Isogun Labs.
