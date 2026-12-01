// Generate Pinterest pin images (1000x1500 PNG) from pipeline/pins-queue.json.
// Zero dependencies: renders scripts/pin-template.html with headless Chromium
// and screenshots it. No API calls, no invented photos, no prices.
//
// Usage:
//   node scripts/generate-pins.mjs [--limit 5] [--force] [--dry-run]
//   CHROMIUM_PATH=/path/to/chrome node scripts/generate-pins.mjs
//
// Output:
//   public/pins/<slug>.png            (deployed by the Pages workflow)
//   pipeline/pins-generated.json      (batch metadata for post-pins.mjs)
//
// Rules:
//   - Skips slugs already in pipeline/pins-posted.json (unless --force).
//   - Title must be <= 100 chars, description <= 500 chars (Pinterest limits).
//   - background_image_url is optional. If set, it is checked with a HEAD
//     request first; a dead or non-image URL falls back to the typographic
//     design instead of failing the run or shipping a broken image.
import { execFile, execSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const queuePath = path.join(root, "pipeline", "pins-queue.json");
const postedPath = path.join(root, "pipeline", "pins-posted.json");
const templatePath = path.join(root, "scripts", "pin-template.html");
const outDir = path.join(root, "public", "pins");
const generatedPath = path.join(root, "pipeline", "pins-generated.json");
const SITE = "https://aestheticdeskfinds.com";

const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const LIMIT = parseInt(getArg("--limit", process.env.DAILY_LIMIT || "5"), 10);
const FORCE = args.includes("--force");

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    process.env.CHROME_PATH,
    "/opt/meta-chromium/chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  for (const name of ["google-chrome", "chromium", "chromium-browser", "chrome"]) {
    try {
      const p = execSync(`command -v ${name}`, { encoding: "utf8" }).trim();
      if (p) return p;
    } catch { /* not on PATH */ }
  }
  return null;
}

function run(cmd, cmdArgs) {
  return new Promise((resolve, reject) => {
    execFile(cmd, cmdArgs, { timeout: 120000 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${cmd} failed: ${stderr || err.message}`));
      else resolve(stdout);
    });
  });
}

async function checkPng(file) {
  const buf = await readFile(file);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") {
    throw new Error(`${file} is not a valid PNG`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== 1000 || height !== 1500) {
    throw new Error(`${file} is ${width}x${height}, expected 1000x1500`);
  }
  return buf.length;
}

async function backgroundOk(url) {
  if (!url) return false;
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000) });
    const type = res.headers.get("content-type") || "";
    return res.ok && type.startsWith("image/");
  } catch {
    return false;
  }
}

const queue = JSON.parse(await readFile(queuePath, "utf8"));
let posted = [];
try { posted = JSON.parse(await readFile(postedPath, "utf8")); } catch { posted = []; }
const postedSlugs = new Set(posted.map((p) => (typeof p === "string" ? p : p.slug)));

const candidates = queue.pins.filter((p) => p.status === "ready" && (FORCE || !postedSlugs.has(p.slug)));
const batch = candidates.slice(0, LIMIT);
if (batch.length === 0) {
  console.log("No pins to generate (queue empty or all remaining pins already posted).");
  await writeFile(generatedPath, JSON.stringify({ generated_at: new Date().toISOString(), pins: [] }, null, 2));
  process.exit(0);
}

const chromium = findChromium();
if (!chromium) {
  console.warn("WARN: no headless Chromium found — using the Pillow fallback renderer (scripts/render-pin.py).");
}

const template = await readFile(templatePath, "utf8");
await mkdir(outDir, { recursive: true });
const tmpDir = await (await import("node:fs/promises")).mkdtemp(path.join(os.tmpdir(), "pin-"));
const generated = [];

for (const pin of batch) {
  if (pin.title.length > 100) throw new Error(`${pin.slug}: title is ${pin.title.length} chars (max 100)`);
  if (pin.description.length > 500) throw new Error(`${pin.slug}: description is ${pin.description.length} chars (max 500)`);

  let bg = '<div class="bg-deco"></div>';
  if (pin.background_image_url) {
    if (await backgroundOk(pin.background_image_url)) {
      bg = `<img class="bg-photo" src="${escapeHtml(pin.background_image_url)}" alt="">` +
        `<div class="bg-overlay"></div>`;
    } else {
      console.warn(`WARN ${pin.slug}: background_image_url did not return a live image — using typographic design.`);
    }
  }
  // Supporting line: first sentence of the description, kept short for the image.
  const support = pin.description.split(". ")[0] + ".";
  const html = template
    .replace("__BG__", bg)
    .replace("__TITLE__", escapeHtml(pin.title))
    .replace("__SUPPORT__", escapeHtml(support))
    .replace("__KEYWORD__", escapeHtml(pin.keyword))
    .replace("__TYPE__", escapeHtml(pin.type));

  const htmlFile = path.join(tmpDir, `${pin.slug}.html`);
  const pngFile = path.join(outDir, `${pin.slug}.png`);
  await writeFile(htmlFile, html);
  let rendered = false;
  if (chromium) {
    try {
      await run(chromium, [
        "--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
        "--force-device-scale-factor=1", "--window-size=1000,1500",
        `--screenshot=${pngFile}`, `file://${htmlFile}`,
      ]);
      rendered = true;
    } catch (e) {
      // The sandboxed Chromium in this VM refuses direct startup
      // ("Hatch WebGL domain policy is required"); fall back to Pillow.
      console.warn(`WARN ${pin.slug}: Chromium failed (${String(e.message).split("\n")[0]}) — using Pillow fallback.`);
    }
  }
  if (!rendered) {
    const dataFile = path.join(tmpDir, `${pin.slug}.json`);
    await writeFile(dataFile, JSON.stringify({ title: pin.title, support, keyword: pin.keyword, type: pin.type }));
    await run("python3", [path.join(root, "scripts", "render-pin.py"), "--data", dataFile, "--out", pngFile]);
  }
  const bytes = await checkPng(pngFile);
  generated.push({
    ...pin,
    image_file: `public/pins/${pin.slug}.png`,
    image_url: `${SITE}/pins/${pin.slug}.png`,
    generated_at: new Date().toISOString(),
  });
  console.log(`Generated ${pin.slug}.png (${bytes} bytes, 1000x1500)`);
}

await writeFile(generatedPath, JSON.stringify({ generated_at: new Date().toISOString(), pins: generated }, null, 2));
console.log(`\nDone: ${generated.length} pin(s) generated. Metadata: pipeline/pins-generated.json`);
console.log("Next: deploy (npm run build + Cloudflare Pages) so the image URLs are live, then post with: node scripts/post-pins.mjs");
