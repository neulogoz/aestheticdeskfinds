// Post generated pins to Pinterest API v5.
// Dry-run is the DEFAULT: it logs what WOULD be posted and makes no API call.
// Live mode requires PINTEREST_ACCESS_TOKEN and board_id values in the queue.
//
// Usage:
//   node scripts/post-pins.mjs                 # dry-run (default), limit from DAILY_LIMIT (default 5)
//   node scripts/post-pins.mjs --live          # actually post
//   node scripts/post-pins.mjs --live --limit 3
//
// Input:  pipeline/pins-generated.json (from generate-pins.mjs)
// State:  pipeline/pins-posted.json (updated ONLY in live mode, on success)
// Log:    pipeline/pins-run-log.json (appended in live mode; dry-run prints only)
//
// Rules:
//   - Skips slugs already in pins-posted.json (dedupe).
//   - Skips pins without a board_id in live mode (logged as an error, not posted).
//   - Validates title <= 100 chars, description <= 500 chars.
//   - In live mode, waits until the pin image URL returns HTTP 200 before
//     posting (the deploy step must have published it first).
//   - Never posts directly to Amazon: link is always the article URL.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const generatedPath = path.join(root, "pipeline", "pins-generated.json");
const postedPath = path.join(root, "pipeline", "pins-posted.json");
const logPath = path.join(root, "pipeline", "pins-run-log.json");

const args = process.argv.slice(2);
const LIVE = args.includes("--live");
const getArg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const LIMIT = parseInt(getArg("--limit", process.env.DAILY_LIMIT || "5"), 10);
const TOKEN = process.env.PINTEREST_ACCESS_TOKEN || "";

if (LIVE && !TOKEN) {
  console.error("ERROR: --live requires PINTEREST_ACCESS_TOKEN (set it as a GitHub secret, never in a file).");
  process.exit(1);
}

let generated = { pins: [] };
try { generated = JSON.parse(await readFile(generatedPath, "utf8")); } catch {
  console.error("ERROR: pipeline/pins-generated.json not found. Run: node scripts/generate-pins.mjs");
  process.exit(1);
}
let posted = [];
try { posted = JSON.parse(await readFile(postedPath, "utf8")); } catch { posted = []; }
const postedSlugs = new Set(posted.map((p) => (typeof p === "string" ? p : p.slug)));

async function imageLive(url, tries = 12) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000) });
      if (res.ok) return true;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 10000));
  }
  return false;
}

const runAt = new Date().toISOString();
const logEntries = [];
let wouldPost = 0, skipped = 0, postedNow = 0, failed = 0;

console.log(LIVE ? `LIVE mode — posting up to ${LIMIT} pin(s).` : `DRY-RUN — no API calls will be made (up to ${LIMIT} pin(s)).`);

for (const pin of generated.pins.slice(0, LIMIT)) {
  if (postedSlugs.has(pin.slug)) {
    console.log(`SKIP ${pin.slug}: already posted.`);
    skipped++;
    logEntries.push({ at: runAt, slug: pin.slug, result: "skipped_already_posted", live: LIVE });
    continue;
  }
  if (pin.title.length > 100 || pin.description.length > 500) {
    console.log(`SKIP ${pin.slug}: title/description over Pinterest length limit.`);
    skipped++; failed++;
    logEntries.push({ at: runAt, slug: pin.slug, result: "skipped_length", live: LIVE });
    continue;
  }
  if (LIVE && !pin.board_id) {
    console.log(`SKIP ${pin.slug}: no board_id in pipeline/pins-queue.json — fill it in during one-time setup.`);
    skipped++; failed++;
    logEntries.push({ at: runAt, slug: pin.slug, result: "skipped_no_board_id", live: LIVE });
    continue;
  }

  if (!LIVE) {
    console.log(`WOULD POST ${pin.slug} | title: "${pin.title}" | board: ${pin.board || "(board_id TODO)"} | link: ${pin.article_url} | image: ${pin.image_url}`);
    wouldPost++;
    logEntries.push({ at: runAt, slug: pin.slug, result: "dry_run_would_post", live: false });
    continue;
  }

  // Live: confirm the image is actually published before posting.
  if (!(await imageLive(pin.image_url))) {
    console.log(`FAIL ${pin.slug}: image URL not reachable after deploy: ${pin.image_url}`);
    failed++;
    logEntries.push({ at: runAt, slug: pin.slug, result: "failed_image_not_live", live: true });
    continue;
  }
  const body = {
    board_id: pin.board_id,
    title: pin.title,
    description: pin.description,
    link: pin.article_url,
    media_source: { source_type: "image_url", url: pin.image_url },
  };
  const res = await fetch("https://api.pinterest.com/v5/pins", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(`FAIL ${pin.slug}: Pinterest API ${res.status} ${data.message || JSON.stringify(data).slice(0, 200)}`);
    failed++;
    logEntries.push({ at: runAt, slug: pin.slug, result: `failed_api_${res.status}`, live: true });
    continue;
  }
  console.log(`POSTED ${pin.slug}: pin id ${data.id}`);
  posted.push({ slug: pin.slug, pin_id: data.id, board_id: pin.board_id, posted_at: runAt, article_url: pin.article_url });
  postedSlugs.add(pin.slug);
  postedNow++;
  logEntries.push({ at: runAt, slug: pin.slug, result: "posted", pin_id: data.id, live: true });
}

console.log(`\nSummary: ${LIVE ? `posted ${postedNow}` : `would post ${wouldPost}`}, skipped ${skipped}, failed ${failed}.`);

if (LIVE) {
  await writeFile(postedPath, JSON.stringify(posted, null, 2));
  let log = [];
  try { log = JSON.parse(await readFile(logPath, "utf8")); } catch { log = []; }
  log.push(...logEntries);
  await writeFile(logPath, JSON.stringify(log, null, 2));
  console.log("Updated pipeline/pins-posted.json and pipeline/pins-run-log.json — commit these back to the repo.");
} else {
  console.log("Dry-run: pipeline/pins-posted.json was NOT changed. Re-run with --live to post for real.");
}
