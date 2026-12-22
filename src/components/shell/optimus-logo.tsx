import Image from "next/image";

/** The Optimus symbol: a glass "O" cut by an ascending market line. */
export function OptimusMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      <Image src="/optimus-mark.webp" alt="" width={512} height={512} priority />
    </span>
  );
}

/** Full Optimus lockup (symbol + wordmark) for hero-sized placements. */
export function OptimusLogo({ width = 320, priority = false }: { width?: number; priority?: boolean }) {
  return (
    <Image
      src="/optimus-logo.webp"
      alt="OPTIMUS"
      width={1200}
      height={434}
      priority={priority}
      style={{ width, maxWidth: "100%", height: "auto" }}
    />
  );
}
