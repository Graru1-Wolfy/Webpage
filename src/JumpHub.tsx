// Simple informational hub for jump players.
// This component lists tools, guides and resources related to rocket jumping.

export default function JumpHub() {
  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>Jump Hub</h1>
      <p>This page will host resources, tools and guides for rocket‑jumping enthusiasts.</p>
      <section>
        <h2>Guides</h2>
        <ul>
          <li><a href="https://en.wikipedia.org/wiki/Rocket_jumping" target="_blank">Rocket Jump Basics (Wikipedia)</a></li>
          <li><a href="https://www.teamfortress.com/rocketjump" target="_blank">Team Fortress Rocket Jump Guide</a></li>
        </ul>
      </section>
      <section>
        <h2>Tools</h2>
        <ul>
          <li><a href="https://github.com/valvesoftware/tf2" target="_blank">TF2 Source Code (for modding)</a></li>
          <li><a href="https://www.valvesoftware.com/vr" target="_blank">Valve VR Toolkit</a></li>
        </ul>
      </section>
    </div>
  )
}