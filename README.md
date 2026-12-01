# Aesthetic Desk Finds — aestheticdeskfinds.com

Editorial site about aesthetic desk / workspace gear for a US audience, in
English. Monetisation (from the method the owner supplied): **Pinterest →
blog articles → display ads + Amazon Affiliate**, with Pinterest publishing
automated via Google Sheets + Gemini + Make.

This repo is a **local, push-ready scaffold**. Nothing here has been
pushed, deployed, or connected to any account, and it contains **no
credentials**. The live site today is a single static HTML page behind
Cloudflare; this scaffold replaces it with a real blog, legal pages, and
a safe affiliate-redirect system.

## Architecture

```
GitHub repo ──push to main──▶ GitHub Actions (.github/workflows/deploy.yml)
                                   │  npm run build  (public/ → dist/, safety checks)
                                   ▼
                              Cloudflare Pages project "aestheticdeskfinds"
                                   │  serves https://aestheticdeskfinds.com
                                   ▼
                              Cloudflare Worker (worker/)
                                   /go/<slug> → 302 to a verified Amazon URL
                                   (allowlist only — no open redirect)
```

- **Site:** plain HTML + CSS in `public/`. No framework, no database, no
  build dependencies. `scripts/build.mjs` (Node stdlib only) copies
  `public/` to `dist/` and fails the build if a placeholder Amazon link
  (`amazon.com/dp/contoh*`) is present, if an internal link is broken, or
  if a page does not link the Affiliate Disclosure.
- **Content:** Markdown sources in `content/` (one per article) are the
  source of truth; the HTML in `public/blog/` mirrors them. For now the
  copy step is manual — that is deliberate, so every article is read
  before it ships. A generator can replace this later.
- **Pinterest pipeline:** `pipeline/` — Google Sheets queue spec + CSV
  template, 15 pin specs (5 per article), and the Make scenario doc.
- **Money flow:** Pinterest pin → article → display ads (once qualified)
  + Amazon Affiliate via `/go/<slug>` redirects (Worker allowlist).

## Otomasi 100% (pipeline Pin v2)

V1 (Sheets → Gemini → Make) berhenti di gambar — Gemini tidak bisa mengarang
URL gambar, Canva itu manual. V2 menggantinya dengan gambar Pin yang digambar
kode + posting langsung ke Pinterest API v5. Detail lengkap:
`pipeline/automation-v2.md`.

**Yang sekarang otomatis:** GitHub Actions 2× sehari (cron 09:00 & 17:00 UTC)
mengambil max 5 Pin berikut dari `pipeline/pins-queue.json`, menggambar PNG
1000×1500 via Chromium headless, deploy ke Cloudflare Pages (supaya URL
gambar live), memposting ke Pinterest API v5, lalu commit kembali
`pins-posted.json` + log — Pin yang sudah terposting tidak pernah diulang.
Dry-run adalah default; jalankan `npm run pins:dry-run` untuk melihat apa
yang akan diposting tanpa panggilan API.

**Yang masih butuh setup sekali saja:** (1) akun Pinterest Business + klaim
domain, (2) aplikasi developer Pinterest dengan scope `pins:write` → secret
`PINTEREST_ACCESS_TOKEN`, (3) isi `board_id` di `pipeline/pins-queue.json`,
(4) secret Cloudflare yang sudah ada untuk deploy. Tanpa `board_id`, Pin
dilewati — tidak pernah diposting ke board yang salah.

**Yang sengaja TIDAK diotomasi:** riset produk dan cek harga/ASIN — itu tetap
TODO manusia, tidak pernah dikarang skrip. Foto latar juga kosong secara
default (dua URL Unsplash dari situs lama dicek 1 Des 2026 dan keduanya 404);
Pin memakai desain tipografis sampai ada foto terverifikasi yang dimasukkan
ke antrean.

## What's inside

| Path | What it is |
|---|---|
| `public/index.html` | Homepage — guides, disclosure box |
| `public/blog/` | Blog index + 3 starter articles |
| `public/about.html`, `privacy.html`, `disclosure.html`, `contact.html` | Legal / trust pages (disclosure includes the required Amazon sentence) |
| `public/robots.txt`, `public/sitemap.xml` | SEO basics |
| `public/assets/style.css` | The only stylesheet |
| `content/*.md` | Markdown source for each article, with research TODOs |
| `pipeline/` | Sheets spec + CSV, pin specs, Make scenario |
| `scripts/build.mjs` | Build + safety checks (Node, no deps) |
| `.github/workflows/deploy.yml` | GitHub Actions → Cloudflare Pages |
| `worker/src/index.js`, `worker/wrangler.toml` | `/go/<slug>` redirect Worker + security headers |

### The 3 starter articles

1. **Best Desk Mats for an Aesthetic Workspace** — best-of
   (`blog/best-desk-mats-for-aesthetic-workspace.html`)
2. **Felt vs Leather Desk Mat** — comparison
   (`blog/felt-vs-leather-desk-mat.html`)
3. **How to Choose a Desk Mat** — buying guide
   (`blog/how-to-choose-a-desk-mat.html`)

They are honest editorial templates: structure, criteria, and trade-offs
are written; specific product picks are marked **TODO** where research is
still open. **No prices, ASINs, or hands-on testing claims are invented
anywhere in this repo.**

## What the old live site had — and what was NOT carried over

Checked 1 Dec 2026: a single static page behind Cloudflare with 3 product
cards. A text fetch returned only the first card (DAWNTREES Felt Desk Mat,
Dark Gray, 36×12 in, $24.99) and did not expose any Amazon destination
URL, so **no Amazon link from the old site could be verified**. The other
two links were placeholders (`amazon.com/dp/contoh2`, `contoh3`).

Consequences, applied throughout this scaffold:

- **No placeholder link is presented as live.** The build fails if one appears.
- **The Worker allowlist is empty.** The DAWNTREES product is named as a
  research candidate in the best-of article, but its $24.99 price is **not**
  reused — it must be re-checked on Amazon, with its ASIN and Associates
  link confirmed, before any redirect is added.
- The old page had no blog, no About/Privacy, and no Amazon disclosure.
  All three now exist.

## Connect GitHub and Cloudflare in Muse

Muse does not push or deploy from this scaffold by itself — the owner
connects the accounts once, then pushes are automatic. Status as of
1 Dec 2026: **the owner already has Amazon Affiliate and Pinterest
accounts; GitHub and Cloudflare connections are not yet confirmed.**

1. **Create the GitHub repo** (in the browser, signed in to GitHub):
   new repository, e.g. `aestheticdeskfinds`, empty (no README — this
   repo already has one). Then, from this folder:
   ```bash
   git init
   git add .
   git commit -m "Scaffold: static site, Pages deploy, Worker redirects, pipeline"
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/aestheticdeskfinds.git
   git push -u origin main
   ```
2. **Create the Cloudflare Pages project** (Cloudflare dashboard →
   Workers & Pages → Create → Pages → Connect to Git). Connect the repo,
   set the project name to `aestheticdeskfinds`, build command
   `npm run build`, output directory `dist`. Attach the custom domain
   `aestheticdeskfinds.com` (it is already behind Cloudflare, so DNS is
   a matter of pointing the Pages project at the domain in the dashboard).
3. **Add the two GitHub secrets** (repo → Settings → Secrets and
   variables → Actions → New repository secret):
   - `CLOUDFLARE_API_TOKEN` — an API token with Pages:Edit + Account:Read
     scope (Cloudflare dashboard → My Profile → API Tokens → Create Token).
   - `CLOUDFLARE_ACCOUNT_ID` — the Account ID from the Cloudflare
     dashboard (right sidebar). This is an identifier, not a secret key,
     but it is still stored as a secret so the workflow file stays clean.
   - **Never put real values in any file in this repo.**
4. **Deploy the Worker** (once, from a machine with Wrangler):
   ```bash
   cd worker
   npx wrangler login        # or set CLOUDFLARE_API_TOKEN in the shell
   npx wrangler deploy
   ```
   Then uncomment the `routes` block in `worker/wrangler.toml` (so
   `aestheticdeskfinds.com/go/*` is served by the Worker) and deploy again.
5. **Push.** Every push to `main` runs the workflow: build + checks, then
   deploy to Pages. A failed check blocks the deploy — that is the point.

## TODO before publishing / promoting

- [ ] **Amazon Associates tag:** the owner has an Associates account.
  Confirm the tracking ID, then add verified products to
  `worker/src/index.js` (`"slug": "https://www.amazon.com/dp/<ASIN>?tag=<TAG>"`)
  — one line per product, ASIN + listing re-checked on Amazon that day.
  The allowlist is currently empty on purpose.
- [ ] **Product research:** fill the TODO boxes in the 3 articles
  (sizes, thickness, backing, current price + date checked). Do not
  publish a price without a check date, and never claim testing that did
  not happen.
- [ ] **Contact + author:** add a real, monitored contact email in
  `public/contact.html` and an author bio in `public/about.html`.
- [ ] **Pinterest:** the owner has a Pinterest account — confirm it is a
  Business account, claim `aestheticdeskfinds.com`, create the boards
  named in `pipeline/pinterest-pins.md`, then build the Make scenario
  (`pipeline/make-scenario.md`) and the Google Sheets queue
  (`pipeline/google-sheets-spec.md`). Test with **one row** first.
- [ ] **Images:** the pin specs assume real product/workspace photos.
  Gemini cannot invent image URLs — supply real, publicly accessible
  image URLs in the sheet (see the warning in `pipeline/google-sheets-spec.md`).
- [ ] **Display ads:** only after traffic qualifies — Journey by Mediavine
  (entry), then Mediavine / Ezoic as thresholds are met. Before applying:
  add `ads.txt`, a consent (CMP) banner if required, and update
  `public/privacy.html` with the network's name (see its TODO).
- [ ] **Payout:** Amazon Associates payouts need a receiving account.
  The method's notes mention PingPong as a Payoneer alternative — that
  is the owner's decision; nothing in this repo connects to it.
- [ ] **Search Console + analytics:** verify the domain in Google Search
  Console, submit `sitemap.xml`, and add privacy-friendly analytics.

## How to add a new article + pins

1. Write the Markdown source in `content/<slug>.md` (frontmatter: title,
   slug, type, keyword, url, status). Type is one of: `best-of`,
   `comparison`, `buying-guide`.
2. Create `public/blog/<slug>.html` from an existing article page:
   same header/footer, disclosure box at the top, internal links to at
   least two other guides, TODO boxes for any unverified product.
3. Add the page to `public/blog/index.html`, `public/sitemap.xml`, and
   the homepage grid if it is a flagship guide.
4. Add one row per pin angle to the Google Sheets queue (see
   `pipeline/google-sheets-spec.md`), and 5 pin rows to
   `pipeline/pinterest-pins.md` (listicle, comparison, problem/solution,
   educational, product discovery).
5. If the article links a product: verify the ASIN + tag, add the
   `/go/<slug>` line to `worker/src/index.js`, deploy the Worker, and
   link the article to `/go/<slug>` — never to a raw Amazon URL.
6. Run the checks and preview locally (below), then `git push`.

## Run locally

```bash
npm run build    # copies public/ -> dist/ and runs the safety checks
npm run serve    # build, then serve dist/ at http://localhost:8000
```

Requirements: Node.js 20+ and Python 3 (only for the preview server).
No `npm install` is needed — there are no dependencies.
