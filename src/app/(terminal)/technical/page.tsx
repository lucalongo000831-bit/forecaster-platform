import { redirect } from "next/navigation";

// Top-level Technical entry: opens the chart workspace on SPY; the symbol
// can be changed inside Technical like on any instrument page.
export default function TechnicalPage() {
  redirect("/instrument/nyse/spy/technical");
}
