import { Link } from "react-router-dom";

const TOOLS = [
  {
    name: "Fancy BCheck",
    meta: "Live · Rocket",
    blurb: "Upstream bounce checker. Jump HUB Bounce uses the same LIS height idea.",
    href: "https://bjorn-martinsson.github.io/Fancy-BCheck/index.html",
    accent: "sol",
  },
  {
    name: "TF2Simulator",
    meta: "GitHub · Rocket",
    blurb: "Python soldier simulation for C-taps, bounces, and research setups.",
    href: "https://github.com/bjorn-martinsson/TF2Simulator",
    accent: "sol",
  },
  {
    name: "Tempus Network",
    meta: "Live · Rocket · Demo",
    blurb: "Official Tempus — maps, ranks, servers, profiles.",
    href: "https://tempus2.xyz/",
    accent: "demo",
  },
  {
    name: "Jump Academy",
    meta: "Teaching · All",
    blurb: "Teaching servers, JA2, JumpBOT. Also under Network → Jump Academy.",
    href: "https://jumpacademy.tf/",
    accent: "overall",
  },
  {
    name: "Jump Fortress",
    meta: "Compete · Discord",
    blurb: "Tournaments and Play-Offs. Also under Network → Jump Fortress.",
    href: "https://discord.gg/jumpfortress",
    accent: "overall",
  },
  {
    name: "jump.tf forum",
    meta: "Community · All",
    blurb: "Guides, mapping talk, and long-running threads.",
    href: "https://jump.tf/forum/index.php",
    accent: "overall",
  },
];

export function CommunityPage() {
  return (
    <div className="surface-airy">
      <header className="page-head">
        <h1>Community</h1>
        <p>
          External tools Jump HUB leans on.{" "}
          <Link to="/network?net=academy">Academy servers</Link> ·{" "}
          <Link to="/network?net=jumpfortress">Jump Fortress events</Link>.
        </p>
      </header>
      <div className="card-grid">
        {TOOLS.map((t) => (
          <a
            key={t.name}
            className={`resource-card accent-${t.accent}`}
            href={t.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="muted" style={{ fontSize: "0.78rem" }}>
              {t.meta}
            </span>
            <strong style={{ display: "block", margin: "0.25rem 0" }}>{t.name}</strong>
            <span className="muted" style={{ fontSize: "0.88rem" }}>
              {t.blurb}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
