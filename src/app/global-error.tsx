"use client";

// Root-layout failures bypass error.tsx and the global stylesheet, so this
// fallback is fully self-contained: dark blue Glass, inline styles only.
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, boxSizing: "border-box", background: "radial-gradient(120% 120% at 50% 0%, #123a7a 0%, #071633 55%, #040c22 100%)", color: "#eaf2ff", fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
        <main style={{ width: "100%", maxWidth: 560, textAlign: "center", padding: "40px 32px", borderRadius: 24, background: "rgba(16, 42, 92, 0.55)", border: "1px solid rgba(147, 197, 253, 0.35)", boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)", backdropFilter: "blur(18px)" }}>
          <p style={{ margin: 0, letterSpacing: "0.22em", fontSize: 12, fontWeight: 700, color: "#7dd3fc", textTransform: "uppercase" }}>Friday Terminal</p>
          <h1 style={{ margin: "16px 0 0", fontSize: 30, lineHeight: 1.2 }}>This view hit a snag.</h1>
          <p style={{ margin: "12px auto 0", maxWidth: 420, color: "#b9cdf2", lineHeight: 1.55 }}>Friday could not start. Your data is untouched — try again in a moment.</p>
          <button type="button" onClick={retry} style={{ marginTop: 28, padding: "12px 26px", borderRadius: 999, border: "1px solid rgba(147, 197, 253, 0.5)", background: "#2563eb", color: "#ffffff", fontSize: 15, fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
