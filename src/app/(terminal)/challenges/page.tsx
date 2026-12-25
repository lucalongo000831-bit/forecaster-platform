import { CHALLENGE_PRIZES, prizesPromised } from "@/lib/commercial";
export const metadata = { title: "Challenges · Friday" };

const card = { padding: 20, borderRadius: 20, background: "linear-gradient(150deg, rgba(15,42,92,.7), rgba(4,18,46,.75))", border: "1px solid rgba(125,211,252,.25)", backdropFilter: "blur(16px)" } as const;
const PERIODS = [
  { name: "Daily", cadence: "Every trading day", detail: "Best paper-portfolio return of the session wins the day." },
  { name: "Weekly", cadence: "Monday to Friday", detail: "Five sessions, one winner. Consistency beats one lucky trade." },
  { name: "Monthly", cadence: "Calendar month", detail: "The long game: risk-adjusted return decides the monthly champion." },
] as const;

export default function ChallengesPage() {
  return (
    <div className="container-shell page-stack">
      <header>
        <span className="page-kicker">Friday Challenges</span>
        <h1 className="page-title">Compete. Learn. Climb.</h1>
        <p className="muted mt-3">Paper-trading challenges against other Friday members — daily, weekly and monthly leaderboards. No real money is traded in challenges.</p>
      </header>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 16 }}>
        {PERIODS.map((p) => (
          <article key={p.name} style={card}>
            <span className="page-kicker">{p.cadence}</span>
            <h2 style={{ color: "#eaf6ff", margin: "6px 0" }}>{p.name} leaderboard</h2>
            <p style={{ color: "#a9c6e8" }}>{p.detail}</p>
            <p style={{ color: "#7dd3fc" }}>Season opening soon — the first ranked table will appear here once entries open.</p>
          </article>
        ))}
      </section>
      <section style={card}>
        <h2 style={{ color: "#eaf6ff", marginTop: 0 }}>Prizes</h2>
        <ul style={{ color: "#c7def5", lineHeight: 1.8, paddingLeft: 18 }}>
          {CHALLENGE_PRIZES.map((r) => <li key={r.period}><strong>{r.period}:</strong> {r.prize}</li>)}
        </ul>
        <p style={{ color: "#a9c6e8" }}>{prizesPromised() ? "Prize rules are approved and published for the current season." : "Prizes are proposed, not promised: they start only after Premium opens and written prize rules are approved. No entry fee, no cash prize, no guaranteed reward today."}</p>
      </section>
      <section style={card}>
        <h2 style={{ color: "#eaf6ff", marginTop: 0 }}>Achievements</h2>
        <p style={{ color: "#a9c6e8" }}>Original Friday badges for learning habits, not returns: first watchlist, first seasonality check, seven-day research streak, first challenge season completed, and risk journal kept for a full month. Badges are opt-in and can be hidden.</p>
      </section>
      <section style={card}>
        <h2 style={{ color: "#eaf6ff", marginTop: 0 }}>How it will work</h2>
        <ol style={{ color: "#c7def5", lineHeight: 1.7 }}>
          <li>Choose a public nickname (opt-in — your real name is never shown).</li>
          <li>Trade a virtual portfolio inside Friday; every fill is timestamped and auditable.</li>
          <li>Rankings update at each period close; ties break on lower drawdown.</li>
          <li>Prizes are still being defined and are not guaranteed — full rules will be published before the first season starts.</li>
        </ol>
        <p style={{ color: "#a9c6e8" }}>Challenges are for education and entertainment. Past challenge performance does not predict real-market results.</p>
      </section>
    </div>
  );
}
