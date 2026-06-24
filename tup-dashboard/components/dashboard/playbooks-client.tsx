"use client"

import React, { useState, useCallback, useEffect, useMemo } from "react"
import { Settings, AlertTriangle } from "lucide-react"
import { type Playbook, type PlaybookStep } from "@/lib/tup-data"
import { cn, fmtTs } from "@/lib/utils"
import { PlaybookDetailModal } from "@/components/dashboard/playbook-detail-modal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { API_BASE, authFetch } from "@/lib/api-client"

// ── Color maps ────────────────────────────────────────────────────────────────

type SeverityLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"

const SEV_CLS: Record<SeverityLevel, string> = {
  CRITICAL: "border-destructive/30 bg-destructive/10 text-destructive",
  HIGH:     "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]",
  MEDIUM:   "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]",
  LOW:      "border-border bg-muted text-muted-foreground",
}

function severityLevel(threshold: number): SeverityLevel {
  if (threshold >= 14) return "CRITICAL"
  if (threshold >= 12) return "HIGH"
  if (threshold >= 7)  return "MEDIUM"
  return "LOW"
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[6px] border border-white/[0.08] bg-card px-4 py-3">
      <span className="font-sans text-xs text-muted-foreground">{label}</span>
      <span className="font-heading text-2xl font-bold leading-none text-foreground">{value}</span>
    </div>
  )
}

function PlaybookCard({ playbook, onOpen }: { playbook: Playbook; onOpen: () => void }) {
  const level = severityLevel(playbook.severity_threshold)

  return (
    <div className="flex flex-col rounded-[6px] border border-white/[0.08] bg-card transition-colors hover:bg-white/[0.02]">
      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* Title + ID */}
        <div className="flex flex-col gap-0.5">
          <span className="font-heading text-sm font-semibold text-foreground">{playbook.title}</span>
          <span className="font-mono text-[10px] text-muted-foreground">{playbook.id}</span>
        </div>

        {/* Trigger rules */}
        <div className="flex flex-col gap-1">
          <span className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Trigger Rules
          </span>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {playbook.trigger_rules.map((r) => (
              <span key={r} className="font-mono text-xs text-foreground/60">{r}</span>
            ))}
          </div>
        </div>

        {/* Meta row */}
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="outline" className={cn("rounded-[4px] font-mono text-[10px] font-semibold", SEV_CLS[level])}>
            {level} {playbook.severity_threshold}+
          </Badge>

          <span className="flex items-center gap-1.5 font-sans text-xs text-muted-foreground">
            <Settings size={11} />
            {playbook.step_count} steps
          </span>

          <span className="flex items-center gap-1.5 font-sans text-xs font-medium text-primary">
            <span className="size-1.5 shrink-0 rounded-full bg-primary" />
            Active
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-border">
        <Button
          variant="ghost"
          className="w-full justify-start rounded-none rounded-b-[6px] px-4 py-2.5 font-sans text-xs text-muted-foreground hover:text-foreground"
          onClick={onOpen}
        >
          View Steps
        </Button>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function PlaybooksClient() {
  const [data, setData]         = useState<Playbook[]>([])
  const [loading, setLoading]   = useState(true)
  const [apiError, setApiError] = useState(false)
  const [selected, setSelected] = useState<Playbook | null>(null)

  const loadData = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/playbooks`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      const raw: Array<Omit<Playbook, "last_triggered"> & { steps: PlaybookStep[] }> = await res.json()
      setData(raw.map((p) => ({ ...p, last_triggered: "" })))
      setApiError(false)
    } catch {
      setApiError(true)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const stats = useMemo(() => {
    if (data.length === 0) return { loaded: 0, executions: "—", lastTriggered: "—" }
    const latestTs = data.map((p) => p.last_triggered).filter(Boolean).sort().at(-1)
    return {
      loaded: data.length,
      executions: "—",
      lastTriggered: latestTs ? fmtTs(latestTs) : "—",
    }
  }, [data])

  return (
    <div className="flex flex-col gap-4">
      {/* Page header */}
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-xl font-bold text-foreground">Playbooks</h1>
        <p className="font-sans text-xs text-muted-foreground">
          Automated response procedures triggered by security rules — <span className="text-primary">TUP Enterprise</span>
        </p>
      </div>

      {apiError && (
        <div className="flex items-center gap-3 rounded-[6px] border border-[#FFB020]/30 bg-[#FFB020]/5 px-4 py-3">
          <AlertTriangle size={13} className="shrink-0 text-[#FFB020]" />
          <span className="font-sans text-xs text-[#FFB020]">Manager unreachable — cached data</span>
        </div>
      )}

      {/* Stats strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Playbooks Loaded" value={loading ? "—" : String(stats.loaded)} />
        <StatCard label="Total Executions" value={loading ? "—" : String(stats.executions)} />
        <StatCard label="Last Triggered"   value={loading ? "—" : stats.lastTriggered} />
      </div>

      {/* Card grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-[6px] border border-border bg-card" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <div className="flex size-12 items-center justify-center rounded-[6px] border border-border bg-card">
            <Settings size={20} className="text-muted-foreground" />
          </div>
          <p className="font-heading text-base font-semibold text-foreground">Active response playbooks — TUP Enterprise</p>
          <p className="max-w-md font-sans text-xs text-muted-foreground">
            TUP OSS is a SIEM: it detects and alerts, a human decides. Automated response
            (block, quarantine, key revocation) runs in the data plane with TUP Enterprise.
            Detection rules are live now under <span className="font-mono text-foreground/70">Rules</span>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.map((pb) => (
            <PlaybookCard key={pb.id} playbook={pb} onOpen={() => setSelected(pb)} />
          ))}
        </div>
      )}

      {selected && (
        <PlaybookDetailModal playbook={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
