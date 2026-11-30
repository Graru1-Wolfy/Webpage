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
  { file: "maps.html", to: "maps", label: "Maps" },
  { file: "ranks.html", to: "servers?tab=ranks", label: "Servers · Ranks" },
  { file: "servers.html", to: "servers", label: "Servers" },
  { file: "records.html", to: "servers", label: "Servers" },
  { file: "encyclopedia.html", to: "learn#paths", label: "Learn" },
  { file: "links.html", to: "learn#resources", label: "Learn · Resources" },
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
