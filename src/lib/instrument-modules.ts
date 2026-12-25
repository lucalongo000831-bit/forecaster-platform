export const instrumentModules = [
  { label: "Overview", section: "overview" },
  { label: "Seasonality", section: "seasonality" },
  { label: "Technical", section: "technical" },
  { label: "Fundamentals", section: "fundamentals" },
  { label: "Signal", section: "signal" },
] as const;

export function instrumentModuleHref(href: string, section: string) {
  return /\/overview$/.test(href) ? href.replace(/\/overview$/, `/${section}`) : href;
}

export function freshnessLabel(input: { asOf?: string; isDelayed?: boolean; source?: string }) {
  const stamp = input.asOf
    ? new Date(input.asOf).toLocaleString("en-GB", { timeZone: "Europe/Rome", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  const state = input.isDelayed ? "Delayed" : stamp ? "Timestamped" : "Freshness unavailable";
  return [state, stamp ? `${stamp} CET` : null, input.source && input.source !== "mock" ? input.source : input.source === "mock" ? "Demo data" : null]
    .filter(Boolean)
    .join(" · ");
}
