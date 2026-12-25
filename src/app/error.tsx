"use client";

import Link from "next/link";
import { ArrowLeft, RotateCcw, TriangleAlert } from "lucide-react";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <main className="grid min-h-screen place-items-center bg-[var(--surface)] p-6 text-[var(--ink)]">
    <div className="w-full max-w-xl text-center">
      <TriangleAlert className="mx-auto text-cyan-300" size={64}/>
      <h1 className="mt-5 text-3xl font-bold">This view hit a snag.</h1>
      <p className="muted mx-auto mt-3 max-w-md">Friday could not render this section. Your data is untouched — try again, or return to the dashboard.</p>
      <nav className="mt-7 flex flex-wrap justify-center gap-3" aria-label="Recovery actions">
        <button className="button-primary" type="button" onClick={retry}><RotateCcw/>Try again</button>
        <Link className="button-outline" href="/dashboard"><ArrowLeft/>Back to dashboard</Link>
      </nav>
    </div>
  </main>;
}
