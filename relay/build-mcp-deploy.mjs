import fs from "node:fs";

const code = fs.readFileSync(new URL("./worker.mjs", import.meta.url), "utf8");
const out = `async () => {
  const code = ${JSON.stringify(code)};
  const metadata = { main_module: "worker.mjs", compatibility_date: "2026-11-15" };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("worker.mjs", new Blob([code], { type: "application/javascript+module" }), "worker.mjs");
  return cloudflare.request({
    method: "PUT",
    path: "/accounts/51601f8a368baa3220513f3e049fcd43/workers/scripts/tf2-hub-plaza-relay",
    body: form
  });
}
`;
fs.writeFileSync(new URL("./mcp-deploy-body.mjs", import.meta.url), out);
console.log("wrote mcp-deploy-body.mjs", out.length);
