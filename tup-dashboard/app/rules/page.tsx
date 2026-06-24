import { cookies } from "next/headers"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { RulesPageClient } from "@/components/dashboard/rules-client"
import { fetchRules } from "@/lib/tup-api"

export const metadata = { title: "Rules & Policies · TUP" }

export default async function RulesPage() {
  const token = (await cookies()).get("tup_access")?.value
  const rules = await fetchRules(token)

  return (
    <DashboardShell title="Rules & Policies">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
        <LiveDataBanner />
        <RulesPageClient rules={rules ?? []} />
      </div>
    </DashboardShell>
  )
}
