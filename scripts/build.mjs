// Build script — Node standard library only, no dependencies.
// Copies public/ -> dist/ and runs safety checks:
//   1. No placeholder Amazon links (amazon.com/dp/contoh*) anywhere in dist/.
//   2. Every internal link (href="/..." or href="*.html") resolves to a file in dist/.
//   3. Every page links the disclosure page (affiliate honesty check).
// Usage: node scripts/build.mjs   (or: npm run build)
import { cp, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, "public");
const out = path.join(root, "dist");

const PLACEHOLDER = /amazon\.com\/dp\/contoh/i;
const failures = [];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walk(p)));
    else files.push(p);
  }
  return files;
}

await cp(src, out, { recursive: true, force: true });
const files = await walk(out);
const htmlFiles = files.filter((f) => f.endsWith(".html"));

for (const f of files) {
  const text = await readFile(f, "utf8").catch(() => "");
  if (PLACEHOLDER.test(text)) {
    failures.push(`${path.relative(root, f)}: placeholder Amazon link (contoh*) found — remove it before deploying.`);
  }
}

for (const f of htmlFiles) {
  const text = await readFile(f, "utf8");
  const rel = path.relative(root, f);
  if (!text.includes("/disclosure.html")) {
    failures.push(`${rel}: missing link to /disclosure.html`);
  }
  const hrefs = [...text.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]);
  for (const href of hrefs) {
    if (href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("#")) continue;
    const target = href.startsWith("/")
      ? path.join(out, href)
      : path.join(path.dirname(f), href);
    const candidates = [target, path.join(target, "index.html")];
    let ok = false;
    for (const c of candidates) {
      try {
        const s = await stat(c);
        if (s.isFile()) ok = true;
      } catch { /* not found */ }
    }
    if (!ok) failures.push(`${rel}: broken internal link -> ${href}`);
  }
}

console.log(`Built ${htmlFiles.length} HTML pages into dist/.`);
if (failures.length > 0) {
  console.error("\nBUILD FAILED:");
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
console.log("Checks passed: no placeholder Amazon links, all internal links resolve, disclosure linked everywhere.");
