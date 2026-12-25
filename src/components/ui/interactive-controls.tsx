"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

export function RangeControls({ ranges = ["1D","5D","1M","6M","YTD","1Y","5Y","MAX"], initial = "5Y", value, onChange, disabled = false }: { ranges?: string[]; initial?: string; value?: string; onChange?: (range: string) => void; disabled?: boolean }) {
  const [localActive, setLocalActive] = useState(initial);
  const active = value ?? localActive;
  const select = (range: string) => { if (value === undefined) setLocalActive(range); onChange?.(range); };
  return <div className="flex flex-wrap items-center gap-2">{ranges.map((range)=><button disabled={disabled} key={range} onClick={()=>select(range)} className={`icon-button !w-auto !rounded-full px-4 ${active===range ? "!bg-[var(--navy)] !text-white" : ""}`}>{range}</button>)}<button disabled={disabled} className="icon-button" onClick={()=>select(initial)} aria-label="Reset range"><RotateCcw/></button></div>;
}

export function PeriodToggle() {
  // Statement data is normalized annually; a Quarterly switch would change
  // nothing, so show the real period instead of a dead toggle.
  return <span className="segmented" aria-label="Reporting period: annual"><span className="active px-4 py-2">Annual</span></span>;
}

export function DateStepper() {
  const [step,setStep]=useState(0);
  const date = new Date(Date.UTC(2026,7,5-step));
  const formatted = `${String(date.getUTCDate()).padStart(2,"0")}/${String(date.getUTCMonth()+1).padStart(2,"0")}/${date.getUTCFullYear()}`;
  return <div className="flex items-stretch overflow-hidden rounded-xl bg-[var(--navy)] text-white"><button className="px-4 border-0 bg-transparent text-white" onClick={()=>setStep(step+1)} aria-label="Previous date"><ChevronLeft/></button><div className="border-x border-white/20 px-8 py-2 text-center"><span className="small-label !text-blue-200">Latest</span><strong className="block">{formatted}</strong></div><button className="px-4 border-0 bg-transparent text-white" onClick={()=>setStep(Math.max(0,step-1))} aria-label="Next date"><ChevronRight/></button></div>;
}

export function Switch({ label, storageKey }: { label: string; storageKey?: string }) {
  const [localOn,setLocalOn]=useState(false);
  const storedOn = useSyncExternalStore(
    (notify) => { window.addEventListener("storage", notify); return () => window.removeEventListener("storage", notify); },
    () => { try { return storageKey ? window.localStorage.getItem(storageKey) === "1" : false; } catch { return false; } },
    () => false,
  );
  const on = storageKey ? storedOn : localOn;
  useEffect(() => {
    if (!storageKey) return;
    document.documentElement.dataset[storageKey.replace(/^friday-pref-/, "").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = on ? "1" : "0";
  }, [storageKey, on]);
  const toggle = () => {
    const next = !on;
    if (storageKey) {
      try { window.localStorage.setItem(storageKey, next ? "1" : "0"); } catch {}
      window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
    } else setLocalOn(next);
  };
  return <button type="button" onClick={toggle} className="flex items-center gap-3 border-0 bg-transparent font-bold" aria-pressed={on}><span className={`relative h-7 w-12 rounded-full ${on?"bg-green-500":"bg-slate-200"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on?"left-6":"left-1"}`}/></span>{label}</button>;
}
