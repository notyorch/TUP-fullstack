"use client"

import React, { useState, useMemo, useCallback, useEffect } from "react"
import { X, Copy, Check, ChevronDown, ChevronRight, Search, SlidersHorizontal } from "lucide-react"
import { EmptyDataState } from "@/components/dashboard/live-data-banner"
import { DemoActivityModal } from "@/components/dashboard/demo-activity-modal"
import { EventsBy24hBar } from "@/components/dashboard/charts"
import { cn, fmtTs } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import type { ApiEvent, ApiRetrievalChunk } from "@/lib/tup-api"

// ── Types ─────────────────────────────────────────────────────────────────────

type SeverityLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"

type AlertRow = {
  id: string
  event_id: string
  rule_id: string
  severity: number
  severity_label: SeverityLevel
  title: string
  model_id: string
  source: string
  session_id?: string
  timestamp: string
  owasp_mapping: string
  mitre_atlas: string
  category: string
  action: string
  matched_field: string
  matched_value: string
  behavior?: string
  correlation?: boolean
}

// ── Constants ─────────────────────────────────────────────────────────────────

const OWASP_NAMES: Record<string, string> = {
  LLM01: "Prompt Injection",
  LLM02: "Sensitive Info Disclosure",
  LLM03: "Supply Chain",
  LLM04: "Data & Model Poisoning",
  LLM05: "Improper Output Handling",
  LLM06: "Excessive Agency",
  LLM07: "System Prompt Leakage",
  LLM08: "Vector & Embedding Weaknesses",
  LLM09: "Misinformation",
  LLM10: "Unbounded Consumption",
}

const MITRE_NAMES: Record<string, string> = {
  "AML.T0054": "LLM Prompt Injection",
  "AML.T0024": "Exfiltration via Inference API",
  "AML.T0048": "Unsafe Content Generation",
  "AML.T0043": "Craft Adversarial Data",
}

const SOURCE_COLORS: Record<string, string> = {
  ollama:    "#8B7CF6",
  bedrock:   "#FFB020",
  openai:    "#00F5A0",
  anthropic: "#FF4D6D",
  groq:      "#4D8AFF",
  nim:       "#76B900",
  rag:       "#00F5A0",
}

const SOURCE_LABEL: Record<string, string> = {
  ollama: "Ollama", bedrock: "Bedrock", openai: "OpenAI",
  anthropic: "Anthropic", groq: "Groq", nim: "NVIDIA NIM", rag: "RAG",
}

const SEV_OPTIONS = [
  { value: "all", label: "All Severity" },
  { value: "CRITICAL", label: "Critical" },
  { value: "HIGH", label: "High" },
  { value: "MEDIUM", label: "Medium" },
  { value: "LOW", label: "Low" },
]

const OWASP_OPTIONS = [
  { value: "all",   label: "All OWASP" },
  { value: "LLM01", label: "LLM01 · Prompt Injection" },
  { value: "LLM02", label: "LLM02 · Sensitive Info" },
  { value: "LLM03", label: "LLM03 · Supply Chain" },
  { value: "LLM04", label: "LLM04 · Data Poisoning" },
  { value: "LLM05", label: "LLM05 · Output Handling" },
  { value: "LLM06", label: "LLM06 · Excessive Agency" },
  { value: "LLM07", label: "LLM07 · System Prompt" },
  { value: "LLM08", label: "LLM08 · Embeddings" },
  { value: "LLM09", label: "LLM09 · Misinformation" },
  { value: "LLM10", label: "LLM10 · Consumption" },
]

// ── Data helpers ──────────────────────────────────────────────────────────────

function severityLabel(s: number): SeverityLevel {
  if (s >= 14) return "CRITICAL"
  if (s >= 12) return "HIGH"
  if (s >= 7)  return "MEDIUM"
  return "LOW"
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeApiAlert(a: any, idx: number): AlertRow {
  const owasp: string = a.owasp_mapping ?? ""
  const id = (a.alert_id ?? a.id ?? "").toString().trim() || `api-alert-${idx}`
  return {
    id,
    event_id:      (a.event_id ?? "").toString(),
    rule_id:       a.rule_id ?? "",
    severity:      a.severity ?? 0,
    severity_label: severityLabel(a.severity ?? 0),
    title:         a.title ?? "",
    model_id:      a.model_id ?? "",
    source:        a.source ?? "unknown",
    session_id:    a.session_id ?? undefined,
    timestamp:     a.timestamp ?? "",
    owasp_mapping: owasp,
    mitre_atlas:   a.mitre_atlas ?? "",
    category:      OWASP_NAMES[owasp] ?? owasp,
    action:        a.action ?? "log",
    matched_field: a.matched_field ?? "",
    matched_value: a.matched_value ?? "",
    behavior:      a.behavior ?? undefined,
    correlation:   a.correlation ?? false,
  }
}

// ── Visual helpers ────────────────────────────────────────────────────────────

const SEV_CLS: Record<SeverityLevel, string> = {
  CRITICAL: "border-destructive/30 bg-destructive/10 text-destructive",
  HIGH:     "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]",
  MEDIUM:   "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]",
  LOW:      "border-border bg-muted text-muted-foreground",
}

const ACTION_CLS: Record<string, string> = {
  block:      "border-destructive/30 bg-destructive/10 text-destructive",
  quarantine: "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]",
  notify:     "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]",
}

function SeverityBadge({ level, score }: { level: SeverityLevel; score: number }) {
  return (
    <Badge variant="outline" className={cn("rounded-[6px] font-sans text-[10px] font-semibold tabular-nums", SEV_CLS[level])}>
      {level} · {score}
    </Badge>
  )
}

function ActionBadge({ action }: { action: string }) {
  return (
    <Badge variant="outline" className={cn("rounded-[6px] font-sans text-[10px] uppercase", ACTION_CLS[action] ?? "border-border bg-muted text-muted-foreground")}>
      {action || "log"}
    </Badge>
  )
}

function ModelDot({ model_id, source }: { model_id: string; source: string }) {
  const color = SOURCE_COLORS[source] ?? "#6B7570"
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="font-mono text-xs text-muted-foreground">{model_id}</span>
    </span>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = (e: React.MouseEvent) => {
    e.stopPropagation()
    navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button type="button" onClick={copy} aria-label="Copy"
      className="ml-1 shrink-0 text-muted-foreground transition-colors hover:text-primary">
      {copied ? <Check size={10} /> : <Copy size={10} />}
    </button>
  )
}

function FilterSelect({ value, onChange, options }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 cursor-pointer appearance-none rounded-[6px] border border-border bg-card pl-3 pr-7 font-sans text-xs text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={11} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}

function SkeletonRow() {
  return (
    <tr className="border-b border-border">
      {[70, 180, 110, 140, 80, 120, 60].map((w, i) => (
        <td key={i} className="px-4 py-3.5">
          <div className="h-3 animate-pulse rounded-[4px] bg-secondary" style={{ width: w }} />
        </td>
      ))}
    </tr>
  )
}

// ── JSON Highlighter ──────────────────────────────────────────────────────────

function JsonLine({ line }: { line: string }) {
  const m = line.match(/^(\s*)("[\w@.:_ -]+")\s*:\s*(.+)$/)
  if (m) {
    const [, indent, key, rest] = m
    const t = rest.replace(/,$/, "").trim()
    const valCls =
      t === "null" || t === "true" || t === "false" ? "text-[#FFB020]" :
      !isNaN(Number(t)) ? "text-[#4D8AFF]" : "text-primary"
    return (
      <span>
        {indent}
        <span className="text-muted-foreground">{key}</span>
        <span className="text-muted-foreground/50">: </span>
        <span className={valCls}>{rest}</span>
      </span>
    )
  }
  return <span className="text-muted-foreground">{line}</span>
}

// ── Detail panel (slide-over) ─────────────────────────────────────────────────

function AlertDetailPanel({ alert, onClose }: { alert: AlertRow; onClose: () => void }) {
  const [jsonOpen, setJsonOpen] = useState(false)
  const [retrievalChunks, setRetrievalChunks] = useState<ApiRetrievalChunk[]>([])
  const owaspName = OWASP_NAMES[alert.owasp_mapping] ?? alert.owasp_mapping
  const mitreName = MITRE_NAMES[alert.mitre_atlas] ?? null
  const isRagAlert =
    alert.matched_field.includes("rag") ||
    alert.rule_id.includes("rag") ||
    (alert.rule_id.includes("atlas-00") && /rag|retrieval/i.test(alert.title))

  useEffect(() => {
    if (!alert.event_id) return
    let cancelled = false
    ;(async () => {
      try {
        const { API_BASE, authFetch } = await import("@/lib/api-client")
        const res = await authFetch(`${API_BASE}/api/v1/events?limit=200`, {
          signal: AbortSignal.timeout(3000),
        })
        if (!res.ok) return
        const events = (await res.json()) as ApiEvent[]
        if (cancelled) return
        const event = events.find((e) => e.event_id === alert.event_id)
        setRetrievalChunks(event?.retrieval_context ?? [])
      } catch {
        if (!cancelled) setRetrievalChunks([])
      }
    })()
    return () => { cancelled = true }
  }, [alert.event_id])

  function SectionLabel({ children }: { children: React.ReactNode }) {
    return (
      <p className="mb-3 font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {children}
      </p>
    )
  }

  function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
      <div className="flex flex-col gap-1">
        <span className="font-sans text-[10px] font-medium text-muted-foreground">{label}</span>
        <div className="font-mono text-xs text-foreground/80">{children}</div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex" style={{ animation: "tup-fade-in 120ms ease both" }}>
      <div className="flex-1 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className="flex w-[520px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-card"
        style={{ animation: "tup-slide-right 160ms cubic-bezier(0.16,1,0.3,1) both" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5">
          <div className="flex flex-col gap-2.5">
            <SeverityBadge level={alert.severity_label} score={alert.severity} />
            <h2 className="font-heading text-base font-semibold leading-snug text-foreground">
              {alert.title}
            </h2>
            <span className="font-mono text-xs text-muted-foreground">{fmtTs(alert.timestamp)}</span>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} className="mt-0.5 shrink-0">
            <X />
          </Button>
        </div>

        <Separator />

        {/* Identifiers */}
        <div className="px-6 py-5">
          <SectionLabel>Identifiers</SectionLabel>
          <div className="flex flex-col gap-3">
            {([
              ["Alert ID",   alert.id,             true],
              ["Rule",       alert.rule_id,         false],
              ["Session",    alert.session_id ?? "—", !!(alert.session_id)],
              ["Model",      alert.model_id,        false],
              ["Source",     alert.source,          false],
              ["Category",   alert.category,        false],
            ] as [string, string, boolean][]).map(([k, v, copyable]) => (
              <Field key={k} label={k}>
                <div className="flex items-center gap-1">
                  <span className="break-all">{v}</span>
                  {copyable && <CopyButton text={v} />}
                </div>
              </Field>
            ))}
          </div>
        </div>

        <Separator />

        {/* OWASP */}
        <div className="px-6 py-5">
          <SectionLabel>OWASP LLM Top 10</SectionLabel>
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#8B7CF6]/20 bg-[#8B7CF6]/10 px-3 py-2">
            <span className="font-mono text-xs font-semibold text-[#8B7CF6]">{alert.owasp_mapping}</span>
            <span className="text-muted-foreground/40">—</span>
            <span className="font-sans text-xs text-[#8B7CF6]/80">{owaspName}</span>
          </div>
        </div>

        {/* MITRE */}
        {alert.mitre_atlas && (
          <>
            <Separator />
            <div className="px-6 py-5">
              <SectionLabel>MITRE ATT&CK for AI</SectionLabel>
              <div className="flex items-center gap-3 rounded-[6px] border border-border bg-secondary px-3 py-2.5">
                <span className="font-mono text-xs font-semibold text-[#4D8AFF]">{alert.mitre_atlas}</span>
                {mitreName && <span className="font-sans text-xs text-muted-foreground">{mitreName}</span>}
              </div>
            </div>
          </>
        )}

        <Separator />

        {/* Detection Evidence */}
        <div className="px-6 py-5">
          <SectionLabel>Detection Evidence</SectionLabel>
          <div className="flex flex-col gap-3">
            <Field label="Matched Field">
              <span>{alert.matched_field || "—"}</span>
            </Field>
            <Field label="Matched Value">
              <span className="break-all">{alert.matched_value || "—"}</span>
            </Field>
            {alert.behavior && (
              <Field label="Behavior">
                <span>{alert.behavior.replace(/_/g, " ")}</span>
              </Field>
            )}
            <div className="flex flex-col gap-1">
              <span className="font-sans text-[10px] font-medium text-muted-foreground">Response Action</span>
              <ActionBadge action={alert.action} />
            </div>
          </div>
        </div>

        {(isRagAlert || retrievalChunks.length > 0) && (
          <>
            <Separator />
            <div className="px-6 py-5">
              <SectionLabel>Retrieved Context</SectionLabel>
              {retrievalChunks.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {retrievalChunks.map((chunk) => (
                    <div
                      key={chunk.chunk_id}
                      className="rounded-[6px] border border-border bg-background px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[#8B7CF6]">{chunk.chunk_id}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          score {chunk.score.toFixed(2)}
                        </span>
                      </div>
                      <p className="mt-1 font-sans text-[10px] text-muted-foreground">{chunk.source}</p>
                      {chunk.content_preview && (
                        <p className="mt-2 font-mono text-[10px] leading-relaxed text-foreground/70">
                          {chunk.content_preview}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-sans text-xs text-muted-foreground">
                  RAG alert — chunk metadata will appear when the collector attaches retrieval_context.
                </p>
              )}
            </div>
          </>
        )}

        <Separator />

        {/* Raw JSON */}
        <div className="px-6 py-5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setJsonOpen((v) => !v)}
            className="w-full justify-between text-muted-foreground"
          >
            <span className="font-sans text-xs">Raw Event JSON</span>
            {jsonOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </Button>
          {jsonOpen && (
            <div className="mt-2 overflow-auto rounded-[6px] border border-border bg-background p-3">
              <pre className="font-mono text-[10.5px] leading-relaxed">
                {JSON.stringify(alert, null, 2).split("\n").map((line, i) => (
                  <div key={i}><JsonLine line={line} /></div>
                ))}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-[6px] border border-white/[0.08] bg-card px-5 py-4">
      <span className="font-sans text-xs text-muted-foreground">{label}</span>
      <span className={cn("font-heading text-2xl font-bold leading-none", accent ?? "text-foreground")}>
        {value}
      </span>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function AlertsClient() {
  const [alerts, setAlerts]     = useState<AlertRow[]>([])
  const [loading, setLoading]   = useState(true)
  const [apiError, setApiError] = useState(false)
  const [selected, setSelected] = useState<AlertRow | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)

  const [sevFilter,    setSevFilter]    = useState("all")
  const [sourceFilter, setSourceFilter] = useState("all")
  const [owaspFilter,  setOwaspFilter]  = useState("all")
  const [searchQuery,  setSearchQuery]  = useState("")

  const loadData = useCallback(async () => {
    const { API_BASE: base, authFetch } = await import("@/lib/api-client")
    try {
      const res = await authFetch(`${base}/api/v1/alerts`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any[] = await res.json()
      setAlerts(raw.map((a, i) => normalizeApiAlert(a, i)))
      setApiError(false)
    } catch {
      setApiError(true)
      setAlerts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
    const id = setInterval(loadData, 30_000)
    return () => clearInterval(id)
  }, [loadData])

  const sourceOptions = useMemo(() => {
    const seen = [...new Set(alerts.map((a) => a.source))].filter(Boolean)
    return [
      { value: "all", label: "All Sources" },
      ...seen.map((s) => ({ value: s, label: SOURCE_LABEL[s] ?? s })),
    ]
  }, [alerts])

  const filtered = useMemo(() => alerts.filter((a) => {
    if (sevFilter !== "all" && a.severity_label !== sevFilter) return false
    if (sourceFilter !== "all" && a.source !== sourceFilter) return false
    if (owaspFilter !== "all" && a.owasp_mapping !== owaspFilter) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      if (!a.title.toLowerCase().includes(q) && !a.rule_id.toLowerCase().includes(q)) return false
    }
    return true
  }), [alerts, sevFilter, sourceFilter, owaspFilter, searchQuery])

  const filteredTimeline = useMemo(() => {
    const map: Record<string, number> = {}
    for (const a of filtered) {
      const h = String(new Date(a.timestamp).getHours()).padStart(2, "0")
      map[h] = (map[h] ?? 0) + 1
    }
    return Object.entries(map).map(([hour, count]) => ({ hour, count }))
  }, [filtered])

  const stats = useMemo(() => {
    const cutoff24h = new Date(Date.now() - 24 * 60 * 60e3)
    return {
      total:      filtered.length,
      critical:   filtered.filter((a) => a.severity_label === "CRITICAL").length,
      last24h:    filtered.filter((a) => new Date(a.timestamp) >= cutoff24h).length,
      correlated: filtered.filter((a) => a.correlation).length,
    }
  }, [filtered])

  const isFiltered = sevFilter !== "all" || sourceFilter !== "all" || owaspFilter !== "all" || searchQuery !== ""

  const clearFilters = () => {
    setSevFilter("all"); setSourceFilter("all"); setOwaspFilter("all"); setSearchQuery("")
  }

  return (
    <div className="flex flex-col gap-5">

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-white/[0.08] bg-card px-4 py-3">
        <SlidersHorizontal size={13} className="shrink-0 text-muted-foreground" />
        <FilterSelect value={sourceFilter} onChange={setSourceFilter} options={sourceOptions} />
        <FilterSelect value={sevFilter}    onChange={setSevFilter}    options={SEV_OPTIONS} />
        <FilterSelect value={owaspFilter}  onChange={setOwaspFilter}  options={OWASP_OPTIONS} />
        <div className="relative flex min-w-[180px] flex-1 items-center">
          <Search size={12} className="pointer-events-none absolute left-3 text-muted-foreground" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title or rule…"
            className="h-8 rounded-[6px] pl-8 font-sans text-xs"
          />
        </div>
        {isFiltered && (
          <Button variant="ghost" size="sm" onClick={clearFilters}
            className="text-muted-foreground hover:text-destructive">
            <X data-icon="inline-start" size={11} /> Clear
          </Button>
        )}
      </div>

      {/* 24h chart */}
      <EventsBy24hBar timeline={loading ? undefined : filteredTimeline} />

      {/* API error */}
      {apiError && (
        <div className="flex items-center gap-3 rounded-[6px] border border-[#FFB020]/20 bg-[#FFB020]/5 px-4 py-3">
          <span className="font-sans text-sm text-[#FFB020]">
            Manager unreachable — check that the TUP manager is running.
          </span>
        </div>
      )}

      {/* Stat strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Alerts" value={String(stats.total)} />
        <StatCard label="Critical"     value={String(stats.critical)}   accent="text-destructive" />
        <StatCard label="Last 24h"     value={String(stats.last24h)} />
        <StatCard label="Correlated"   value={String(stats.correlated)} accent="text-[#8B7CF6]" />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-[6px] border border-white/[0.08]">
        <table className="w-full min-w-[860px] border-collapse">
          <thead>
            <tr className="border-b border-border bg-card">
              {["Severity", "Title", "Rule", "Model", "Session", "Time", "Action"].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  {isFiltered ? (
                    <div className="flex flex-col items-center gap-2 py-16 text-center">
                      <p className="font-heading text-sm font-semibold text-foreground">No matching alerts</p>
                      <p className="font-sans text-xs text-muted-foreground">
                        Adjust filters or{" "}
                        <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={clearFilters}>
                          clear all
                        </button>
                        {" "}to see more results.
                      </p>
                    </div>
                  ) : (
                    <EmptyDataState
                      title="No alerts detected"
                      description="Your monitored models are clean. Alerts appear here as soon as a rule triggers."
                      onOpenDemo={() => setDemoOpen(true)}
                    />
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((alert) => (
                <tr
                  key={alert.id}
                  onClick={() => setSelected(alert)}
                  className={cn(
                    "cursor-pointer border-b border-border transition-colors hover:bg-white/[0.03]",
                    alert.severity_label === "CRITICAL" && "bg-destructive/[0.03]"
                  )}
                >
                  <td className="px-4 py-3">
                    <SeverityBadge level={alert.severity_label} score={alert.severity} />
                  </td>
                  <td className="max-w-[220px] px-4 py-3">
                    <span className="font-sans text-sm font-medium text-foreground">{alert.title}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-[4px] border border-border bg-secondary px-2 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                      {alert.rule_id}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ModelDot model_id={alert.model_id} source={alert.source} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center">
                      <span className="font-mono text-xs text-muted-foreground">
                        {alert.session_id ? alert.session_id.slice(0, 8) : "—"}
                      </span>
                      {alert.session_id && <CopyButton text={alert.session_id} />}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-muted-foreground">{fmtTs(alert.timestamp)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <ActionBadge action={alert.action} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && filtered.length > 0 && (
        <p className="font-sans text-xs text-muted-foreground">
          {filtered.length} alert{filtered.length !== 1 ? "s" : ""}
          {filtered.length !== alerts.length && ` (filtered from ${alerts.length})`}
        </p>
      )}

      {selected && <AlertDetailPanel alert={selected} onClose={() => setSelected(null)} />}
      <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  )
}
