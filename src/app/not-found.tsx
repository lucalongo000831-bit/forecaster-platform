import Link from "next/link";
import { ArrowLeft, Compass, Search } from "lucide-react";

export default function NotFound() {
  return <main className="grid min-h-screen place-items-center bg-[var(--surface)] p-6 text-[var(--ink)]">
    <div className="w-full max-w-xl text-center">
      <Compass className="mx-auto text-cyan-300" size={64}/>
      <div className="mt-5 text-8xl font-bold text-white">404</div>
      <h1 className="mt-3 text-3xl font-bold">This signal is off the map.</h1>
      <p className="muted mx-auto mt-3 max-w-md">The requested Friday workspace does not exist. Search an instrument or return to a known section.</p>
      <form action="/search" method="get" className="discover-input mx-auto mt-7 max-w-md" role="search">
        <Search aria-hidden/>
        <input name="q" aria-label="Search instruments" placeholder="Symbol, company or asset class"/>
        <button className="button-primary" type="submit">Search</button>
      </form>
      <nav className="mt-6 flex flex-wrap justify-center gap-3" aria-label="Recovery links">
        <Link className="button-primary" href="/dashboard"><ArrowLeft/>Back to dashboard</Link>
        <Link className="button-outline" href="/screeners">Screeners</Link>
        <Link className="button-outline" href="/global-markets">Global markets</Link>
      </nav>
    </div>
  </main>;
}
