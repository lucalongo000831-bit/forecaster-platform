"use client";

import { useMemo, useState } from "react";
import { AdvancedDpoChart } from "@/components/charts/lightweight/lightweight-financial-charts";
import { RangeControls } from "@/components/ui/interactive-controls";
import type { TimePoint } from "@/types";

const RANGES = ["10Y", "5Y", "3Y", "1Y", "6M", "1M"] as const;

function cutoffFor(range: string, last: Date): Date {
  const cutoff = new Date(last);
  if (range.endsWith("Y")) cutoff.setFullYear(cutoff.getFullYear() - Number(range.slice(0, -1)));
  else cutoff.setMonth(cutoff.getMonth() - Number(range.slice(0, -1)));
  return cutoff;
}

export function DpoSection({ data }: { data: TimePoint[] }) {
  const [range, setRange] = useState<string>("3Y");
  const visible = useMemo(() => {
    if (!data.length) return data;
    const last = new Date(data[data.length - 1].label);
    if (Number.isNaN(last.getTime())) return data;
    const cutoff = cutoffFor(range, last);
    const sliced = data.filter((point) => {
      const date = new Date(point.label);
      return Number.isNaN(date.getTime()) || date >= cutoff;
    });
    return sliced.length >= 2 ? sliced : data.slice(-2);
  }, [data, range]);

  return (
    <section>
      <div className="section-row">
        <span className="section-pill">Advanced DPO</span>
        <RangeControls ranges={[...RANGES]} initial="3Y" value={range} onChange={setRange} />
      </div>
      <AdvancedDpoChart data={visible} />
    </section>
  );
}
