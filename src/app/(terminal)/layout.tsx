import { AppShell } from "@/components/shell/app-shell";
import { KairoChatProvider } from "@/components/ai/kairo-chat-provider";
import { financialDataService } from "@/services";
import { getServerEnvironment } from "@/schemas/env";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accessCookie, gateEnabled, hasAccess } from "@/lib/server/access-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function TerminalLayout({ children }: { children: React.ReactNode }) {
  const gated = gateEnabled();
  if (gated && !hasAccess((await cookies()).get(accessCookie)?.value)) redirect("/access");
  const shellData = await financialDataService.getShellData();
  const aiEnabled = getServerEnvironment().ENABLE_KAIRO_AI;
  return <KairoChatProvider enabled={aiEnabled}><AppShell data={shellData} gated={gated}>{children}</AppShell></KairoChatProvider>;
}
