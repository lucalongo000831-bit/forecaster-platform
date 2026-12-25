import { SearchView } from "@/components/financial/search-view";
import { financialDataService } from "@/services";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const [{ q = "", type = "All" }, instruments] = await Promise.all([searchParams, financialDataService.getSearchUniverse()]);
  return <SearchView instruments={instruments} initialQuery={q.slice(0, 80)} initialType={type}/>;
}
