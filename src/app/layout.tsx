import type { Metadata } from "next";
import { connection } from "next/server";
import { gateEnabled } from "@/lib/server/access-gate";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://forecaster-platform.vercel.app"),
  title: "Optimus — Market Intelligence",
  description: "A responsive market analysis terminal with server-side financial data and explicit demo fallbacks.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (gateEnabled()) await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
