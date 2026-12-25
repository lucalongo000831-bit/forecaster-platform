"use client";
import { Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { GLASS_THEMES, GLASS_THEME_STORAGE_KEY, isGlassThemeId, type GlassThemeId } from "@/lib/glass-themes";

const EVENT = "friday-glass-theme-change";
export function applyGlassTheme(id: GlassThemeId) {
  document.documentElement.dataset.glassTheme = id;
  const theme = GLASS_THEMES.find(t => t.id === id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (theme && meta) meta.setAttribute("content", theme.background);
  try { window.localStorage.setItem(GLASS_THEME_STORAGE_KEY, id); } catch { /* storage unavailable: theme still applies now */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}
export function useGlassTheme(): [GlassThemeId, (id: GlassThemeId) => void] {
  const [theme, setTheme] = useState<GlassThemeId>("blue");
  useEffect(() => {
    const sync = () => { const v = document.documentElement.dataset.glassTheme; if (isGlassThemeId(v)) setTheme(v); };
    sync();
    const onEvent = (e: Event) => { const v = (e as CustomEvent).detail; if (isGlassThemeId(v)) setTheme(v); };
    const onStorage = (e: StorageEvent) => { if (e.key === GLASS_THEME_STORAGE_KEY && isGlassThemeId(e.newValue)) { applyGlassTheme(e.newValue); setTheme(e.newValue); } };
    window.addEventListener(EVENT, onEvent); window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, onEvent); window.removeEventListener("storage", onStorage); };
  }, []);
  return [theme, applyGlassTheme];
}
export function GlassThemeGrid() {
  const [theme, setTheme] = useGlassTheme();
  return <div className="glass-theme-grid" role="group" aria-label="Glass colour theme">
    {GLASS_THEMES.map(t => <button key={t.id} type="button" className="glass-theme-option" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>
      <span className="glass-theme-swatch" style={{ background: `linear-gradient(145deg, ${t.swatch}, ${t.background})` }} aria-hidden="true"/>{t.label}
    </button>)}
  </div>;
}
export function GlassThemeHeaderButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  return <>
    <button type="button" className="header-icon" aria-label="Glass colour theme" aria-expanded={open} title="Glass colour theme" onClick={() => setOpen(!open)}><Palette size={19}/></button>
    {open && <>
      <button className="overlay-backdrop" aria-label="Close theme picker" onClick={() => setOpen(false)}/>
      <div className="glass-theme-popover" role="dialog" aria-label="Glass colour theme">
        <p className="muted" style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 800 }}>Glass colour — change anytime</p>
        <GlassThemeGrid/>
      </div>
    </>}
  </>;
}
