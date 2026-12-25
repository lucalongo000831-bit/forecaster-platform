import Image from "next/image";

/** Friday Terminal F glass logo, shared with @FridayTerminal. */
export function FridayMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      <Image src="/friday-terminal-logo.webp" alt="" width={512} height={512} priority />
    </span>
  );
}

/** Full Friday Terminal lockup. */
export function FridayLogo({ width = 320 }: { width?: number; priority?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 14, width, maxWidth: "100%" }} role="img" aria-label="FRIDAY TERMINAL">
      <span style={{ width: 56, height: 56, flex: "none" }}><FridayMark className="" /></span>
      <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: "0.22em", color: "#eaf6ff" }}>FRIDAY TERMINAL</span>
    </span>
  );
}
