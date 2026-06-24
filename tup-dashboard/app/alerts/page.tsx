import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { AlertsClient } from "@/components/dashboard/alerts-client"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"

export const metadata = {
  title: "Alerts · TUP",
}

export default function AlertsPage() {
  return (
    <DashboardShell title="Alerts">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4">
        <LiveDataBanner />
        <AlertsClient />
      </div>
    </DashboardShell>
  )
}
