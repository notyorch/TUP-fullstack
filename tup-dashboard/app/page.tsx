import { cookies } from "next/headers"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { MetricCards } from "@/components/dashboard/metric-cards"
import {
  Last24hAlerts,
  ActivityBySeverity,
  RiskByCategory,
  TopRiskyModels,
  PolicyCompliance,
  RagActivity,
} from "@/components/dashboard/charts"
import { fetchStats, fetchTimeline, fetchSeverity, fetchByCategory, fetchModels, fetchPolicySummary } from "@/lib/tup-api"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { FirstRunPanel } from "@/components/dashboard/first-run-panel"

export default async function Page() {
  const cookieStore = await cookies()
  const token = cookieStore.get("tup_access")?.value

  const [stats, timeline, severity, categories, models, policySummary] = await Promise.all([
    fetchStats(token),
    fetchTimeline(token),
    fetchSeverity(token),
    fetchByCategory(token),
    fetchModels(token),
    fetchPolicySummary(token),
  ])

  const isEmpty =
    (!models || models.length === 0) &&
    (!severity || (severity.critical === 0 && severity.high === 0 && severity.medium === 0 && severity.low === 0))

  return (
    <DashboardShell title="Overview">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-4 md:gap-6">
        <LiveDataBanner />
        {isEmpty ? (
          <FirstRunPanel />
        ) : (
          <>
            <MetricCards stats={stats} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Last24hAlerts timeline={timeline} />
              <ActivityBySeverity severity={severity} />
              <RiskByCategory categories={categories} />
              <TopRiskyModels models={models} />
              <PolicyCompliance summary={policySummary} />
              <RagActivity />
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  )
}
