import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { accessCookie, gateEnabled, hasAccess, internalDestination } from "@/lib/server/access-gate";
import { AccessForm } from "./access-form";
import { OptimusLogo } from "@/components/shell/optimus-logo";
import styles from "./access.module.css";

export const metadata: Metadata = {
  title: "Restricted Access · Optimus",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function AccessPage({ searchParams }: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = internalDestination((await searchParams).next);
  if (!gateEnabled() || hasAccess((await cookies()).get(accessCookie)?.value)) redirect(next);

  return <main className={styles.screen}>
    <svg aria-hidden="true" className={styles.lines} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: 34 }, (_, i) => (
        <path key={i} d={`M-80 ${340 + i * 14} C320 ${260 - i * 7} 365 ${880 - i * 8} 748 548 S1130 ${50 + i * 18} 1520 ${172 + i * 14}`} />
      ))}
    </svg>
    <section className={styles.center} aria-labelledby="gate-title">
      <div className={styles.brand}><OptimusLogo width={330} priority/></div>
      <div className={styles.caption}>PRIVATE FINANCIAL INTELLIGENCE</div>
      <div className={styles.panel}>
        <div className={styles.seal}><ShieldCheck size={32} strokeWidth={1.35} aria-hidden="true"/></div>
        <h1 id="gate-title">Restricted Access</h1>
        <p>This platform is reserved for authorized individuals.</p>
        <AccessForm next={next}/>
      </div>
    </section>
  </main>;
}
