import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { SandboxClient } from "@/components/dashboard/sandbox-client"

export const metadata = {
  title: "Rule Sandbox · TUP",
}

export default function SandboxPage() {
  return (
    <DashboardShell title="Rule Sandbox">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="font-sans text-[12.5px] text-[#6B7570]">
            Test prompts through the full detection pipeline without writing to the production database.
            Data is temporary and cleared when you leave.
          </p>
        </div>
        <SandboxClient />
      </div>
    </DashboardShell>
  )
}
