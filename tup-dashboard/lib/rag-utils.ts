import type { ApiEvent, ApiRagTimelinePoint } from "@/lib/tup-api"

export function hasRetrievalContext(event: ApiEvent): boolean {
  return Array.isArray(event.retrieval_context) && event.retrieval_context.length > 0
}

export function buildRagTimelineFromEvents(events: ApiEvent[]): ApiRagTimelinePoint[] {
  const counts = new Map<string, number>()
  for (const event of events) {
    if (!hasRetrievalContext(event)) continue
    const hour = new Date(event.timestamp).getHours()
    const key = String(hour).padStart(2, "0")
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, count]) => ({ hour, count }))
}

export function totalRetrievalChunks(events: ApiEvent[]): number {
  return events.reduce((sum, e) => sum + (e.retrieval_context?.length ?? 0), 0)
}

export function ragRiskTone(risk: string): "default" | "warning" | "danger" {
  const v = risk.toLowerCase()
  if (v === "nominal" || v === "low" || v === "none") return "default"
  if (v === "medium" || v === "elevated") return "warning"
  return "danger"
}
