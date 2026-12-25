import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? tsxFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("controls audit — every button does something", () => {
  const files = tsxFiles(join(process.cwd(), "src"));
  it("has no dead links or empty click handlers", () => {
    const bad: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      if (/href=("#"|""|\{""\})/.test(src)) bad.push(`${file}: dead href`);
      if (/onClick=\{\(\)\s*=>\s*(\{\}|undefined)\}/.test(src)) bad.push(`${file}: empty onClick`);
    }
    expect(bad).toEqual([]);
  });
  it("every <button> has onClick, submit type, formAction or disabled state", () => {
    const dead: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      for (const match of src.matchAll(/<button\b([\s\S]*?)>/g)) {
        const attrs = match[1];
        if (!/onClick|type="submit"|type=\{|disabled|formAction/.test(attrs)) {
          dead.push(`${file}:${src.slice(0, match.index).split("\n").length}`);
        }
      }
    }
    expect(dead).toEqual([]);
  });
  it("contrast guard covers pale surfaces and dialogs", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain("Final contrast guard");
    expect(css).toContain('[role="dialog"]');
  });
});
