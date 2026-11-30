/**
 * Write legacy multi-page HTML stubs that redirect into the Jump HUB SPA.
 * Relative targets keep working for both / and /Webpage/ deploys.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(root, "..");

const REDIRECTS = [
  { file: "maps.html", to: "network?tab=maps", label: "Network · Maps" },
  { file: "ranks.html", to: "network?tab=ranks", label: "Network · Ranks" },
  { file: "servers.html", to: "network?tab=servers", label: "Network · Servers" },
  { file: "records.html", to: "network", label: "Network" },
  { file: "encyclopedia.html", to: "learn", label: "Learn" },
  { file: "links.html", to: "resources", label: "Resources" },
];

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

for (const entry of REDIRECTS) {
  const html = stub(entry);
  for (const dir of [repo, path.join(repo, "public")]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, entry.file), html, "utf8");
  }
}

console.log(`Wrote ${REDIRECTS.length} legacy redirects to repo root and public/.`);
