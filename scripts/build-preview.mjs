// Builds a GitHub Pages preview of the site into docs/.
//
// The site uses root-absolute links (/styles.css, /surf-schools/...). On a
// project Pages URL (https://<user>.github.io/<repo>/) those would point at the
// wrong place, so this copies the site and prefixes them with the repo path.
// The live site files are never modified.
//
// Usage: node scripts/build-preview.mjs [base-path]   (default: /surfbooker)
//   Set PREVIEW_OUT=/some/dir to write somewhere other than docs/.
//   Set SKIP_BUILD=1 to skip regenerating pages with build-site.mjs first.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const rootDir = process.cwd();
const outDir = process.env.PREVIEW_OUT ? resolve(process.env.PREVIEW_OUT) : join(rootDir, "docs");
const base = "/" + (process.argv[2] || "/surfbooker").replace(/^\/+|\/+$/g, "");

const skip = new Set([".git", ".github", "node_modules", "docs", "scripts", "netlify"]);
const textTypes = new Set([".html", ".js", ".css", ".xml", ".txt"]);

const rootPaths = [
  "surf-schools", "surf-lessons", "accommodation", "contact", "list-your-surf-school",
  "claim-or-update-a-listing", "terms", "privacy", "styles.css", "google-ratings.js",
  "favicon", "apple-touch-icon", "Logo", "robots.txt", "sitemap.xml", ".netlify"
].map((p) => p.replace(/[.]/g, "\\."));

// Attribute values and quoted JS strings that start with a known root path,
// plus the bare "/" form posts and home links.
const attrRoot = new RegExp(`\\b(href|src|action)=(["'])/(?!/)`, "g");
const quotedRoot = new RegExp(`(["'\`])/(${rootPaths.join("|")})`, "g");
const quotedHome = /(fetch\()(["'])\/(["'])/g;

if (!process.env.SKIP_BUILD) {
  execFileSync(process.execPath, [join("scripts", "build-site.mjs")], { stdio: "inherit" });
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(rootDir)) {
  if (skip.has(name)) continue;
  cpSync(join(rootDir, name), join(outDir, name), { recursive: true });
}

let rewritten = 0;
for (const file of walk(outDir)) {
  if (!textTypes.has(extname(file).toLowerCase())) continue;
  let text = readFileSync(file, "utf8");
  const before = text;
  text = text
    .replace(attrRoot, `$1=$2${base}/`)
    .replace(quotedRoot, `$1${base}/$2`)
    .replace(quotedHome, `$1$2${base}/$3`);
  if (extname(file) === ".html") {
    // A preview should never compete with the real site in search results.
    text = text.replace(/<meta name="robots" content="[^"]*">/i, '<meta name="robots" content="noindex,nofollow">');
  }
  if (text !== before) {
    writeFileSync(file, text);
    rewritten += 1;
  }
}

writeFileSync(join(outDir, ".nojekyll"), "");
writeFileSync(join(outDir, "robots.txt"), "User-agent: *\nDisallow: /\n");
console.log(`Preview written to docs/ with base ${base} (${rewritten} files rewritten).`);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
