"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity, BarChart3, Bell, CalendarDays, 
  CircleDollarSign, Command, Gauge, Globe2, Grid3X3, Landmark, LayoutDashboard,
  FlaskConical, MessageCircle, PieChart, Search, Settings, Sparkles, Star,
  TrendingUp, LockKeyhole, X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useMarketSearch } from "@/lib/use-market-search";
import { freshnessLabel, instrumentModuleHref, instrumentModules } from "@/lib/instrument-modules";
import type { SearchInstrument, ShellData } from "@/types";
import { useKairoChat } from "@/components/ai/kairo-chat-provider";

import { FridayMark } from "@/components/shell/optimus-logo";
import { GlassThemeHeaderButton } from "@/components/shell/glass-theme-picker";

const mainItems = [
  ["/dashboard", "Dashboard", LayoutDashboard], ["/technical", "Technical", BarChart3],
  ["/portfolio", "Portfolio", PieChart],
  ["/watchlists", "Watchlists", Star], ["/search", "Discover", Search],
  ["/global-markets", "Global markets", Globe2], ["/calendar", "Calendar", CalendarDays],
  ["/screeners", "Screeners", Gauge], ["/alerts", "Alerts", Bell],
  ["/backtest", "Backtest lab", FlaskConical], ["/settings", "Preferences", Settings],
] as const;

export function AppShell({ children, data, gated = false }: { children: React.ReactNode; data: ShellData; gated?: boolean }) {
  const { openKairo } = useKairoChat();
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [lockState, setLockState] = useState<"idle" | "locking" | "error">("idle");
  
  
  const [query, setQuery] = useState("");
  const [activeResult, setActiveResult] = useState(0);
  const [marketStatus, setMarketStatus] = useState(() => ({ label: data.marketStatus, detail: data.marketClosesIn }));

  useEffect(() => {
    if (!gated) return;
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("kairo-access") : null;
    if (channel) channel.onmessage = () => window.location.replace("/access");
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      channel?.close();
      window.removeEventListener("pageshow", restore);
    };
  }, [gated]);

  async function lockPlatform() {
    setLockState("locking");
    try {
      const response = await fetch("/api/access/lock", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
        redirect: "error", signal: AbortSignal.timeout(15000),
      });
      if (response.status !== 204) throw new Error();
      if (typeof BroadcastChannel === "function") {
        const channel = new BroadcastChannel("kairo-access");
        channel.postMessage("locked");
        channel.close();
      }
      window.location.replace("/access");
    } catch {
      setLockState("error");
    }
  }

  useEffect(() => {
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setSearchOpen(false); setLauncherOpen(false); }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); setSearchOpen(true); setLauncherOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/market/status?market=US", { signal: controller.signal }).then(async (response) => {
      const body = await response.json() as { data?: { state?: string; asOf?: string | null } };
      if (!response.ok || !body.data) return;
      const state = body.data.state?.toLowerCase();
      const label = state === "open" ? "US market open" : state === "extended" ? "US extended hours" : state === "closed" ? "US market closed" : "US market status unavailable";
      const detail = body.data.asOf ? `Updated ${new Date(body.data.asOf).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : "Quotations may be delayed";
      setMarketStatus({ label, detail });
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  const initialSearch = useMemo<SearchInstrument[]>(() => data.searchResults.map((item) => ({ symbol: item.meta.split(" · ")[0] || item.name, name: item.name, type: "Stock", venue: item.meta, price: 0, href: item.href, source: data.source, currency: "USD" })), [data.searchResults, data.source]);
  const { results: marketMatches, loading: searchLoading, error: searchError } = useMarketSearch(query, initialSearch);
  const matches = marketMatches.map((item) => ({ name: item.name, symbol: item.symbol, meta: `${item.symbol} · ${item.venue} · ${item.type}`, href: item.href, freshness: freshnessLabel(item) }));
  const boundedActive = matches.length ? Math.min(activeResult, matches.length - 1) : 0;
  const openResult = (index: number) => { const match = matches[index]; if (!match) return; setSearchOpen(false); router.push(match.href); };
  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setActiveResult(matches.length ? (boundedActive + 1) % matches.length : 0); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActiveResult(matches.length ? (boundedActive - 1 + matches.length) % matches.length : 0); }
    else if (event.key === "Enter") { event.preventDefault(); openResult(boundedActive); }
    else if (event.key === "Escape") { event.preventDefault(); setSearchOpen(false); }
  };
  const launcherItems = [ ...mainItems, ["/seasonal-favourites", "Seasonal Favourites", TrendingUp], ["/upcoming", "Upcoming", Bell], ["/cot", "COT Reports", BarChart3], ["/rankings", "Rankings", BarChart3], ["/breakeven", "Breakeven", CircleDollarSign], ["/political-intelligence", "US Gov Tracker", Landmark], ["/insider", "Insider Tracker", Activity], ["/sector-map", "Sector Map", Globe2],     ["/movers", "Top Movers", TrendingUp], ["/changelog", "Changelog", Sparkles], ["/highs-lows", "52W Highs/Lows", TrendingUp], ["/trend", "Trend & RSI", Activity], ["/relative-strength", "Relative Strength", Gauge], ["/volatility", "Volatility & ATR", Activity], ["/volume-spikes", "Volume Spikes", BarChart3], ["/beta-correlation", "Beta & Correlation", Gauge], ["/pivots", "Pivot Levels", Activity], ["/macd", "MACD Momentum", Activity], ["/drawdowns", "Drawdowns", TrendingUp], ["/bollinger", "Bollinger Squeeze", Activity], ["/fibonacci", "Fibonacci", Gauge], ["/stochastic", "Stochastic", Activity], ["/adx", "ADX Trend", Gauge], ["/money-flow", "Money Flow", BarChart3], ["/ichimoku", "Ichimoku Cloud", Globe2], ["/challenges", "Challenges", Sparkles], ["/plans", "Plans", CircleDollarSign], ["/mcp", "AI & MCP", Sparkles], ] as const;
  const currentArea = pathname.startsWith("/instrument") ? "Equity workspace" : mainItems.find(([href]) => pathname === href)?.[1] ?? "Market workspace";
  const currentDate = useMemo(() => {
    const parts = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "2-digit", month: "long", timeZone: "Europe/Rome" }).formatToParts(new Date());
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
    return `${value("weekday")} · ${value("day")} ${value("month")}`;
  }, []);

  return (
    <div className="app-frame">
      <div className="app-workspace">
        <header className="app-header">
          <Link href="/dashboard" className="brand" aria-label={`${data.brand.name} dashboard`}>
            <FridayMark/>
            <span className="brand-name"><strong>{data.brand.name}</strong><small>{data.brand.tagline}</small></span>
          </Link>
          <div className="workspace-context"><small>{currentDate}</small><strong>{currentArea}</strong></div>
          <button className="search-trigger" onClick={() => { setSearchOpen(true); setLauncherOpen(false); }} aria-expanded={searchOpen}>
            <Search size={19}/><span>Search markets</span><kbd><Command size={12}/>K</kbd>
          </button>
          <div className="header-actions">
            <span className="header-market-status" title={marketStatus.detail}><span className="status-dot"/><span>{marketStatus.label}</span></span>
            <GlassThemeHeaderButton/><Link href="/alerts" className="header-icon" aria-label="Notifications"><Bell size={19}/><i/></Link>
            <button className="chat-mobile" aria-label="Open Friday assistant" onClick={() => openKairo()}><MessageCircle size={19}/></button>
            <button className="header-icon" aria-label="Open menu" aria-expanded={launcherOpen} onClick={() => { setLauncherOpen(!launcherOpen); setSearchOpen(false); }}><Grid3X3 size={19}/></button>
            <Link href="/settings" className="avatar" aria-label="Profile and preferences">SD</Link>
          </div>
        </header>
        <main className="terminal-content">{children}</main>
      </div>

      {searchOpen && <>
        <button className="overlay-backdrop" aria-label="Close search" onClick={() => setSearchOpen(false)}/>
        <div className="search-popover" role="dialog" aria-label="Instrument search">
          <div className="popover-title"><span>Jump to market</span><kbd>ESC</kbd></div>
          <label className="popover-input"><Search size={20}/><input autoFocus role="combobox" aria-expanded="true" aria-controls="friday-search-results" aria-activedescendant={matches.length ? `friday-search-result-${boundedActive}` : undefined} value={query} onChange={(event) => { setQuery(event.target.value); setActiveResult(0); }} onKeyDown={onSearchKeyDown} placeholder="Symbol, company or asset class"/>{query && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => { setQuery(""); setActiveResult(0); }}><X size={17}/></button>}</label>
          <div className="popover-label" role="status">{searchLoading ? "Searching markets…" : query.trim() ? `${matches.length} result${matches.length === 1 ? "" : "s"} · ↑↓ navigate · Enter open` : "Popular instruments · ↑↓ navigate · Enter open"}</div>
          <div id="friday-search-results" role="listbox" aria-label="Search results">
          {matches.map(({ name, symbol, meta, href, freshness }, index) => <div id={`friday-search-result-${index}`} role="option" aria-selected={index === boundedActive} className={`result-row${index === boundedActive ? " active" : ""}`} key={`${symbol}-${href}`} onMouseEnter={() => setActiveResult(index)}>
            <span className="result-symbol">{symbol.replace(/[^A-Z0-9]/g, "").slice(0, 2).toUpperCase()}</span>
            <div className="result-meta"><Link href={href} onClick={() => setSearchOpen(false)}><strong>{name}</strong></Link><span>{meta}</span><small>{freshness}</small></div>
            <nav className="result-modules" aria-label={`${name} modules`}>{instrumentModules.map((module) => <Link key={module.section} href={instrumentModuleHref(href, module.section)} onClick={() => setSearchOpen(false)}>{module.label}</Link>)}</nav>
          </div>)}
          </div>
          {searchError && <div className="p-5 text-center negative" role="alert">{searchError}</div>}
          {!matches.length && !searchLoading && <div className="p-8 text-center muted" role="status">No instruments match “{query.trim()}”. Check the symbol or clear the search.</div>}
        </div>
      </>}

      {launcherOpen && <>
        <button className="overlay-backdrop" aria-label="Close launcher" onClick={() => setLauncherOpen(false)}/>
        <nav className="launcher" aria-label="Tools launcher">
          <div className="launcher-heading">Menu</div>
          {gated && <button className="launcher-lock" disabled={lockState === "locking"} onClick={lockPlatform}>
            <LockKeyhole size={20} aria-hidden="true"/>
            <span aria-live="polite">{lockState === "locking" ? "Locking…" : lockState === "error" ? "Lock failed · Retry" : "Lock Platform"}</span>
          </button>}
          {launcherItems.map(([href, label, Icon]) => <Link key={href + label} href={href} onClick={() => setLauncherOpen(false)} className={pathname === href ? "active" : ""}><Icon size={22}/><span>{label}</span></Link>)}
        </nav>
      </>}
      <button className="chat" aria-label="Open Friday assistant" onClick={() => openKairo()}><MessageCircle size={22}/><span>Ask Friday</span></button>
    </div>
  );
}
