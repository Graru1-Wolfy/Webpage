import { TempusPanel } from "./TempusPanel";

/** Live Tempus servers + ranks (Maps is a top-level route). */
export function ServersPage() {
  return (
    <div>
      <header className="page-head">
        <h1>Servers</h1>
        <p>Live Tempus servers and leaderboards.</p>
      </header>
      <TempusPanel hideMapsTab />
    </div>
  );
}
