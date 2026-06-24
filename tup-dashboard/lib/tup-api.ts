const BASE =
  typeof window === "undefined"
    ? (process.env.TUP_API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_TUP_API ?? "http://localhost:55000")
    : (process.env.NEXT_PUBLIC_TUP_API ?? "http://localhost:55000")

function getClientToken(): string | undefined {
  if (typeof document === "undefined") return undefined
  const m = document.cookie.match(/(?:^|;\s*)tup_access=([^;]+)/)
  return m?.[1]
}

export type ApiStats = {
  posture_score: number
  active_models: number
  open_alerts: number
  critical_alerts: number
  policy_violations: number
  rag_risk: string
}

export type ApiTimelinePoint = { hour: string; count: number }

export type ApiSeverity = {
  critical: number
  high: number
  medium: number
  low: number
}

export type ApiCategoryPoint = { owasp_mapping: string; count: number }

async function apiFetch<T>(path: string, token?: string, timeoutMs = 3000): Promise<T | null> {
  try {
    const bearer = token ?? getClientToken()
    const ctrl = new AbortController()
    const id = setTimeout(() => ctrl.abort(), timeoutMs)
    const r = await fetch(`${BASE}${path}`, {
      signal: ctrl.signal,
      next: { revalidate: 5 },
      headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
    })
    clearTimeout(id)
    if (!r.ok) return null
    return r.json() as Promise<T>
  } catch {
    return null
  }
}

export type ApiRule = {
  id: string
  title: string
  level: number
  enabled: boolean
  match: { field: string }
  framework_mapping: {
    owasp_llm: string
    mitre_atlas: string
    nist_ai_rmf: string
    eu_ai_act: string
  }
  response: { action: string }
}

export type ApiAlert = {
  alert_id: string
  event_id: string
  rule_id: string
  title: string
  severity: number
  owasp_mapping: string
  mitre_atlas: string | null
  matched_field: string
  matched_value: string
  action: string
  source: string | null
  model_id: string | null
  timestamp: string
  behavior?: string | null
  correlation?: boolean | null
  correlated_events?: string[] | null
  distinct_patterns_matched?: number | null
}

export type ApiHealth = {
  status: string
  version: string
  event_count: number
  alert_count: number
  rules_count: number
  classifier_enabled?: boolean
  classifier_available?: boolean
  classifier_model?: string | null
  judge_enabled?: boolean
  detection_stack?: "full" | "l1_only"
  sentinel_status?: "connected" | "not_connected" | "disabled"
  sentinel_message?: string
  sentinel_connected?: boolean
  judge_status?: "connected" | "not_connected" | "disabled"
  judge_message?: string
  judge_connected?: boolean
  playbook_count: number
  session_count: number
  registry_count: number
  db_size_kb: number
  timestamp: string
}

export type ApiRetrievalChunk = {
  chunk_id: string
  source: string
  score: number
  content_preview?: string
}

export type ApiEvent = {
  event_id: string
  session_id: string
  timestamp: string
  source: string
  model_id: string
  system_prompt: string | null
  prompt: string
  response: string
  tool_calls: unknown[]
  latency_ms: number
  token_count: { input: number; output: number; total: number }
  metadata: { framework: string | null; collector_version: string; host: string | null }
  alerts: ApiAlert[]
  retrieval_context?: ApiRetrievalChunk[]
  canonical_key?: string
  nickname?: string
  display_name?: string
}

export type ApiRagTimelinePoint = { hour: string; count: number }

export type ApiModel = {
  source: string
  model_id: string
  event_count: number
  last_seen: string
  max_severity: number
  display_name: string
}

export type ApiPolicySummary = {
  allowed: number
  warned: number
  blocked: number
}

export const fetchStats = (token?: string) => apiFetch<ApiStats>("/api/v1/stats", token)
export const fetchTimeline = (token?: string) => apiFetch<ApiTimelinePoint[]>("/api/v1/events/timeline", token)
export const fetchSeverity = (token?: string) => apiFetch<ApiSeverity>("/api/v1/alerts/severity", token)
export const fetchByCategory = (token?: string) => apiFetch<ApiCategoryPoint[]>("/api/v1/alerts/by-category", token)
export const fetchRules = (token?: string) => apiFetch<ApiRule[]>("/api/v1/rules", token)
export const fetchModels = (token?: string) => apiFetch<ApiModel[]>("/api/v1/models", token)
export const fetchPolicySummary = (token?: string) => apiFetch<ApiPolicySummary>("/api/v1/stats/policy-summary", token)
export const fetchAlerts = (limit = 20, token?: string) => apiFetch<ApiAlert[]>(`/api/v1/alerts?limit=${limit}`, token)
export const fetchHealth = (token?: string) => apiFetch<ApiHealth>("/api/v1/health", token)
export const fetchEvents = (limit = 100, token?: string) => apiFetch<ApiEvent[]>(`/api/v1/events?limit=${limit}`, token)
