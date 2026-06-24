// ── Types ─────────────────────────────────────────────────────────────────────

export type TUPAlert = {
  alert_id: string
  event_id: string
  rule_id: string
  title: string
  severity: number
  owasp_mapping: string
  mitre_atlas: string
  matched_field: string
  matched_value: string
  action: string
  source: string
  model_id: string
  timestamp: string
  canonical_key?: string
  nickname?: string
  display_name?: string
}

export type DiscoverEvent = {
  event_id: string
  session_id: string
  timestamp: string
  source: "ollama" | "bedrock"
  model_id: string
  system_prompt: string | null
  prompt: string
  response: string
  tool_calls: string[]
  latency_ms: number
  token_count: { input: number; output: number; total: number }
  metadata: { framework: string; collector_version: string; host: string }
  alerts: TUPAlert[]
}

// ── Shared color palette (used by ECharts — never hardcode hex in components) ─

export const palette = {
  emerald: "#00F5A0",
  rose:    "#FF4D6D",
  amber:   "#FFB020",
  purple:  "#8B7CF6",
  blue:    "#4D8AFF",
  grid:    "#232B27",
  axis:    "#6B7570",
  card:    "#111613",
}

// ── Sidebar navigation ────────────────────────────────────────────────────────

export type NavItem = {
  label: string
  highlight?: "active" | "accent"
  href?: string
  badge?: string
}

export type NavSection = {
  title: string
  items: NavItem[]
  collapsible?: boolean
  adminOnly?: boolean
}

export const navSections: NavSection[] = [
  {
    title: "Monitoring",
    items: [
      { label: "Overview", href: "/" },
      { label: "Alerts",   href: "/discover" },
    ],
  },
  { title: "Incident Mgmt", items: [] },
  {
    title: "AI Assets",
    items: [
      { label: "Models",  href: "/models" },
      { label: "Sources", href: "/sources" },
    ],
  },
  { title: "Automation", items: [] },
  {
    title: "Strategy",
    items: [
      { label: "Rule Sandbox",       href: "/sandbox" },
      { label: "Framework Coverage", href: "/framework" },
      { label: "Playbooks",          href: "/playbooks" },
    ],
  },
  {
    title: "System",
    items: [
      { label: "System Health", href: "/system-health" },
      { label: "Audit Log",     href: "/audit-log" },
    ],
  },
  {
    title: "Platform",
    items: [
      { label: "Admin Panel", href: "/admin" },
    ],
    adminOnly: true,
  },
]

// ── KPI card type (used by metric-cards component) ────────────────────────────

export type Kpi = {
  title: string
  value: string
  sub: string
  tone?: "up" | "danger" | "muted"
  valueTone?: "default" | "danger" | "warning"
}

// ── Playbook types (used by playbooks-client and playbook-detail-modal) ───────

export type PlaybookStep = {
  step_number: number
  action_type: "log_event" | "tag_session" | "notify" | "quarantine" | "review"
  description: string
  condition?: string
}

export type Playbook = {
  id: string
  title: string
  trigger_rules: string[]
  severity_threshold: number
  step_count: number
  last_triggered: string
  steps: PlaybookStep[]
}
