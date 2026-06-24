import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { ModelsClient } from "@/components/dashboard/models-client"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"

export const metadata = {
  title: "Models · TUP",
}

export default function ModelsPage() {
  return (
    <DashboardShell title="Models">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4">
        <LiveDataBanner />
        <ModelsClient />
      </div>
    </DashboardShell>
  )
}
