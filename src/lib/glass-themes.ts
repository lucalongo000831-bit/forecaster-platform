export const GLASS_THEME_STORAGE_KEY = "friday-glass-theme";
export const GLASS_THEMES = [
  { id: "blue", label: "Blu", swatch: "#2563eb", ink: "#eef4ff", muted: "#a9bede", background: "#04091a" },
  { id: "ruby", label: "Rosso rubino", swatch: "#9f1239", ink: "#fff1f2", muted: "#e7b7c2", background: "#16040a" },
  { id: "emerald", label: "Verde smeraldo", swatch: "#047857", ink: "#ecfdf5", muted: "#a7d8c5", background: "#02120c" },
  { id: "violet", label: "Viola", swatch: "#7c3aed", ink: "#f5f3ff", muted: "#c9bdf0", background: "#0d051e" },
  { id: "gold", label: "Oro", swatch: "#b45309", ink: "#fffbeb", muted: "#e3cfa3", background: "#140d02" },
  { id: "black", label: "Nero", swatch: "#171717", ink: "#fafafa", muted: "#c4c4c4", background: "#050505" },
  { id: "silver", label: "Argento", swatch: "#94a3b8", ink: "#f8fafc", muted: "#cbd5e1", background: "#0b0f14" },
  { id: "petrol", label: "Petrolio", swatch: "#0f766e", ink: "#f0fdfa", muted: "#a8d8d2", background: "#021414" },
  { id: "rose", label: "Rosa scuro", swatch: "#be185d", ink: "#fdf2f8", muted: "#eec3d6", background: "#170510" },
  { id: "orange", label: "Arancio scuro", swatch: "#c2410c", ink: "#fff7ed", muted: "#ecc9ae", background: "#160a02" },
] as const;
export type GlassThemeId = typeof GLASS_THEMES[number]["id"];
export function isGlassThemeId(v: unknown): v is GlassThemeId { return GLASS_THEMES.some(t => t.id === v); }
