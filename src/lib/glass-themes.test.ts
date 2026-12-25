import { describe, expect, it } from "vitest";
import { GLASS_THEMES, isGlassThemeId } from "./glass-themes";
function lum(hex: string) { const c = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255).map(v => v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; }
function ratio(a: string, b: string) { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+.05)/(y+.05); }
describe("glass themes", () => {
  it("has 10 unique themes", () => { expect(GLASS_THEMES).toHaveLength(10); expect(new Set(GLASS_THEMES.map(t=>t.id)).size).toBe(10); });
  it("keeps ink and muted readable on every background (WCAG AA)", () => { for (const t of GLASS_THEMES) { expect(ratio(t.ink,t.background),t.id).toBeGreaterThanOrEqual(4.5); expect(ratio(t.muted,t.background),t.id).toBeGreaterThanOrEqual(4.5); } });
  it("validates ids", () => { expect(isGlassThemeId("ruby")).toBe(true); expect(isGlassThemeId("nope")).toBe(false); });
});
