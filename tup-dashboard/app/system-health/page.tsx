import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { SystemHealthClient } from "@/components/dashboard/system-health-client"

export const metadata = { title: "System Health · TUP" }

export default function SystemHealthPage() {
  return (
    <DashboardShell title="System Health">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
        <LiveDataBanner />
        <SystemHealthClient />
      </div>
    </DashboardShell>
  )
}
