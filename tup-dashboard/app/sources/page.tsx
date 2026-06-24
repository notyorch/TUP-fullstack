import { cookies } from "next/headers"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { LiveDataBanner } from "@/components/dashboard/live-data-banner"
import { fetchModels, fetchHealth, type ApiModel, type ApiHealth } from "@/lib/tup-api"
import { Database, Cpu, Activity, Radio } from "lucide-react"

export const metadata = { title: "Sources · TUP" }

const STALE_THRESHOLD_MS = 5 * 60 * 1000

const SEV_COLOR: Record<string, string> = {
  CRITICAL: "#FF4D6D",
  HIGH:     "#FFB020",
  MEDIUM:   "#4D8AFF",
  LOW:      "#00F5A0",
}

function severityHex(s: number): string {
  if (s >= 14) return SEV_COLOR.CRITICAL
  if (s >= 12) return SEV_COLOR.HIGH
  if (s >= 7)  return SEV_COLOR.MEDIUM
  return SEV_COLOR.LOW
}

function severityLabel(s: number): string {
  if (s >= 14) return "CRITICAL"
  if (s >= 12) return "HIGH"
  if (s >= 7)  return "MEDIUM"
  return "LOW"
}

const PROVIDER_META: Record<string, { label: string; color: string; collector: string | null }> = {
  ollama:    { label: "Ollama",      color: "#8B7CF6", collector: "OllamaCollector" },
  nvidia:    { label: "NVIDIA NIM",  color: "#76B900", collector: "NvidiaCollector" },
  bedrock:   { label: "AWS Bedrock", color: "#FFB020", collector: "BedrockCollector" },
  openai:    { label: "OpenAI",      color: "#00F5A0", collector: null },
  anthropic: { label: "Anthropic",   color: "#FF4D6D", collector: null },
  groq:      { label: "Groq",        color: "#4D8AFF", collector: null },
  nim:       { label: "NVIDIA NIM",  color: "#76B900", collector: null },
  rag:       { label: "RAG Pipeline", color: "#00F5A0", collector: null },
}

export default async function SourcesPage() {
  const token = (await cookies()).get("tup_access")?.value
  const [models, health] = await Promise.all([
    fetchModels(token),
    fetchHealth(token),
  ])

  const liveModels: ApiModel[] = models ?? []
  const liveHealth: ApiHealth | null = health

  const bySource = new Map<string, ApiModel[]>()
  for (const m of liveModels) {
    if (!bySource.has(m.source)) bySource.set(m.source, [])
    bySource.get(m.source)!.push(m)
  }

  const totalEvents = liveModels.reduce((s, m) => s + m.event_count, 0)
  const now = Date.now()

  return (
    <DashboardShell title="Sources">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
        <LiveDataBanner />

        {/* KPIs */}
        <div className="flex flex-wrap items-center divide-x divide-border rounded-[6px] border border-white/[0.08] bg-card">
          {[
            { v: bySource.size,                   l: "Data Sources", icon: <Radio size={14} /> },
            { v: liveModels.length,               l: "Models Seen",  icon: <Cpu size={14} /> },
            { v: totalEvents,                     l: "Total Events", icon: <Activity size={14} /> },
            { v: liveHealth?.registry_count ?? 0, l: "Registered",   icon: <Database size={14} /> },
          ].map(({ v, l, icon }) => (
            <div key={l} className="flex flex-1 flex-col items-center gap-1 px-4 py-4">
              <span className="text-muted-foreground">{icon}</span>
              <span className="font-heading text-xl font-semibold text-foreground">{v}</span>
              <span className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{l}</span>
            </div>
          ))}
        </div>

        {/* Data sources */}
        <div className="flex flex-col gap-3">
          <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Connected Data Sources
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...bySource.entries()].map(([source, sourceModels]) => {
              const meta = PROVIDER_META[source] ?? { label: source, color: "#6B7570", collector: null }
              const sourceEvents = sourceModels.reduce((s, m) => s + m.event_count, 0)
              const maxSev = Math.max(0, ...sourceModels.map((m) => m.max_severity))
              const mostRecentMs = Math.max(
                ...sourceModels.map((m) => (m.last_seen ? new Date(m.last_seen).getTime() : 0))
              )
              const isStale = mostRecentMs > 0 && now - mostRecentMs > STALE_THRESHOLD_MS
              const hasCollector = meta.collector !== null

              return (
                <div key={source} className="flex flex-col gap-3 rounded-[6px] border border-white/[0.08] bg-card p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-9 items-center justify-center rounded-[6px]"
                        style={{ backgroundColor: meta.color + "18", border: `1px solid ${meta.color}30` }}
                      >
                        <Radio size={15} style={{ color: meta.color }} />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-heading text-sm font-semibold text-foreground">{meta.label}</span>
                        <span
                          className="font-mono text-[10px]"
                          style={{ color: hasCollector ? "#6B7570" : "#FFB020" }}
                        >
                          {meta.collector ?? "no collector"}
                        </span>
                      </div>
                    </div>
                    {isStale ? (
                      <div className="flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-[#FFB020]" />
                        <span className="font-sans text-[10px] font-medium uppercase text-[#FFB020]">stale</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span
                          className="size-1.5 animate-pulse rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="font-sans text-[10px] font-medium uppercase text-muted-foreground">live</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-border pt-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-heading text-lg font-bold text-foreground">{sourceModels.length}</span>
                      <span className="font-sans text-[10px] text-muted-foreground">models</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-heading text-lg font-bold text-foreground">{sourceEvents}</span>
                      <span className="font-sans text-[10px] text-muted-foreground">events</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-heading text-lg font-bold" style={{ color: severityHex(maxSev) }}>
                        {maxSev > 0 ? severityLabel(maxSev) : "—"}
                      </span>
                      <span className="font-sans text-[10px] text-muted-foreground">max sev</span>
                    </div>
                  </div>

                  {/* Models under this source */}
                  <div className="flex flex-col gap-1.5 border-t border-border pt-3">
                    {sourceModels.map((m) => (
                      <div key={m.model_id} className="flex items-center gap-2">
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: severityHex(m.max_severity) }}
                        />
                        <span className="flex-1 truncate font-mono text-xs text-muted-foreground">
                          {m.display_name || m.model_id}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">{m.event_count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}

            {bySource.size === 0 && (
              <div className="col-span-full flex flex-col items-center gap-3 py-16 text-center">
                <div className="flex size-12 items-center justify-center rounded-[6px] border border-border bg-card">
                  <Radio size={20} className="text-muted-foreground" />
                </div>
                <p className="font-sans text-sm text-muted-foreground">
                  No data sources yet — send events to populate this page.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  )
}
