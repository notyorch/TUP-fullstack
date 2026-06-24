import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { AuditLogClient } from "@/components/dashboard/audit-log-client"

export const metadata = { title: "Audit Log · TUP" }

export default function AuditLogPage() {
  return (
    <DashboardShell title="Audit Log">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
        <LiveDataBanner />
        <AuditLogClient />
      </div>
    </DashboardShell>
  )
}
