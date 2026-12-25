import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accessCookie, gateEnabled, hasAccess, internalDestination } from "@/lib/server/access-gate";
import { AccessForm } from "./access-form";
import Image from "next/image";
import styles from "./access.module.css";

export const metadata: Metadata = {
  title: "Accesso · Friday Terminal",
  robots: { index: false, follow: false, noarchive: true },
};

const sideCards = [
  { names: ["S&P 500", "NASDAQ"], className: styles.cardLeftTop },
  { names: ["ORO", "BRENT"], className: styles.cardLeftBottom },
  { names: ["FTSE MIB", "DAX"], className: styles.cardRightTop },
  { names: ["NIKKEI 225", "EUR/USD"], className: styles.cardRightBottom },
];

const ticker = ["DOW JONES", "S&P 500", "NASDAQ", "FTSE MIB", "DAX", "CAC 40", "NIKKEI 225", "HANG SENG", "EUR/USD", "GBP/USD", "ORO"];

export default async function AccessPage({ searchParams }: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = internalDestination((await searchParams).next);
  if (!gateEnabled() || hasAccess((await cookies()).get(accessCookie)?.value)) redirect(next);

  return (
    <main className={styles.screen}>
      <div className={styles.backdrop} aria-hidden="true">
        <div className={styles.world} />
        <svg className={styles.arcs} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
          <path d="M120 520 C420 250 760 210 1120 430" />
          <path d="M240 650 C560 390 900 360 1280 560" />
          <path d="M80 300 C480 520 920 560 1380 260" />
          <path d="M430 760 C700 520 980 500 1240 700" />
        </svg>
        {sideCards.map((card) => (
          <div key={card.className} className={`${styles.marketCard} ${card.className}`}>
            {card.names.map((name) => (
              <div key={name} className={styles.marketRow}>
                <b>{name}</b>
                <i className={styles.blurredValue} />
                <i className={styles.blurredChange} />
                <svg viewBox="0 0 120 36" focusable="false"><path d="M2 30 L20 22 L36 26 L54 14 L72 18 L92 8 L118 12" /></svg>
              </div>
            ))}
          </div>
        ))}
        <div className={styles.candles} />
        <div className={styles.ticker}>
          {ticker.map((name) => (
            <span key={name}><b>{name}</b><i /><i /></span>
          ))}
        </div>
      </div>

      <header className={styles.header}>
        <div className={styles.headerBrand}><span className={styles.mark}><Image src="/friday-f-mark.webp" alt="" width={256} height={256} priority /></span><strong>FRIDAY</strong></div>
        <nav className={styles.headerNav} aria-hidden="true">
          <span>Mercati</span><span>Strumenti</span><span>Analisi</span><span>Portafoglio</span><span>News</span>
        </nav>
        <div className={styles.headerTools} aria-hidden="true"><span>◎ IT⌄</span><span className={styles.help}>?</span></div>
      </header>

      <section className={styles.center} aria-labelledby="gate-title">
        <div className={styles.panel}>
          <span className={styles.markLarge}><Image src="/friday-f-mark.webp" alt="Friday" width={512} height={512} priority /></span>
          <div className={styles.wordmark}>FRIDAY</div>
          <div className={styles.caption}>FINANZA <span>•</span> MERCATI <span>•</span> ANALISI</div>
          <h1 id="gate-title">Bentornato</h1>
          <p>Inserisci la password di accesso per continuare</p>
          <AccessForm next={next} />
        </div>
      </section>

      <footer className={styles.footer}>
        <span>Accesso riservato</span>
        <span aria-hidden="true">Privacy&nbsp;&nbsp;•&nbsp;&nbsp;Termini&nbsp;&nbsp;•&nbsp;&nbsp;Cookie</span>
      </footer>
    </main>
  );
}
