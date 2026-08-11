import { confirmClearLocalData } from "../../lib/storage.js";

export function PrivacyPage() {
  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Privacy</h1>
        <p>Jump HUB is client-side. Profile, tags, bounce prefs, challenges, and CFG files stay in this browser.</p>
      </header>
      <div className="panel">
        <p>
          Third parties may be contacted from your browser: Tempus, Tempus Plaza, Jump Academy links,
          Fancy BCheck CDN (LIS shards), YouTube embeds, and optional CORS proxies documented in{" "}
          <code>PRIVACY.md</code> / <code>THIRD_PARTY.md</code>.
        </p>
        <p className="muted">
          Unofficial community toolkit — not affiliated with Valve, Tempus, Jump Academy, or Jump
          Fortress.
        </p>
        <button type="button" className="btn" onClick={() => confirmClearLocalData()}>
          Clear local Jump HUB data
        </button>
      </div>
    </div>
  );
}
