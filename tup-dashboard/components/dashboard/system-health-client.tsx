"use client"

import React, { useState, useEffect, useCallback } from "react"
import { RotateCw, Database, Server, Shield, FileWarning, Cpu, HardDrive, Clock, Check } from "lucide-react"
import { cn, fmtTs } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type { ApiHealth } from "@/lib/tup-api"
import { API_BASE, authFetch } from "@/lib/api-client"

function StatCard({
  icon,
  label,
  value,
  sub,
  accent = false,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  sub?: string
  accent?: boolean
}) {
  return (
    <div className="flex flex-col gap-3 rounded border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="font-sans text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          {label}
        </span>
        <span className={cn("text-muted-foreground", accent && "text-primary")}>
          {icon}
        </span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-2xl font-bold text-foreground">{value}</span>
        {sub && (
          <span className="font-sans text-xs text-muted-foreground">{sub}</span>
        )}
      </div>
    </div>
  )
}

function StatusDot({ ok }: { ok: boolean }) {
  return (
    <span
      className={cn(
        "inline-block size-2 rounded-full",
        ok ? "bg-primary animate-pulse" : "bg-destructive"
      )}
    />
  )
}

export function SystemHealthClient() {
  const [health, setHealth] = useState<ApiHealth | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const loadHealth = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await authFetch(`${API_BASE}/api/v1/health`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      setHealth(await res.json())
    } catch {
      setError(true)
      setHealth(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHealth()
    const id = setInterval(loadHealth, 10_000)
    return () => clearInterval(id)
  }, [loadHealth])

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <div className="flex size-11 items-center justify-center rounded border border-destructive/20 bg-destructive/5">
          <FileWarning size={18} className="text-destructive" />
        </div>
        <p className="font-sans text-sm font-semibold text-foreground">Manager unreachable</p>
        <p className="font-sans text-xs text-muted-foreground">
          Is the TUP manager running on :55000?
        </p>
        <Button variant="outline" size="sm" onClick={loadHealth} className="mt-1">
          <RotateCw data-icon="inline-start" />
          Retry
        </Button>
      </div>
    )
  }

  if (!health) {
    return (
      <div className="flex items-center justify-center py-20">
        <RotateCw size={18} className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  const isOk = health.status === "ok"
  const detectionFull = health.detection_stack === "full"
  const maxCount = Math.max(health.event_count, health.alert_count, health.session_count, health.registry_count, 1)

  const dbRows = [
    { table: "events", count: health.event_count },
    { table: "alerts", count: health.alert_count },
    { table: "tagged_sessions", count: health.session_count },
    { table: "model_registry", count: health.registry_count },
  ]

  const sentinelDetail =
    health.sentinel_status === "connected"
      ? (health.classifier_model ?? health.sentinel_message ?? "connected")
      : health.sentinel_status === "disabled"
        ? "disabled by config"
        : (health.sentinel_message ?? "not connected")

  const judgeDetail =
    health.judge_status === "connected"
      ? (health.judge_message ?? "connected")
      : health.judge_status === "disabled"
        ? "disabled by config"
        : (health.judge_message ?? "not connected")

  const engineRows = [
    {
      label: "Rules Engine (L1)",
      detail: `${health.rules_count} rules loaded`,
      ok: health.rules_count > 0,
      color: health.rules_count > 0 ? "bg-primary" : "bg-muted-foreground",
    },
    {
      label: "Sentinel Classifier (L2)",
      detail: sentinelDetail,
      ok: health.sentinel_status === "connected",
      color: health.sentinel_status === "connected" ? "bg-primary" : "bg-muted-foreground",
    },
    {
      label: "LLM Judge (L3)",
      detail: judgeDetail,
      ok: health.judge_status === "connected",
      color: health.judge_status === "connected" ? "bg-primary" : "bg-muted-foreground",
    },
  ]

  const showHybridWarning = !detectionFull && (
    health.sentinel_status === "not_connected" || health.judge_status === "not_connected"
  )

  return (
    <div className="flex flex-col gap-8">

      {/* Manager status row */}
      <div className="flex items-center justify-between rounded border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <Server size={15} className={isOk ? "text-primary" : "text-destructive"} />
          <div className="flex flex-col gap-0.5">
            <span className="font-sans text-sm font-semibold text-foreground">
              TUP Manager
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              v{health.version} · {API_BASE}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <StatusDot ok={isOk} />
            <Badge variant={isOk ? "default" : "destructive"} className="font-sans text-[10px]">
              {isOk ? (detectionFull ? "Operational" : "L1 only") : "Error"}
            </Badge>
          </div>
          <Separator orientation="vertical" className="h-4" />
          <Button variant="ghost" size="sm" onClick={loadHealth} disabled={loading}>
            <RotateCw data-icon="inline-start" className={loading ? "animate-spin" : ""} />
            Refresh
          </Button>
        </div>
      </div>

      {showHybridWarning && (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded border border-[#E0A800]/30 bg-[#E0A800]/5 px-4 py-3">
            <FileWarning size={15} className="mt-0.5 shrink-0 text-[#E0A800]" />
            <div className="flex flex-col gap-1">
              <span className="font-sans text-sm font-semibold text-foreground">
                Hybrid detection stack not fully connected — L1 regex rules only
              </span>
              <span className="font-sans text-xs text-muted-foreground">
                Configure API keys in <code className="font-mono">.env</code> for the full L1 → Sentinel → Judge pipeline.
              </span>
            </div>
          </div>
          {health.sentinel_status === "not_connected" && (
            <div className="rounded border border-border bg-card px-4 py-3">
              <p className="font-sans text-xs font-semibold text-foreground">Sentinel (L2)</p>
              <p className="mt-1 font-sans text-xs text-muted-foreground">{health.sentinel_message}</p>
            </div>
          )}
          {health.judge_status === "not_connected" && (
            <div className="rounded border border-border bg-card px-4 py-3">
              <p className="font-sans text-xs font-semibold text-foreground">LLM Judge (L3)</p>
              <p className="mt-1 font-sans text-xs text-muted-foreground">{health.judge_message}</p>
            </div>
          )}
        </div>
      )}

      {/* Stat grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={<Shield size={13} />} label="Events" value={health.event_count} accent />
        <StatCard icon={<FileWarning size={13} />} label="Alerts" value={health.alert_count} />
        <StatCard icon={<Check size={13} />} label="Rules" value={health.rules_count} sub="loaded" />
        <StatCard icon={<Cpu size={13} />} label="Playbooks" value={health.playbook_count} sub="ready" />
        <StatCard icon={<Server size={13} />} label="Sessions" value={health.session_count} sub="tagged" />
        <StatCard icon={<Database size={13} />} label="Registry" value={health.registry_count} sub="models" />
        <StatCard icon={<HardDrive size={13} />} label="DB Size" value={health.db_size_kb} sub="KB" />
        <StatCard icon={<Clock size={13} />} label="Last check" value={fmtTs(health.timestamp)} />
      </div>

      {/* Database */}
      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Database
        </h2>
        <div className="rounded border border-border bg-card">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Database size={13} className="text-primary" />
              <span className="font-sans text-sm text-foreground">SQLite</span>
            </div>
            <span className="font-mono text-xs text-muted-foreground">{health.db_size_kb} KB</span>
          </div>
          <Separator />
          <div className="flex flex-col divide-y divide-border">
            {dbRows.map((row) => (
              <div key={row.table} className="flex items-center gap-4 px-4 py-2.5">
                <span className="w-36 shrink-0 font-mono text-xs text-muted-foreground">
                  {row.table}
                </span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${Math.min(100, (row.count / maxCount) * 100)}%` }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right font-mono text-xs text-foreground">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detection engine */}
      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Detection Engine
        </h2>
        <div className="rounded border border-border bg-card divide-y divide-border">
          {engineRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <span className={cn("size-2 rounded-full", row.color, row.ok && "animate-pulse")} />
                <span className="font-sans text-sm text-foreground">{row.label}</span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">{row.detail}</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}
