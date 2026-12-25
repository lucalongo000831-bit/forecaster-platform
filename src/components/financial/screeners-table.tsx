"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";

import { formatCurrency } from "@/lib";
import { freshnessLabel, instrumentModuleHref } from "@/lib/instrument-modules";
import { MOVE_FILTERS, matchesMove, moveBreadth, parseMoveFilter, type MoveFilter } from "@/lib/screener-move";
import { SCORE_FILTERS, matchesScore, parseScoreFilter, screenerScores, type ScoreFilter } from "@/lib/screener-score";
import { CompanyLogo } from "./company-logo";
import type { SearchInstrument } from "@/types";

type SortKey = "symbol" | "score-desc" | "score-asc" | "price-desc" | "price-asc" | "change-desc" | "change-asc";
const PAGE_SIZE = 15;

function sectionHref(row: SearchInstrument, section: string) {
  return instrumentModuleHref(row.href, section);
}
const sortKeys: SortKey[] = ["symbol", "score-desc", "score-asc", "price-desc", "price-asc", "change-desc", "change-asc"];

export function ScreenersTable({ rows, initialQuery = "", initialType = "ALL", initialSort = "symbol", initialMove = "all", initialScore = "all", initialPage = 1 }: { rows: SearchInstrument[]; initialQuery?: string; initialType?: string; initialSort?: string; initialMove?: string; initialScore?: string; initialPage?: number }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState(initialType);
  const [sort, setSort] = useState<SortKey>(sortKeys.includes(initialSort as SortKey) ? initialSort as SortKey : "symbol");
  const [move, setMove] = useState<MoveFilter>(parseMoveFilter(initialMove));
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>(parseScoreFilter(initialScore));
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [savedOverride, setSavedOverride] = useState<string | null | undefined>(undefined);
  const storedSaved = useSyncExternalStore(
    () => () => {},
    () => { try { return window.localStorage.getItem("friday-screener-config"); } catch { return null; } },
    () => null,
  );
  const saved = savedOverride !== undefined ? savedOverride : storedSaved;
  const setSaved = setSavedOverride;
  const scores = useMemo(() => screenerScores(rows), [rows]);
  const syncUrl = (nextQuery: string, nextType: string, nextSort: SortKey, nextMove: MoveFilter = move, nextScore: ScoreFilter = scoreFilter, nextPage = 1) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextType !== "ALL") params.set("type", nextType);
    if (nextSort !== "symbol") params.set("sort", nextSort);
    if (nextMove !== "all") params.set("move", nextMove);
    if (nextScore !== "all") params.set("score", nextScore);
    if (nextPage > 1) params.set("page", String(nextPage));
    router.replace(params.size ? `/screeners?${params}` : "/screeners", { scroll: false });
  };
  const clearFilters = () => { setQuery(""); setType("ALL"); setSort("symbol"); setMove("all"); setScoreFilter("all"); setPage(1); syncUrl("", "ALL", "symbol", "all", "all", 1); };
  const saveConfig = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (type !== "ALL") params.set("type", type);
    if (sort !== "symbol") params.set("sort", sort);
    if (move !== "all") params.set("move", move);
    if (scoreFilter !== "all") params.set("score", scoreFilter);
    const value = params.toString();
    try { window.localStorage.setItem("friday-screener-config", value); } catch { /* storage unavailable */ }
    setSaved(value);
  };
  const applySaved = () => { if (saved !== null) router.replace(saved ? `/screeners?${saved}` : "/screeners"); };

  const types = useMemo(
    () => Array.from(new Set(rows.map((row) => row.type))).sort(),
    [rows],
  );

  const breadth = useMemo(() => moveBreadth(rows), [rows]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (!matchesScore(scores.get(row.symbol)?.score ?? null, scoreFilter)) return false;
      if (!matchesMove(row.changePercent, move)) return false;
      if (type !== "ALL" && row.type !== type) return false;
      if (!needle) return true;
      return (
        row.symbol.toLowerCase().includes(needle) ||
        row.name.toLowerCase().includes(needle) ||
        row.venue.toLowerCase().includes(needle)
      );
    });
    return [...filtered].sort((a, b) =>
      sort === "score-desc"
        ? (scores.get(b.symbol)?.score ?? -1) - (scores.get(a.symbol)?.score ?? -1)
        : sort === "score-asc"
          ? (scores.get(a.symbol)?.score ?? 101) - (scores.get(b.symbol)?.score ?? 101)
          : sort === "price-desc"
        ? b.price - a.price
        : sort === "price-asc"
          ? a.price - b.price
          : sort === "change-desc"
            ? (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity)
            : sort === "change-asc"
              ? (a.changePercent ?? Infinity) - (b.changePercent ?? Infinity)
              : a.symbol.localeCompare(b.symbol),
    );
  }, [rows, query, type, sort, move, scoreFilter, scores]);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const goPage = (next: number) => { const clamped = Math.min(pageCount, Math.max(1, next)); setPage(clamped); syncUrl(query, type, sort, move, scoreFilter, clamped); };

  return (
    <section className="card overflow-x-auto" id="screener-universe">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <label className="flex min-w-56 flex-1 items-center gap-2">
          <Search size={16} aria-hidden />
          <span className="sr-only">Search instruments</span>
          <input
            className="h-10 w-full rounded-xl border px-3"
            placeholder="Search symbol, name or venue"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); syncUrl(event.target.value, type, sort); }}
            onKeyDown={(event) => { if (event.key === "Escape") clearFilters(); }}
          />
        </label>
        <label>
          <span className="sr-only">Instrument type</span>
          <select
            className="h-10 rounded-xl border px-3"
            value={type}
            onChange={(event) => { setType(event.target.value); setPage(1); syncUrl(query, event.target.value, sort); }}
          >
            <option value="ALL">All types</option>
            {types.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Sort instruments</span>
          <select
            className="h-10 rounded-xl border px-3"
            value={sort}
            onChange={(event) => { const next = event.target.value as SortKey; setSort(next); setPage(1); syncUrl(query, type, next); }}
          >
            <option value="symbol">Symbol A–Z</option>
            <option value="score-desc">Friday score, high to low</option>
            <option value="score-asc">Friday score, low to high</option>
            <option value="price-desc">Price, high to low</option>
            <option value="price-asc">Price, low to high</option>
            <option value="change-desc">Day change, best first</option>
            <option value="change-asc">Day change, worst first</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Day move</span>
          <select
            className="h-10 rounded-xl border px-3"
            value={move}
            onChange={(event) => { const next = parseMoveFilter(event.target.value); setMove(next); setPage(1); syncUrl(query, type, sort, next); }}
          >
            {MOVE_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>{filter.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Friday score</span>
          <select className="h-10 rounded-xl border px-3" value={scoreFilter} onChange={(event) => { const next = parseScoreFilter(event.target.value); setScoreFilter(next); setPage(1); syncUrl(query, type, sort, move, next); }}>
            {SCORE_FILTERS.map((filter) => (<option key={filter.value} value={filter.value}>{filter.label}</option>))}
          </select>
        </label>
        <span className="muted text-sm" role="status">
          {visible.length} of {rows.length} instruments
        </span>
        {query || type !== "ALL" || sort !== "symbol" || move !== "all" || scoreFilter !== "all" ? (
          <button
            type="button"
            className="button-secondary"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        ) : null}
        <button type="button" className="button-secondary" onClick={saveConfig}>Save this screen</button>
        {saved !== null ? <button type="button" className="button-secondary" onClick={applySaved}>Apply saved screen</button> : null}
      </div>
      <p className="muted px-4 pb-2 text-xs">Friday score 0–100, original method: day-momentum percentile in this universe (50%), liquidity percentile from volume or market cap (30%), position inside the day range (20%). Missing inputs are re-weighted, never invented. Delayed quotes; a sorting aid, not investment advice.</p>
      {breadth.quoted ? (
        <p className="muted px-4 pb-3 text-sm">
          Day breadth (delayed quotes): {breadth.gainers} up · {breadth.losers} down
          {breadth.flat ? ` · ${breadth.flat} flat` : ""} of {breadth.quoted} quoted
          {breadth.medianChange !== null ? ` · median ${breadth.medianChange >= 0 ? "+" : ""}${breadth.medianChange.toFixed(2)}%` : ""}
          {breadth.best ? ` · best ${breadth.best.symbol} ${breadth.best.changePercent >= 0 ? "+" : ""}${breadth.best.changePercent.toFixed(2)}%` : ""}
          {breadth.worst ? ` · worst ${breadth.worst.symbol} ${breadth.worst.changePercent >= 0 ? "+" : ""}${breadth.worst.changePercent.toFixed(2)}%` : ""}
        </p>
      ) : null}
      <table className="data-table">
        <thead>
          <tr>
            <th>Instrument</th>
            <th>Name</th>
            <th>Type</th>
            <th>Venue</th>
            <th>Last price</th>
            <th>Day change</th>
            <th><button type="button" className="table-action" onClick={() => { const next = sort === "score-desc" ? "score-asc" : "score-desc"; setSort(next); setPage(1); syncUrl(query, type, next); }} aria-label="Sort by Friday score">Friday score {sort === "score-desc" ? "↓" : sort === "score-asc" ? "↑" : ""}</button></th>
            <th>Seasonality</th>
            <th>Momentum</th>
            <th>Signal</th>
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row) => (
            <tr key={`${row.symbol}-${row.venue}`}>
              <td>
                <CompanyLogo symbol={row.symbol} name={row.name} />{" "}
                <Link className="table-symbol" href={row.href}>
                  {row.symbol}
                </Link>
              </td>
              <td>{row.name}</td>
              <td>
                <span className="badge">{row.type}</span>
              </td>
              <td className="muted">{row.venue || "—"}</td>
              <td>
                {row.price ? formatCurrency(row.price, row.currency) : "—"}
                <span className="muted block text-xs">{freshnessLabel(row)}</span>
              </td>
              <td className={(row.changePercent ?? 0) > 0 ? "text-emerald-300" : (row.changePercent ?? 0) < 0 ? "text-rose-300" : "muted"}>
                {row.changePercent === undefined ? "—" : `${row.changePercent >= 0 ? "+" : ""}${row.changePercent.toFixed(2)}%`}
              </td>
              <td>
                {(() => { const detail = scores.get(row.symbol); return detail?.score === null || detail?.score === undefined ? <span className="muted">—</span> : (<><strong className={detail.score >= 70 ? "text-emerald-300" : detail.score < 30 ? "text-rose-300" : ""}>{detail.score}</strong><span className="muted block text-xs">{[detail.momentum !== null ? `mom ${Math.round(detail.momentum)}` : null, detail.liquidity !== null ? `liq ${Math.round(detail.liquidity)}` : null, detail.rangePosition !== null ? `range ${Math.round(detail.rangePosition)}` : null].filter(Boolean).join(" · ")}</span></>); })()}
              </td>
              <td>
                <Link className="table-action" href={sectionHref(row, "seasonality")}>
                  Seasonality <ArrowUpRight size={14} />
                </Link>
              </td>
              <td>
                <Link className="table-action" href={sectionHref(row, "overbought-oversold")}>
                  Momentum <ArrowUpRight size={14} />
                </Link>
              </td>
              <td>
                <Link className="table-action" href={sectionHref(row, "signal")}>
                  Signal <ArrowUpRight size={14} />
                </Link>
              </td>
            </tr>
          ))}
          {visible.length === 0 ? (
            <tr>
              <td colSpan={10} className="muted p-6 text-center">
                No instrument matches this search. <button type="button" className="table-action" onClick={clearFilters}>Clear search and filters</button>
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center gap-3 p-4">
          <button type="button" className="button-secondary" disabled={safePage <= 1} onClick={() => goPage(1)}>First</button>
          <button type="button" className="button-secondary" disabled={safePage <= 1} onClick={() => goPage(safePage - 1)}>Previous</button>
          <span className="muted text-sm" role="status">Page {safePage} of {pageCount}</span>
          <button type="button" className="button-secondary" disabled={safePage >= pageCount} onClick={() => goPage(safePage + 1)}>Next</button>
          <button type="button" className="button-secondary" disabled={safePage >= pageCount} onClick={() => goPage(pageCount)}>Last</button>
        </div>
      ) : null}
    </section>
  );
}
