import { type Kpi } from "@/lib/tup-data"
import { type ApiStats } from "@/lib/tup-api"
import { ragRiskTone } from "@/lib/rag-utils"
import { cn } from "@/lib/utils"

const EMPTY_KPIS: Kpi[] = [
  { title: "AI Posture Score",   value: "—", sub: "connecting…",    tone: "muted" },
  { title: "Active agents",      value: "—", sub: "see models page", tone: "muted" },
  { title: "Active models",      value: "—", sub: "connecting…",    tone: "muted" },
  { title: "Open alerts",        value: "—", sub: "connecting…",    tone: "muted" },
  { title: "Policy violations",  value: "—", sub: "connecting…",    tone: "muted" },
  { title: "RAG Risk",           value: "—", sub: "connecting…",    tone: "muted" },
]

function statsToKpis(s: ApiStats): Kpi[] {
  const ragRisk = s.rag_risk.charAt(0).toUpperCase() + s.rag_risk.slice(1)
  const ragTone = ragRiskTone(s.rag_risk)
  return [
    { title: "AI Posture Score",  value: String(s.posture_score),    sub: "Live reading",    tone: "up" },
    { title: "Active agents",     value: "—",                        sub: "see models page", tone: "muted" },
    { title: "Active models",     value: String(s.active_models),    sub: "detected",        tone: "muted" },
    { title: "Open alerts",       value: String(s.open_alerts),      sub: `${s.critical_alerts} critical`, tone: "danger" },
    { title: "Policy violations", value: String(s.policy_violations), sub: "blocked events", tone: "danger" },
    { title: "RAG Risk",          value: ragRisk,                    sub: "retrieval posture", tone: "muted",
      valueTone: ragTone === "danger" ? "danger" : ragTone === "warning" ? "warning" : "default" },
  ]
}

function valueSize(maxLen: number): string {
  if (maxLen >= 7) return "text-2xl sm:text-3xl"
  if (maxLen >= 5) return "text-3xl sm:text-4xl"
  if (maxLen >= 3) return "text-4xl sm:text-5xl"
  return "text-5xl sm:text-6xl"
}

export function MetricCards({ stats }: { stats?: ApiStats | null }) {
  const items: Kpi[] = stats ? statsToKpis(stats) : EMPTY_KPIS
  const maxLen = Math.max(...items.map((k) => k.value.length))
  const sizeCls = valueSize(maxLen)

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {items.map((kpi, i) => (
        <div
          key={kpi.title}
          className="flex flex-col justify-between gap-4 rounded-[6px] border border-white/[0.08] bg-card px-5 py-4"
          style={{
            animation: `tup-fade-up 0.4s cubic-bezier(0.22,1,0.36,1) both`,
            animationDelay: `${i * 55}ms`,
          }}
        >
          <span className="font-sans text-xs font-medium text-muted-foreground">{kpi.title}</span>
          <span
            className={cn(
              "font-heading font-bold leading-none tracking-tight",
              sizeCls,
              kpi.valueTone === "danger" ? "text-destructive" : kpi.valueTone === "warning" ? "text-[#FFB020]" : "text-foreground",
            )}
          >
            {kpi.value}
          </span>
          <span
            className={cn(
              "font-sans text-xs",
              kpi.tone === "up"     && "text-primary",
              kpi.tone === "danger" && "text-destructive",
              kpi.tone === "muted"  && "text-muted-foreground",
            )}
          >
            {kpi.sub}
          </span>
        </div>
      ))}
    </div>
  )
}
