import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { gateEnabled } from "@/lib/server/access-gate";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://forecaster-platform.vercel.app"),
  applicationName: "Friday Terminal",
  title: "Friday Terminal — Market Intelligence",
  description: "A responsive market analysis terminal with server-side financial data and explicit demo fallbacks.",
  // Link sharing (the opengraph-image file supplies the image): without
  // these, shared Friday links carried no site name, type or card format.
  openGraph: {
    type: "website",
    siteName: "Friday Terminal",
    locale: "en_US",
    url: "/",
    title: "Friday Terminal — Market Intelligence",
    description: "A responsive market analysis terminal with server-side financial data and explicit demo fallbacks.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Friday Terminal — Market Intelligence",
    description: "A responsive market analysis terminal with server-side financial data and explicit demo fallbacks.",
  },
  appleWebApp: {
    capable: true,
    title: "Friday",
    statusBarStyle: "black-translucent",
  },
};

// Dark Glass shell: keep mobile browser chrome and native controls dark
// (default blue theme --gt-bg-1) instead of the white browser default.
export const viewport: Viewport = {
  themeColor: "#04091a",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (gateEnabled()) await connection();
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('friday-glass-theme');var bg={blue:'#04091a',ruby:'#16040a',emerald:'#02120c',violet:'#0d051e',gold:'#140d02',black:'#050505',silver:'#0b0f14',petrol:'#021414',rose:'#170510',orange:'#160a02'};if(bg[t]){document.documentElement.dataset.glassTheme=t;var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',bg[t])}}catch(e){}" }} />
        {children}
      </body>
    </html>
  );
}
