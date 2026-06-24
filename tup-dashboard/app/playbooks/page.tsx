import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { PlaybooksClient } from "@/components/dashboard/playbooks-client"

export const metadata = {
  title: "Playbooks · TUP",
}

export default function PlaybooksPage() {
  return (
    <DashboardShell title="Playbooks">
      <div className="mx-auto max-w-[1400px]">
        <PlaybooksClient />
      </div>
    </DashboardShell>
  )
}
