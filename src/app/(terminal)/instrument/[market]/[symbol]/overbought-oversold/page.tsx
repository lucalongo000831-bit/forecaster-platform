import { OscillatorChart } from "@/components/charts/lightweight/lightweight-financial-charts";
import { DpoSection } from "@/components/financial/dpo-section";
import { MarketGauge } from "@/components/charts/market-charts";
import { Footer } from "@/components/shell/footer";
import { financialDataService } from "@/services";

export default async function ObosPage({ params }: { params: Promise<{ market: string; symbol: string }> }) {
  const data = await financialDataService.getMomentum(await params);
  return <><div className="container-shell page-stack"><section className="grid-2 items-center"><MarketGauge mood={data.mood}/><div><div className="grid-3">{data.metrics.map(({ label, value }) => <div className="card p-8 text-center" key={label}><span>{label}</span><div className="kpi mt-2 text-white">{value.toFixed(1)}</div><div className="mt-5 h-2 rounded-full bg-gradient-to-r from-green-400 via-blue-400 to-red-500"/></div>)}</div><div className="soft-card mt-6 p-8 text-center"><div className="mx-auto max-w-48 rounded-xl bg-[#12325f] text-white p-4"><span>Market Mood Meter</span><div className="text-4xl font-bold">{data.mood}</div></div><p className="mt-4 text-xl">({data.mood}) {data.assessment}</p></div></div></section>
    <section className="soft-card p-5"><strong>Friday momentum method</strong><p className="muted mt-2">Original deterministic view: RSI(14), distance from SMA20, ATR(14), detrended price and an oscillator scaled from -100 to +100. Source: {data.source ?? "calculated"}; values describe current stretch, not a forecast.</p></section>
    <DpoSection data={data.dpoSeries}/>
    <section><div className="section-row"><span className="section-pill">Market Mood oscillator</span></div><OscillatorChart data={data.oscillatorSeries}/></section>
  </div><Footer/></>;
}
