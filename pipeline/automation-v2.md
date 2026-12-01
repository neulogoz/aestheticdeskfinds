# Otomasi 100% — pipeline Pin Pinterest v2

> Masalah yang diselesaikan: pipeline v1 (Sheets → Gemini → Make → Pinterest)
> berhenti di gambar. Gemini tidak bisa mengarang URL gambar yang bisa dipakai,
> dan Canva itu manual. V2 mengganti langkah itu dengan **gambar Pin yang
> digambar oleh kode** + **posting langsung ke Pinterest API v5**. Setelah
> setup sekali, tidak ada lagi sentuhan manusia per Pin.

## Alur harian (otomatis, 2× sehari)

```
GitHub Actions (cron 09:00 & 17:00 UTC)
  1. npm run build                     — cek keamanan situs
  2. node scripts/generate-pins.mjs    — ambil max 5 Pin berikut dari antrean,
                                         gambar 1000×1500 PNG via Chromium headless
  3. Deploy ke Cloudflare Pages        — gambar harus live dulu (URL publik)
  4. node scripts/post-pins.mjs --live — POST ke api.pinterest.com/v5/pins
  5. Commit kembali pins-posted.json + run log + PNG hasil generate
     (dedupe: Pin yang sudah terposting tidak pernah diposting ulang)
```

Satu run = max 5 Pin. Dua run sehari = max 10 Pin/hari — masih di dalam
batas metode (5–10 Pin/hari). Antrean sekarang berisi 15 Pin (5 tipe × 3
artikel); antrean habis dalam ~2 hari, jadi isi antrean adalah pekerjaan
berkala: tambah entri baru ke `pipeline/pins-queue.json` (1 Pin = 1 baris),
bukan pekerjaan harian.

## Sumber antrean

- **Default: `pipeline/pins-queue.json`** — sumber kebenaran di repo. Ini
  yang dipakai v2. Setiap entri: `slug`, `article_url`, `keyword`, `title`
  (≤100 karakter), `description` (≤500 karakter), `board`, `board_id`,
  `background_image_url`, `image_credit`, `status`.
- **Google Sheets tetap opsional** (v1, `pipeline/google-sheets-spec.md` +
  `pipeline/make-scenario.md`) untuk yang mau jalur Make. V2 tidak
  membutuhkannya — tidak ada lagi ketergantungan pada Sheets, Gemini, atau
  Make untuk memposting Pin.

## Gambar Pin: digambar kode, bukan dikarang

- Template: `scripts/pin-template.html` — 1000×1500, gaya situs (beige hangat
  `#faf9f6`, aksen `#c4a484`, serif bersih): satu janji dominan (judul),
  satu baris pendukung, chip keyword, nama situs. Ada bentuk "desk mat"
  sebagai aksen visual. Tanpa harga, tanpa klaim palsu.
- Render: Chromium headless screenshot (`--window-size=1000,1500`). Tidak
  ada dependensi Node baru — Node stdlib saja. Script memeriksa PNG hasil
  (header IHDR harus 1000×1500) sebelum lanjut. Kalau Chromium tidak ada
  atau menolak start (terjadi di VM sandbox ini — kebijakan domain WebGL),
  skrip otomatis jatuh ke `scripts/render-pin.py` (Pillow, desain yang
  sama, sudah terverifikasi lokal). Workflow memasang keduanya.
- Foto latar: **opsional dan kosong secara default.** `background_image_url`
  hanya dipakai kalau URL-nya lolos cek HEAD (HTTP 200 + `content-type`
  image); kalau tidak, Pin memakai desain tipografis. Alasannya: dua URL
  Unsplash dari situs lama dicek 1 Des 2026 dan **keduanya 404**, jadi
  tidak ada satu pun yang dibawa ke v2. Jangan isi kolom ini dengan URL
  yang ditebak — isi hanya dengan foto yang sudah diverifikasi dan boleh
  dipakai (foto sendiri, atau unduhan Unsplash dengan kredit di
  `image_credit`).

## Batas & pengaman

- **Dedupe:** `pipeline/pins-posted.json` adalah daftar slug yang sudah
  terposting. Generate dan posting sama-sama melewati slug ini. Menjalankan
  ulang skrip tidak akan memposting ulang.
- **Batas harian:** `DAILY_LIMIT` (default 5 per run). Judul/deskripsi
  divalidasi terhadap batas Pinterest sebelum diposting.
- **Gambar harus live dulu:** mode live menunggu `image_url` mengembalikan
  HTTP 200 (retry sampai ~2 menit) sebelum POST. Kalau gambar belum live,
  Pin dilewati dan dicatat gagal — tidak diposting dengan gambar rusak.
- **Tanpa board_id, tidak posting:** entri tanpa `board_id` dilewati di
  mode live dan dicatat di log. Dry-run tetap menampilkan Pin itu sebagai
  "would post" supaya terlihat apa yang tertahan.
- **Link selalu ke artikel**, tidak pernah langsung ke Amazon. Link
  affiliate tetap lewat Worker `/go/<slug>` di dalam artikel.
- **Dry-run adalah default.** `node scripts/post-pins.mjs` tanpa `--live`
  tidak melakukan panggilan API apa pun dan tidak mengubah
  `pins-posted.json`. Uji dulu dengan dry-run, baru `--live`.

## Setup sekali saja (checklist)

1. **Akun Pinterest Business + klaim domain** `aestheticdeskfinds.com`
   (Pinterest → Settings → Claimed accounts). Buat board yang namanya
   cocok dengan kolom `board` di antrean.
2. **Aplikasi developer Pinterest** (developers.pinterest.com → My apps →
   Create app): pilih scope `pins:write` (dan `boards:read` bila perlu
   melihat board). Buat access token.
3. **Isi `board_id`** untuk setiap entri di `pipeline/pins-queue.json`.
   Board ID didapat dari URL board di Pinterest
   (`pinterest.com/<username>/<board-slug>/` — ID-nya dari API
   `GET /v5/boards`) atau dari dashboard aplikasi. Jangan tebak ID-nya.
4. **GitHub secrets** (repo → Settings → Secrets and variables → Actions):
   - `PINTEREST_ACCESS_TOKEN` — token dari langkah 2.
   - `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` — sudah ada untuk deploy.
   - Opsional, belum dipakai v2: `UNSPLASH_ACCESS_KEY` (bila nanti mau
     mengambil foto latar dari Unsplash API secara otomatis) dan
     `AMAZON_TAG` (tag Associates — saat ini hanya dipakai Worker, bukan
     skrip Pin).
5. **Uji manual sekali:** di GitHub → Actions → "Automated Pinterest
   Pins" → Run workflow → centang dry-run → lihat log. Kalau 5 Pin tampil
   sebagai "WOULD POST", jalankan lagi tanpa dry-run untuk posting pertama.
6. **Periksa token berkala:** access token Pinterest bisa kedaluwarsa
   (tergantung jenis token). Kalau workflow mulai gagal dengan 401, buat
   token baru dan ganti secret-nya — tidak ada yang perlu diubah di kode.

## Yang sengaja TIDAK diotomasi

- **Riset produk & cek harga.** Harga, ASIN, dan klaim "sudah diuji" tidak
  pernah dibuat oleh skrip. Itu tetap TODO manusia di `content/` dan
  artikel — dan itu benar: mengarang harga/ASIN adalah cara tercepat
  kehilangan akun Associates.
- **Pemilihan niche/artikel baru.** Antrean diisi manusia (atau draf yang
  dibaca manusia dulu); mesin hanya menggambar dan memposting.
- **Gambar produk asli.** Kalau satu hari nanti ada foto produk yang
  terverifikasi, masukkan URL-nya ke `background_image_url` — skrip akan
  memakainya. Sampai saat itu, Pin tipografis adalah desain yang benar.

## File-file v2

| File | Peran |
|---|---|
| `pipeline/pins-queue.json` | Antrean Pin (15 Pin, 3 artikel) |
| `pipeline/pins-posted.json` | Slug yang sudah terposting (state) |
| `pipeline/pins-generated.json` | Metadata batch terakhir yang digenerate |
| `pipeline/pins-run-log.json` | Log setiap run (live saja) |
| `pipeline/automation-v2.md` | Dokumen ini |
| `scripts/pin-template.html` | Template gambar Pin 1000×1500 |
| `scripts/generate-pins.mjs` | Gambar Pin via Chromium headless |
| `scripts/post-pins.mjs` | Posting ke Pinterest API v5 (dry-run default) |
| `.github/workflows/pins.yml` | Cron 2× sehari + deploy + posting + commit balik |

## Perintah lokal

```bash
npm run pins:generate   # gambar max 5 Pin berikut (butuh Chromium)
npm run pins:post       # dry-run: tampilkan 5 Pin yang akan diposting
npm run pins:post-live  # posting sungguhan (butuh PINTEREST_ACCESS_TOKEN + board_id)
npm run pins:dry-run    # generate + dry-run posting, berurutan
```
