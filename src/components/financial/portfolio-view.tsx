"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Landmark, Plus, Upload, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseTradeRepublicCsv, type TradeRepublicParseResult } from "@/engines/portfolio/trade-republic-csv";
import { formatCurrency, formatNumber, formatPercent } from "@/lib";
import { CompanyLogo } from "./company-logo";
import styles from "./portfolio.module.css";
import type { AccountPortfolio, AccountPortfolioPosition, PortfolioGroup } from "@/types";

type Envelope<T> = { data?: T; error?: { message?: string } };
const GROUP_LABEL: Record<PortfolioGroup, string> = { STOCK: "Azioni", ETF: "ETF e fondi", DERIVATIVE: "Derivati", CRYPTO: "Crypto", OTHER: "Altro" };
const GROUP_ORDER: PortfolioGroup[] = ["DERIVATIVE", "STOCK", "ETF", "CRYPTO", "OTHER"];
const GROUP_COLOR: Record<PortfolioGroup, string> = { DERIVATIVE: "#c084fc", STOCK: "#35d3f4", ETF: "#fbbf24", CRYPTO: "#34d399", OTHER: "#94a3b8" };
const TX_LABEL: Record<string, string> = { BUY: "Acquisto", SELL: "Vendita", DEPOSIT: "Versamento", WITHDRAWAL: "Prelievo", DIVIDEND: "Dividendo", FEE: "Commissione", SPLIT: "Split", INTEREST: "Interessi", TRANSFER_IN: "Trasferimento in entrata", TRANSFER_OUT: "Trasferimento in uscita", CARD: "Pagamento carta", TAX: "Imposte", OTHER: "Movimento" };
const RANGES = [{ label: "1M", days: 31 }, { label: "3M", days: 92 }, { label: "6M", days: 183 }, { label: "1A", days: 366 }, { label: "Tutto", days: Infinity }] as const;
const ACTIVITY_FILTERS = [
  { label: "Tutti", kinds: null },
  { label: "Acquisti", kinds: ["BUY"] },
  { label: "Vendite", kinds: ["SELL"] },
  { label: "Versamenti", kinds: ["DEPOSIT", "TRANSFER_IN", "TRANSFER_OUT", "WITHDRAWAL"] },
  { label: "Carta", kinds: ["CARD"] },
  { label: "Interessi", kinds: ["INTEREST", "DIVIDEND"] },
  { label: "Altro", kinds: ["FEE", "TAX", "SPLIT", "OTHER"] },
] as const;
const dateFmt = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "short", year: "numeric" });

function leverageBadge(position: AccountPortfolioPosition) {
  const match = position.name.match(/leva\s*(-?\d+(?:[.,]\d+)?)/i) ?? position.symbol.match(/(LONG|SHORT)-(\d+)X/i);
  if (!match) return null;
  const value = match[2] ? `${match[1].toUpperCase() === "SHORT" ? "-" : ""}${match[2]}` : match[1];
  return `Leva ${value}x`;
}

function PerformanceChart({ series }: { series: { label: string; value: number }[] }) {
  if (series.length < 2) return <div className={styles.empty}>Il grafico appare con la prima posizione.</div>;
  const values = series.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = series.map((point, index) => {
    const x = series.length === 1 ? 50 : (index / (series.length - 1)) * 100;
    const y = 88 - ((point.value - min) / span) * 62;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const up = values[values.length - 1] >= values[0];
  const stroke = up ? "#2ee6a8" : "#ff6b81";
  return (
    <svg className={styles.chart} viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
      aria-label={`Andamento portafoglio dal ${series[0].label} al ${series[series.length - 1].label}`}>
      <polygon points={`0,100 ${points.join(" ")} 100,100`} fill={up ? "rgba(46,230,168,.18)" : "rgba(255,107,129,.16)"} />
      <polyline points={points.join(" ")} fill="none" stroke={stroke} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PortfolioView() {
  const [portfolios, setPortfolios] = useState<AccountPortfolio[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(false);
  const [importResult, setImportResult] = useState("");
  const [csvPreview, setCsvPreview] = useState<{ file: File; parsed: TradeRepublicParseResult } | null>(null);
  const [tab, setTab] = useState<"positions" | "activity">("positions");
  const [range, setRange] = useState<(typeof RANGES)[number]["label"]>("Tutto");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"value" | "name" | "pnl">("value");
  const [activityFilter, setActivityFilter] = useState<(typeof ACTIVITY_FILTERS)[number]["label"]>("Tutti");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!modal) return; const close = (event: KeyboardEvent) => { if (event.key === "Escape") setModal(false); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [modal]);
  const load = useCallback(async () => {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/portfolios", { cache: "no-store" });
      const body = await response.json() as Envelope<AccountPortfolio[]>;
      if (!response.ok) throw new Error(body.error?.message ?? "Portafoglio non disponibile");
      setPortfolios(body.data ?? []);
      setSelectedId((value) => value || body.data?.[0]?.id || "");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Portafoglio non disponibile"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const current = portfolios.find((item) => item.id === selectedId) ?? portfolios[0];

  async function createPortfolio() {
    const name = window.prompt("Nome del portafoglio"); if (!name) return;
    const response = await fetch("/api/account/portfolios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, baseCurrency: "EUR" }) });
    const body = await response.json() as Envelope<{ id: string }>;
    if (!response.ok) setMessage(body.error?.message ?? "Creazione non riuscita");
    else { await load(); setSelectedId(body.data?.id ?? ""); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!current) return;
    setBusy(true); setMessage("");
    const data = new FormData(event.currentTarget);
    const type = String(data.get("type")); const symbol = String(data.get("symbol") || "").toUpperCase();
    const payload = { type, symbol: ["DEPOSIT", "WITHDRAWAL", "FEE"].includes(type) ? null : symbol, name: symbol || undefined, instrumentType: "EQUITY", executedAt: new Date(String(data.get("executedAt"))).toISOString(), quantity: data.get("quantity") ? Number(data.get("quantity")) : null, price: data.get("price") ? Number(data.get("price")) : null, fees: Number(data.get("fees") || 0), currency: String(data.get("currency") || current.baseCurrency), notes: null };
    try {
      const response = await fetch(`/api/account/portfolios/${current.id}/transactions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json() as Envelope<unknown>;
      if (!response.ok) throw new Error(body.error?.message ?? "Transazione non salvata");
      setModal(false); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Transazione non salvata"); }
    finally { setBusy(false); }
  }

  async function onCsvChosen(file: File) {
    setMessage(""); setImportResult("");
    try {
      const parsed = parseTradeRepublicCsv(await file.text());
      setCsvPreview({ file, parsed });
    } catch (error) { setMessage(error instanceof Error ? error.message : "CSV non valido"); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }

  async function importTradeRepublic(file: File) {
    setBusy(true); setMessage(""); setImportResult("");
    try {
      let target = current;
      if (!target) {
        const created = await fetch("/api/account/portfolios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Trade Republic", baseCurrency: "EUR" }) });
        const createdBody = await created.json() as Envelope<{ id: string; name: string; baseCurrency: string }>;
        if (!created.ok || !createdBody.data) throw new Error(createdBody.error?.message ?? "Creazione portafoglio non riuscita");
        target = { id: createdBody.data.id, name: createdBody.data.name, baseCurrency: createdBody.data.baseCurrency } as AccountPortfolio;
      }
      const response = await fetch(`/api/account/portfolios/${target.id}/import/trade-republic`, { method: "POST", headers: { "Content-Type": "text/csv" }, body: await file.text() });
      const body = await response.json() as Envelope<{ imported: number; duplicates: number; skipped: number }>;
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? "Import non riuscito");
      setImportResult(`Import completato: ${body.data.imported} nuovi movimenti, ${body.data.duplicates} duplicati saltati${body.data.skipped ? `, ${body.data.skipped} righe non supportate` : ""}. Posizioni, liquidità e totali aggiornati.`);
      setSelectedId(target.id);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Import non riuscito"); }
    finally { setBusy(false); }
  }

  const cur = current?.baseCurrency ?? "EUR";
  const money = (value: number | null | undefined, digits = 2) => value === null || value === undefined ? "—" : formatCurrency(value, cur, digits);
  const signed = (value: number) => `${value >= 0 ? "+" : "−"}${money(Math.abs(value))}`;
  const pnl = current?.unrealizedPnl ?? null;

  const visiblePositions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = (current?.positions ?? []).filter((position) =>
      !needle || position.name.toLowerCase().includes(needle) || position.symbol.toLowerCase().includes(needle));
    return [...filtered].sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name)
        : sort === "pnl" ? (b.unrealizedPnl ?? -Infinity) - (a.unrealizedPnl ?? -Infinity)
          : (b.marketValue ?? b.costBasis) - (a.marketValue ?? a.costBasis));
  }, [current, query, sort]);

  const groups = useMemo(() => GROUP_ORDER.map((group) => ({
    group,
    positions: visiblePositions.filter((position) => position.group === group),
  })).filter((entry) => entry.positions.length), [visiblePositions]);

  const allocation = useMemo(() => {
    if (!current) return [];
    const byGroup = GROUP_ORDER.map((group) => {
      const positions = current.positions.filter((position) => position.group === group);
      return {
        key: group as string,
        label: GROUP_LABEL[group],
        color: GROUP_COLOR[group],
        count: positions.length,
        value: positions.reduce((sum, position) => sum + (position.marketValue ?? position.costBasis), 0),
      };
    }).filter((entry) => entry.count > 0);
    if (current.cash !== null && current.cash > 0) {
      byGroup.push({ key: "CASH", label: "Liquidità", color: "#64748b", count: 0, value: current.cash });
    }
    const total = byGroup.reduce((sum, entry) => sum + entry.value, 0);
    return byGroup
      .map((entry) => ({ ...entry, share: total > 0 ? (entry.value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [current]);

  const chartSeries = useMemo(() => {
    const series = current?.series ?? [];
    const days = RANGES.find((entry) => entry.label === range)?.days ?? Infinity;
    if (!Number.isFinite(days) || series.length < 2) return series;
    const last = new Date(series[series.length - 1].label).getTime();
    const filtered = series.filter((point) => last - new Date(point.label).getTime() <= days * 86_400_000);
    return filtered.length > 1 ? filtered : series.slice(-2);
  }, [current, range]);

  const activity = useMemo(() => {
    const kinds = ACTIVITY_FILTERS.find((entry) => entry.label === activityFilter)?.kinds;
    return (current?.transactions ?? []).filter((tx) => !kinds || kinds.includes((tx.kind ?? tx.type) as never));
  }, [current, activityFilter]);

  const previewCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of csvPreview?.parsed.rows ?? []) counts.set(row.kind, (counts.get(row.kind) ?? 0) + 1);
    return [...counts.entries()];
  }, [csvPreview]);

  return <div className="container-shell page-stack">
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div>
          <span className={styles.kicker}>Friday Terminal · Portafoglio</span>
          <h1 className={styles.title}>{current?.name ?? "Trade Republic"}</h1>
          <p className={styles.sub}>
            {current
              ? "Saldo, posizioni e attività dal CSV ufficiale. Andamenti, allocazione e totali riconciliati dai movimenti."
              : "Importa il CSV ufficiale Trade Republic: posizioni, liquidità e andamento si ricostruiscono da soli."}
          </p>
        </div>
        <div className={styles.actions}>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void onCsvChosen(file); }} />
          <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={17} />Importa CSV Trade Republic</button>
          <button className={styles.btn} onClick={() => void createPortfolio()}><Plus size={17} />Nuovo</button>
          <button className={styles.btn} disabled={!current} onClick={() => setModal(true)}>Movimento</button>
        </div>
      </header>

      {portfolios.length > 1 && <div className={styles.selector}>{portfolios.map((item) =>
        <button key={item.id} className={`${styles.btn} ${item.id === current?.id ? styles.btnPrimary : ""}`} onClick={() => setSelectedId(item.id)}>{item.name}</button>)}
      </div>}

      {message && <div className={styles.warn}><strong>Portafoglio non disponibile.</strong> {message}
        {message.toLowerCase().includes("autentic") && <> <Link href="/login" className={styles.pos}>Accedi</Link></>}
      </div>}
      {importResult && <div className={styles.notice}><strong>Trade Republic.</strong> {importResult}</div>}
      {current?.warnings.map((warning) => <div className={styles.warn} key={warning}>{warning}</div>)}

      {csvPreview && <section className={styles.card} style={{ marginTop: 18 }}>
        <h2>Anteprima import CSV</h2>
        <p className={styles.sub}>{csvPreview.file.name} · {csvPreview.parsed.rows.length} movimenti riconosciuti su {csvPreview.parsed.totalLines} righe
          {previewCounts.length ? ` · ${previewCounts.map(([type, count]) => `${TX_LABEL[type] ?? type} ${count}`).join(" · ")}` : ""}
          {csvPreview.parsed.skipped.length ? ` · ${csvPreview.parsed.skipped.length} righe saltate (${csvPreview.parsed.skipped[0].reason})` : ""}.
          I duplicati vengono saltati; nulla è ancora importato.</p>
        <div style={{ overflowX: "auto" }}><table className={styles.previewTable}>
          <thead><tr><th>Data</th><th>Tipo</th><th>Strumento</th><th>Quantità</th><th>Prezzo</th><th>Importo</th></tr></thead>
          <tbody>{csvPreview.parsed.rows.slice(0, 8).map((row) => <tr key={row.externalId}>
            <td>{dateFmt.format(new Date(row.executedAt))}</td><td>{TX_LABEL[row.kind] ?? row.type}</td>
            <td>{row.name ?? row.symbol ?? "Liquidità"}</td>
            <td>{row.quantity === null ? "—" : formatNumber(row.quantity)}</td>
            <td>{row.price === null ? "—" : formatCurrency(row.price, row.currency)}</td>
            <td>{row.amount === null ? "—" : formatCurrency(row.amount, row.currency)}</td>
          </tr>)}</tbody>
        </table></div>
        {csvPreview.parsed.rows.length > 8 && <p className={styles.sub} style={{ marginTop: 8 }}>…e altri {csvPreview.parsed.rows.length - 8} movimenti.</p>}
        <div className="mt-4 flex gap-2">
          <button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || !csvPreview.parsed.rows.length} onClick={() => { const file = csvPreview.file; setCsvPreview(null); void importTradeRepublic(file); }}>Conferma import</button>
          <button className={styles.btn} onClick={() => setCsvPreview(null)}>Annulla</button>
        </div>
      </section>}

      {current ? <>
        <section className={styles.hero}>
          <article className={styles.card}>
            <div className={styles.balanceLabel}>
              Saldo totale{current.valuationPartial ? " (a costo, valutazione parziale)" : ""}
            </div>
            <div className={styles.balance}>{money(current.totalValue)}</div>
            <div className={styles.pnlRow}>
              <span className={current.realizedPnl >= 0 ? styles.pos : styles.neg}>
                {current.realizedPnl >= 0 ? "↗" : "↘"} {signed(current.realizedPnl)} realizzato
              </span>
              {pnl !== null
                ? <span className={pnl >= 0 ? styles.pos : styles.neg}>
                    {signed(pnl)}{current.unrealizedPnlPercent !== null ? ` (${formatPercent(current.unrealizedPnlPercent, true)})` : ""} non realizzato
                  </span>
                : <span className={styles.muted}>— oggi</span>}
            </div>
            <div className={styles.rangeRow} role="tablist" aria-label="Intervallo andamento">
              {RANGES.map((entry) => <button key={entry.label} role="tab" aria-selected={range === entry.label}
                className={`${styles.rangeBtn} ${range === entry.label ? styles.rangeBtnActive : ""}`}
                onClick={() => setRange(entry.label)}>{entry.label}</button>)}
            </div>
            <PerformanceChart series={chartSeries} />
            <div className={styles.updated}>
              {current.valuationPartial
                ? `Quotazioni live non disponibili per tutti i titoli (${current.valuedPositions}/${current.positions.length} valutate): saldo a costo dichiarato`
                : "Capitale investito nel tempo, chiusura sul valore totale di oggi"}
            </div>
          </article>

          <article className={styles.card}>
            <div className={styles.stats}>
              <div className={styles.stat}><div className={styles.statLabel}>Investimenti</div>
                <div className={styles.statValue}>{money(current.totalMarketValue ?? current.totalCostBasis)}</div></div>
              <div className={styles.stat}><div className={styles.statLabel}>Liquidità</div>
                <div className={styles.statValue}>{money(current.cash)}</div></div>
              <div className={styles.stat}><div className={styles.statLabel}>Realizzato</div>
                <div className={`${styles.statValue} ${current.realizedPnl >= 0 ? styles.pos : styles.neg}`}>{signed(current.realizedPnl)}</div></div>
              <div className={styles.stat}><div className={styles.statLabel}>Posizioni aperte</div>
                <div className={styles.statValue}>{current.positions.length}</div></div>
            </div>
            {allocation.length > 0 && <>
              <div className={styles.allocBar} role="img" aria-label="Allocazione portafoglio">
                {allocation.map((entry) => <div key={entry.key} className={styles.allocSeg}
                  style={{ width: `${entry.share}%`, background: entry.color }} />)}
              </div>
              <div className={styles.legend}>
                {allocation.map((entry) => <div className={styles.legendRow} key={entry.key}>
                  <span><span className={styles.dot} style={{ background: entry.color }} />{entry.label}</span>
                  <span>{entry.key === "CASH" ? money(entry.value) : `${entry.count} ${entry.count === 1 ? "posizione" : "posizioni"}`}</span>
                </div>)}
              </div>
            </>}
          </article>
        </section>

        <div className={styles.tabs}>
          <button className={`${styles.tab} ${tab === "positions" ? styles.tabActive : ""}`} onClick={() => setTab("positions")}>Posizioni</button>
          <button className={`${styles.tab} ${tab === "activity" ? styles.tabActive : ""}`} onClick={() => setTab("activity")}>Attività</button>
          {tab === "positions" && <div className={styles.toolbar}>
            <input className={styles.input} placeholder="Cerca posizione" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Cerca posizione" />
            <select className={styles.select} value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Ordina posizioni">
              <option value="value">Valore</option>
              <option value="pnl">P/L</option>
              <option value="name">Nome</option>
            </select>
          </div>}
        </div>

        {tab === "positions" ? <>
          {groups.map(({ group, positions }) => <section key={group}>
            <div className={styles.groupTitle}>
              <h3>{GROUP_LABEL[group]}</h3>
              <span className={styles.muted}>{money(positions.reduce((sum, position) => sum + (position.marketValue ?? position.costBasis), 0))}</span>
            </div>
            <div className={styles.rows}>
              {positions.map((position) => {
                const badge = leverageBadge(position);
                const gain = (position.unrealizedPnl ?? 0) >= 0;
                return <article className={styles.row} key={position.instrumentId}>
                  <CompanyLogo symbol={position.symbol} name={position.name}
                    className={`${styles.avatar} ${group === "DERIVATIVE" ? styles.avatarDeriv : group === "ETF" ? styles.avatarFund : ""}`} />
                  <div>
                    <div className={styles.name}>{position.name}
                      {badge && <span className={styles.badge}>{badge}</span>}
                      {position.currentPrice === null && <span className={styles.badge}>prezzo non live</span>}
                      {position.priceSource === "snapshot" && <span className={styles.badge}>snapshot</span>}
                    </div>
                    <div className={styles.meta}>{position.symbol} · {formatNumber(position.quantity)} pz · medio {formatCurrency(position.averagePrice, position.currency ?? cur)}
                      {position.currentPrice !== null ? ` · ora ${formatCurrency(position.currentPrice, position.currency ?? cur)}` : ""}</div>
                  </div>
                  <div className={`${styles.num} ${styles.hideMobile}`}>
                    <div className={styles.numMain}>—</div>
                    <div className={styles.numSub}>— oggi</div>
                  </div>
                  <div className={styles.num}>
                    <div className={styles.numMain}>{money(position.marketValue ?? position.costBasis)}</div>
                    <div className={styles.numSub}>{position.allocation !== null ? `peso ${formatPercent(position.allocation, false)}` : "peso a costo"}</div>
                  </div>
                  <div className={`${styles.num} ${styles.hideMobile}`}>
                    <div className={`${styles.numMain} ${position.unrealizedPnl === null ? "" : gain ? styles.pos : styles.neg}`}>
                      {position.unrealizedPnl === null ? "—" : signed(position.unrealizedPnl)}
                    </div>
                    <div className={styles.numSub}>P/L {position.unrealizedPnlPercent === null ? "—" : formatPercent(position.unrealizedPnlPercent, true)}</div>
                  </div>
                </article>;
              })}
            </div>
          </section>)}
          {!visiblePositions.length && <div className={styles.empty}>
            {current.positions.length ? "Nessuna posizione per questa ricerca." : "Nessuna posizione: importa il CSV Trade Republic qui sopra."}
          </div>}

          <section>
            <div className={styles.groupTitle}><h3>Liquidità</h3><span className={styles.muted}>{money(current.cash)}</span></div>
            <div className={styles.rows}><article className={styles.row}>
              <span className={styles.avatar}><Wallet size={20} /></span>
              <div>
                <div className={styles.name}>Conto Trade Republic</div>
                <div className={styles.meta}>{current.cash === null
                  ? "Importa il CSV Trade Republic per vederla riconciliata dai movimenti."
                  : "Saldo riconciliato da versamenti, acquisti, vendite, interessi e carta."}</div>
              </div>
              <div className={`${styles.num} ${styles.hideMobile}`}><div className={styles.numMain}>—</div><div className={styles.numSub}>— oggi</div></div>
              <div className={styles.num}><div className={styles.numMain}>{money(current.cash)}</div><div className={styles.numSub}>disponibile</div></div>
              <div className={`${styles.num} ${styles.hideMobile}`}><div className={styles.numMain}>—</div><div className={styles.numSub}>P/L —</div></div>
            </article></div>
          </section>

          <div className={styles.notice}>
            Totali riconciliati: capitale investito {money(current.totalCostBasis)} · valore posizioni {money(current.totalMarketValue)}
            {current.totals ? ` · interessi e dividendi ${money(current.totals.interest + current.totals.dividends)} · commissioni e imposte ${money(-(current.totals.fees + current.totals.taxes))}` : ""}
            {" "}· saldo totale {money(current.totalValue)}. Friday non chiede e non conserva numero o PIN Trade Republic: solo il CSV ufficiale che esporti tu.
          </div>
        </> : <>
          <div className={styles.filters}>
            {ACTIVITY_FILTERS.map((entry) => <button key={entry.label}
              className={`${styles.chip} ${activityFilter === entry.label ? styles.chipActive : ""}`}
              onClick={() => setActivityFilter(entry.label)}>{entry.label}</button>)}
          </div>
          <div className={styles.rows}>
            {activity.map((tx) => <article className={styles.activityRow} key={tx.id}>
              <span className={styles.avatar}>
                {(tx.kind ?? tx.type) === "TRANSFER_IN" || (tx.kind ?? tx.type) === "DEPOSIT" || (tx.kind ?? tx.type) === "INTEREST"
                  ? <Landmark size={18} /> : (tx.amount ?? 0) >= 0 ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
              </span>
              <div>
                <div className={styles.name}>{TX_LABEL[tx.kind ?? tx.type] ?? tx.type}{tx.name ? ` · ${tx.name}` : ""}</div>
                <div className={styles.meta}>{dateFmt.format(new Date(tx.executedAt))}
                  {tx.quantity !== null && tx.price !== null ? ` · ${formatNumber(tx.quantity)} × ${formatCurrency(tx.price, tx.currency)}` : ""}
                  {tx.fees ? ` · costi ${formatCurrency(tx.fees, tx.currency)}` : ""}</div>
              </div>
              <div className={`${styles.num} ${styles.hideMobile}`}>
                <div className={styles.numMain}>{tx.symbol ?? "—"}</div>
                <div className={styles.numSub}>{tx.currency}</div>
              </div>
              <div className={styles.num}>
                <div className={`${styles.numMain} ${(tx.amount ?? 0) > 0 ? styles.pos : (tx.amount ?? 0) < 0 ? styles.neg : ""}`}>
                  {tx.amount === null ? "—" : `${tx.amount >= 0 ? "+" : "−"}${formatCurrency(Math.abs(tx.amount), tx.currency)}`}
                </div>
              </div>
            </article>)}
            {!activity.length && <div className={styles.empty}>Nessun movimento in questa categoria.</div>}
          </div>
        </>}
      </> : !busy && !message && <div className={styles.empty}>
        Nessun portafoglio: importa il CSV Trade Republic qui sopra, si crea da solo con posizioni e andamenti.
      </div>}
      {busy && !current && <div className={styles.empty}>Caricamento portafoglio…</div>}
    </div>

    {modal && <div className="modal-backdrop" onMouseDown={() => setModal(false)}><form className="modal-card card" role="dialog" aria-modal="true" aria-label="Aggiungi movimento" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()}>
      <div className="flex justify-between"><div><span className="page-kicker">Ledger</span><h2 className="mt-2 text-2xl font-bold">Aggiungi movimento</h2></div><button type="button" className="icon-button !h-9 !w-9" onClick={() => setModal(false)}><X size={18} /></button></div>
      <div className="settings-fields mt-5 grid-2">
        <label>Tipo<select name="type" className="modal-input"><option>BUY</option><option>SELL</option><option>DIVIDEND</option><option>DEPOSIT</option><option>WITHDRAWAL</option><option>FEE</option><option>SPLIT</option></select></label>
        <label>Simbolo<input name="symbol" placeholder="AAPL" /></label>
        <label>Data esecuzione<input name="executedAt" type="datetime-local" defaultValue={new Date().toISOString().slice(0, 16)} required /></label>
        <label>Valuta<input name="currency" defaultValue={current?.baseCurrency ?? "EUR"} maxLength={3} required /></label>
        <label>Quantità<input name="quantity" type="number" step="any" min="0" /></label>
        <label>Prezzo<input name="price" type="number" step="any" min="0" /></label>
        <label>Costi<input name="fees" type="number" step="any" min="0" defaultValue="0" /></label>
      </div>
      {message && <p className="negative mt-4">{message}</p>}
      <button className="button-primary mt-6 w-full" disabled={busy}>{busy ? "Salvataggio…" : "Salva movimento"}</button>
    </form></div>}
  </div>;
}
