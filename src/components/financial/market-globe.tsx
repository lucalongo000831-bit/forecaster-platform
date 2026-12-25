"use client";
import { useEffect, useRef, useState } from "react";

/** Original Friday market globe: dotted sphere rendered on canvas, exchange
 * markers with live open/closed state from each venue's local clock.
 * Drag to rotate; auto-rotates unless the user prefers reduced motion. */
const VENUES = [
  { city: "New York", index: "S&P 500", lat: 40.7, lon: -74, tz: "America/New_York", open: 9.5, close: 16 },
  { city: "Toronto", index: "TSX", lat: 43.7, lon: -79.4, tz: "America/Toronto", open: 9.5, close: 16 },
  { city: "São Paulo", index: "Ibovespa", lat: -23.5, lon: -46.6, tz: "America/Sao_Paulo", open: 10, close: 17 },
  { city: "London", index: "FTSE 100", lat: 51.5, lon: -0.1, tz: "Europe/London", open: 8, close: 16.5 },
  { city: "Milan", index: "FTSE MIB", lat: 45.5, lon: 9.2, tz: "Europe/Rome", open: 9, close: 17.5 },
  { city: "Frankfurt", index: "DAX", lat: 50.1, lon: 8.7, tz: "Europe/Berlin", open: 9, close: 17.5 },
  { city: "Zurich", index: "SMI", lat: 47.4, lon: 8.5, tz: "Europe/Zurich", open: 9, close: 17.5 },
  { city: "Dubai", index: "DFM", lat: 25.2, lon: 55.3, tz: "Asia/Dubai", open: 10, close: 15 },
  { city: "Mumbai", index: "Nifty 50", lat: 19.1, lon: 72.9, tz: "Asia/Kolkata", open: 9.25, close: 15.5 },
  { city: "Hong Kong", index: "Hang Seng", lat: 22.3, lon: 114.2, tz: "Asia/Hong_Kong", open: 9.5, close: 16 },
  { city: "Shanghai", index: "SSE", lat: 31.2, lon: 121.5, tz: "Asia/Shanghai", open: 9.5, close: 15 },
  { city: "Tokyo", index: "Nikkei 225", lat: 35.7, lon: 139.7, tz: "Asia/Tokyo", open: 9, close: 15.5 },
  { city: "Sydney", index: "ASX 200", lat: -33.9, lon: 151.2, tz: "Australia/Sydney", open: 10, close: 16 },
] as const;

function venueState(v: (typeof VENUES)[number], now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: v.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = get("weekday");
  const hours = Number(get("hour")) % 24 + Number(get("minute")) / 60;
  const isOpen = !["Sat", "Sun"].includes(weekday) && hours >= v.open && hours < v.close;
  return { isOpen, local: `${get("hour")}:${get("minute")}` };
}

export function MarketGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotation = useRef({ lon: 10, lat: 18, dragging: false, x: 0, y: 0 });
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState<string>("Milan");

  useEffect(() => { const id = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(id); }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0; let alive = true;
    const dots: [number, number][] = [];
    const N = 1400, golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2; const r = Math.sqrt(1 - y * y); const th = golden * i; dots.push([Math.asin(y) * 180 / Math.PI, Math.atan2(Math.sin(th) * r, Math.cos(th) * r) * 180 / Math.PI]); }
    const project = (lat: number, lon: number, cx: number, cy: number, R: number) => {
      const phi = (lat) * Math.PI / 180, lam = (lon - rotation.current.lon) * Math.PI / 180, phi0 = rotation.current.lat * Math.PI / 180;
      const x = Math.cos(phi) * Math.sin(lam);
      const y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam);
      const z = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam);
      return { x: cx + x * R, y: cy - y * R, z };
    };
    const draw = () => {
      if (!alive) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = canvas.clientWidth; if (canvas.width !== size * dpr) { canvas.width = size * dpr; canvas.height = size * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
      const cx = size / 2, cy = size / 2, R = size * 0.44;
      const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.25);
      glow.addColorStop(0, "rgba(56,189,248,0.20)"); glow.addColorStop(0.75, "rgba(37,99,235,0.10)"); glow.addColorStop(1, "rgba(37,99,235,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(125,211,252,0.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      for (const [lat, lon] of dots) { const p = project(lat, lon, cx, cy, R); if (p.z <= 0) continue; ctx.fillStyle = `rgba(147,197,253,${0.15 + p.z * 0.55})`; ctx.beginPath(); ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2); ctx.fill(); }
      // session arcs between open venues
      const openPts = VENUES.filter((v) => venueState(v, new Date()).isOpen).map((v) => project(v.lat, v.lon, cx, cy, R)).filter((p) => p.z > 0.05);
      ctx.strokeStyle = "rgba(45,212,191,0.45)"; ctx.lineWidth = 1.2;
      for (let i = 0; i + 1 < openPts.length; i++) { const a = openPts[i], b = openPts[i + 1]; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - R * 0.22, b.x, b.y); ctx.stroke(); }
      for (const v of VENUES) {
        const p = project(v.lat, v.lon, cx, cy, R); if (p.z <= 0.02) continue;
        const open = venueState(v, new Date()).isOpen;
        ctx.fillStyle = open ? "#2dd4bf" : "rgba(148,163,184,0.8)";
        ctx.beginPath(); ctx.arc(p.x, p.y, v.city === selected ? 5 : 3.2, 0, Math.PI * 2); ctx.fill();
        if (open) { ctx.strokeStyle = "rgba(45,212,191,0.5)"; ctx.beginPath(); ctx.arc(p.x, p.y, 8 + Math.sin(Date.now() / 400) * 2, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = "rgba(226,242,255,0.92)"; ctx.font = "11px Inter, system-ui, sans-serif"; ctx.fillText(v.city, p.x + 7, p.y + 3);
      }
      if (!reduced && !rotation.current.dragging) rotation.current.lon += 0.05;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [selected]);

  const states = VENUES.map((v) => ({ v, ...venueState(v, now) }));
  const sel = states.find((s) => s.v.city === selected) ?? states[0];
  return (
    <section aria-label="Friday world market globe" style={{ display: "grid", gridTemplateColumns: "minmax(280px,1.2fr) minmax(240px,1fr)", gap: 20, alignItems: "center", padding: 20, borderRadius: 24, background: "linear-gradient(145deg, rgba(15,42,92,.72), rgba(4,18,46,.78))", border: "1px solid rgba(125,211,252,.28)", backdropFilter: "blur(18px)", boxShadow: "0 24px 70px rgba(0,0,0,.45)" }}>
      <div>
        <span className="page-kicker">Friday · World sessions</span>
        <h2 style={{ margin: "6px 0 4px", color: "#eaf6ff" }}>The market never sleeps</h2>
        <p style={{ color: "#a9c6e8", margin: 0 }}>Drag the globe. Teal venues are in session right now, by each exchange&apos;s local clock.</p>
        <canvas ref={canvasRef} role="img" aria-label={`Globe with ${states.filter((s) => s.isOpen).length} exchanges currently open`}
          style={{ width: "100%", aspectRatio: "1", cursor: "grab", touchAction: "none" }}
          onPointerDown={(e) => { rotation.current.dragging = true; rotation.current.x = e.clientX; rotation.current.y = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (!rotation.current.dragging) return; rotation.current.lon -= (e.clientX - rotation.current.x) * 0.35; rotation.current.lat = Math.max(-55, Math.min(65, rotation.current.lat + (e.clientY - rotation.current.y) * 0.25)); rotation.current.x = e.clientX; rotation.current.y = e.clientY; }}
          onPointerUp={() => { rotation.current.dragging = false; }} />
      </div>
      <div>
        <div style={{ padding: 16, borderRadius: 18, background: "rgba(10,32,72,.65)", border: "1px solid rgba(125,211,252,.25)", marginBottom: 12 }}>
          <strong style={{ color: "#eaf6ff", fontSize: 20 }}>{sel.v.city} · {sel.v.index}</strong>
          <p style={{ color: sel.isOpen ? "#2dd4bf" : "#fbbf24", margin: "4px 0" }}>{sel.isOpen ? "● In session" : "○ Closed"} · local {sel.local}</p>
          <small style={{ color: "#a9c6e8" }}>Regular hours {String(Math.floor(sel.v.open)).padStart(2, "0")}:{sel.v.open % 1 ? "30" : "00"}–{String(Math.floor(sel.v.close)).padStart(2, "0")}:{sel.v.close % 1 ? "30" : "00"} ({sel.v.tz}). Holidays not included.</small>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6, maxHeight: 340, overflowY: "auto" }}>
          {states.map(({ v, isOpen, local }) => (
            <li key={v.city}><button onClick={() => setSelected(v.city)} aria-pressed={selected === v.city}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 12px", borderRadius: 12, cursor: "pointer", color: "#eaf6ff", background: selected === v.city ? "rgba(56,189,248,.22)" : "rgba(10,32,72,.45)", border: "1px solid rgba(125,211,252,.18)" }}>
              <span>{v.city} <small style={{ color: "#a9c6e8" }}>{v.index}</small></span>
              <span style={{ color: isOpen ? "#2dd4bf" : "#94a3b8" }}>{isOpen ? "Open" : "Closed"} · {local}</span>
            </button></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
