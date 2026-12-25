"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrency } from "@/lib";
import { freshnessLabel, instrumentModuleHref, instrumentModules } from "@/lib/instrument-modules";
import { useMarketSearch } from "@/lib/use-market-search";
import type { SearchInstrument } from "@/types";

const types = ["All", "Stock", "ETF", "Index", "Forex", "Crypto"];

export function SearchView({ instruments, initialQuery = "", initialType = "All" }: { instruments: SearchInstrument[]; initialQuery?: string; initialType?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState(types.includes(initialType) ? initialType : "All");
  const { results, loading, error } = useMarketSearch(query, instruments);
  const filtered = useMemo(() => results.filter((row) => type === "All" || row.type === type), [results, type]);

  const syncUrl = (nextQuery: string, nextType: string) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextType !== "All") params.set("type", nextType);
    router.replace(params.size ? `/search?${params}` : "/search", { scroll: false });
  };
  const clear = () => { setQuery(""); setType("All"); syncUrl("", "All"); };

  return <div className="container-shell page-stack">
    <header><span className="page-kicker">Discovery</span><h1 className="page-title">Find your next idea.</h1><p className="muted mt-3">Search equities, funds, indices, currencies and digital assets. Open a Friday module directly from each result.</p></header>
    <section className="discover-panel">
      <label className="discover-input"><Search/><input value={query} aria-label="Search instruments" onChange={(event) => { setQuery(event.target.value); syncUrl(event.target.value, type); }} onKeyDown={(event) => { if (event.key === "Escape") clear(); }} placeholder="Search company, symbol or theme"/>{query && <button type="button" className="search-clear" aria-label="Clear search" onClick={clear}><X size={17}/></button>}</label>
      <label className="discover-filter"><SlidersHorizontal size={17}/><select aria-label="Instrument type" value={type} onChange={(event) => { setType(event.target.value); syncUrl(query, event.target.value); }}>{types.map((item) => <option key={item}>{item}</option>)}</select></label>
    </section>
    <div className="muted text-sm" role="status">{loading ? "Searching financial providers…" : `${filtered.length} instrument${filtered.length === 1 ? "" : "s"}${query.trim() ? ` for “${query.trim()}”` : ""}`}</div>
    {error && <div className="soft-card p-5 negative" role="alert">{error}</div>}
    <section className="table-shell"><table className="data-table"><thead><tr><th>Instrument</th><th>Name</th><th>Type</th><th>Venue</th><th>Last price</th><th>Modules</th></tr></thead><tbody>
      {filtered.map((row) => <tr key={`${row.symbol}-${row.venue}`}>
        <td><span className="table-symbol">{row.symbol.replace(/[^A-Z0-9]/g, "").slice(0, 2)}</span><strong>{row.symbol}</strong></td>
        <td>{row.name}<small className="muted block">{freshnessLabel(row)}</small></td>
        <td><span className="badge module-badge">{row.type}</span></td><td>{row.venue}</td>
        <td className="font-bold">{row.price ? formatCurrency(row.price, row.currency) : "Unavailable"}</td>
        <td><nav className="result-modules table-modules" aria-label={`${row.name} modules`}>{instrumentModules.map((module) => <Link key={module.section} href={instrumentModuleHref(row.href, module.section)}>{module.label} <ArrowUpRight size={12}/></Link>)}</nav></td>
      </tr>)}
    </tbody></table>
    {!filtered.length && !loading && <div className="p-10 text-center muted" role="status">No instruments match these filters. <button type="button" className="table-action" onClick={clear}>Clear search and filters</button></div>}
    </section>
  </div>;
}
