/**
 * Write legacy multi-page HTML stubs that redirect into the Jump HUB SPA.
 *
 * Do NOT emit maps.html / servers.html / ranks.html / records.html into public/:
 * GitHub Pages would serve those stubs for /maps and /servers and break SPA reload.
 * Those paths rely on dist/404.html (= index.html) instead.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(root, "..");
const publicDir = path.join(repo, "public");

/** Only non-SPA legacy filenames — SPA routes must not have public/*.html shadows. */
const REDIRECTS = [
  { file: "encyclopedia.html", to: "./", label: "Jump HUB" },
  { file: "links.html", to: "./", label: "Jump HUB" },
];

/** Remove stale SPA-shadowing stubs from previous builds. */
const REMOVE_FROM_PUBLIC = ["maps.html", "servers.html", "ranks.html", "records.html"];

function stub({ to, label }) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="refresh" content="0;url=${to}" />
    <title>Redirecting · Jump HUB</title>
    <script>
      location.replace(new URL(${JSON.stringify(to)}, location.href).href);
    </script>
  </head>
  <body>
    <p>This page moved to <a href="${to}">${label}</a>.</p>
  </body>
</html>
`;
}

for (const name of REMOVE_FROM_PUBLIC) {
  const target = path.join(publicDir, name);
  if (fs.existsSync(target)) fs.unlinkSync(target);
}

fs.mkdirSync(publicDir, { recursive: true });
for (const entry of REDIRECTS) {
  fs.writeFileSync(path.join(publicDir, entry.file), stub(entry), "utf8");
}

console.log(
  `Wrote ${REDIRECTS.length} legacy redirects under public/; removed SPA-shadowing stubs: ${REMOVE_FROM_PUBLIC.join(", ")}.`,
);
