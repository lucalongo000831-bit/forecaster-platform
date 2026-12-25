import Link from "next/link";

export const metadata = { title: "AI & MCP · Friday" };

export default function McpPage() {
  return <main className="container-shell page-stack">
    <header><p className="page-kicker">Friday AI</p><h1 className="page-title">Connect your own AI, soon.</h1>
    <p className="muted mt-3">Friday is preparing an MCP server so external AI clients can query Friday modules with your permission. It is not open yet: no endpoint, token or paid access is being sold today.</p></header>
    <section className="grid gap-4 md:grid-cols-3">
      {[["Permission first","OAuth-style authorization, revocable access and per-plan limits before any client connects."],
        ["Friday methods only","Seasonality, momentum, screeners and filings views computed by Friday, with source and freshness attached."],
        ["No silent redistribution","Provider licences decide what can leave Friday; delayed or restricted data will be labelled or withheld server-side."]]
        .map(([title, detail]) => <article className="card p-5" key={title}><h2 className="font-bold">{title}</h2><p className="muted mt-2">{detail}</p></article>)}
    </section>
    <p className="muted">Availability will be announced in the <Link className="table-action" href="/changelog">Changelog</Link> and on <Link className="table-action" href="/plans">Plans</Link> before launch.</p>
  </main>;
}
