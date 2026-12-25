import { checkoutOpen, INDEPENDENCE_STATEMENT, PLANS } from "@/lib/commercial";
export const metadata = { title: "Plans · Friday" };

const card = { padding: 24, borderRadius: 22, background: "linear-gradient(150deg, rgba(15,42,92,.7), rgba(4,18,46,.75))", border: "1px solid rgba(125,211,252,.25)", backdropFilter: "blur(16px)" } as const;


export default function PlansPage() {
  return (
    <div className="container-shell page-stack">
      <header>
        <span className="page-kicker">Friday Plans</span>
        <h1 className="page-title">Simple plans, no surprises</h1>
        <p className="muted mt-3">Friday is free while Premium is being prepared. No card is requested today, and no return is ever promised.</p>
      </header>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16 }}>
        {PLANS.map((p) => (
          <article key={p.name} style={card}>
            <span className="page-kicker">{p.name}</span>
            <h2 style={{ color: "#eaf6ff", fontSize: 34, margin: "8px 0" }}>{p.priceLabel}</h2><p style={{ color: "#7dd3fc", margin: "0 0 8px" }}>{p.cadence}</p>
            <ul style={{ color: "#c7def5", lineHeight: 1.8, paddingLeft: 18 }}>
              {p.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </article>
        ))}
      </section>
      <section style={card}>
        <h2 style={{ color: "#eaf6ff", marginTop: 0 }}>Availability, declared up front</h2>
        <ul style={{ color: "#c7def5", lineHeight: 1.8, paddingLeft: 18 }}>
          <li>Free today: dashboard, globe, core screeners, rankings, sector map, seasonality, momentum, newsroom and daily challenges.</li>
          <li>Premium later: deeper Technical workspace, saved configurations, alerts, weekly/monthly challenge seasons and AI/MCP access when ready.</li>
          <li>Locked features will be gated on the server — locked data is never sent to the browser behind a blur.</li>
          <li>Any trial will state duration, renewal and cancellation before signup. Marketing consent is separate and opt-in, never pre-ticked.</li>
        </ul>
      </section>
      <p className="muted">{checkoutOpen() ? "Premium checkout is open." : "Premium is not on sale yet: checkout opens only after a written market-data display licence and counsel-approved terms are in place. The €19.99 price is a proposal, not a charge."} Billing terms and cancellation policy will be published here before any paid plan opens. Market data may be delayed; Friday is an information tool, not financial advice.</p>
    <p className="muted">{INDEPENDENCE_STATEMENT}</p></div>
  );
}
