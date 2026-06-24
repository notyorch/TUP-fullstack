"use client"

import React, { useState, useEffect, useCallback } from "react"
import { RotateCw, ChevronDown, ChevronRight, AlertTriangle, Link2, Check, Clock, Cpu } from "lucide-react"
import { cn, fmtTs } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type { ApiEvent, ApiAlert } from "@/lib/tup-api"

import { API_BASE, authFetch } from "@/lib/api-client"

const SOURCE_COLORS: Record<string, string> = {
  ollama:    "#8B7CF6",
  bedrock:   "#FFB020",
  openai:    "#00F5A0",
  anthropic: "#FF4D6D",
  groq:      "#4D8AFF",
  nim:       "#76B900",
}

const SEV_CLS: Record<string, string> = {
  critical: "border-destructive/30 bg-destructive/10 text-destructive",
  high:     "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]",
  medium:   "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]",
  low:      "border-border bg-muted text-muted-foreground",
}

function severityLabel(s: number) {
  if (s >= 14) return "critical"
  if (s >= 12) return "high"
  if (s >= 7)  return "medium"
  return "low"
}

function EventRow({ event }: { event: ApiEvent }) {
  const [open, setOpen] = useState(false)
  const alertCount = event.alerts?.length ?? 0
  const sourceColor = SOURCE_COLORS[event.source] ?? "#6B7570"
  const maxSev = alertCount > 0 ? Math.max(...event.alerts.map((a: ApiAlert) => a.severity)) : 0

  return (
    <>
      <tr
        className="cursor-pointer border-b border-border transition-colors hover:bg-white/[0.03]"
        onClick={() => setOpen((v) => !v)}
      >
        <td className="px-4 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
          {fmtTs(event.timestamp)}
        </td>
        <td className="px-4 py-3">
          <span
            className="rounded-[4px] px-2 py-0.5 font-sans text-[10px] font-medium uppercase"
            style={{ color: sourceColor, backgroundColor: sourceColor + "18" }}
          >
            {event.source}
          </span>
        </td>
        <td className="px-4 py-3">
          <span className="font-mono text-xs text-muted-foreground">
            {event.display_name || event.model_id}
          </span>
        </td>
        <td className="max-w-[260px] px-4 py-3">
          <span className="block truncate font-sans text-sm text-foreground">{event.prompt}</span>
        </td>
        <td className="px-4 py-3">
          {alertCount > 0 ? (
            <Badge
              variant="outline"
              className={cn("rounded-[4px] font-sans text-[10px] font-semibold tabular-nums", SEV_CLS[severityLabel(maxSev)])}
            >
              {alertCount} alert{alertCount !== 1 ? "s" : ""}
            </Badge>
          ) : (
            <div className="flex items-center gap-1.5">
              <Check size={11} className="text-primary" />
              <span className="font-sans text-xs text-muted-foreground">clean</span>
            </div>
          )}
        </td>
        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
          {event.latency_ms > 0 ? `${event.latency_ms}ms` : "—"}
        </td>
        <td className="px-4 py-3 text-muted-foreground">
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </td>
      </tr>

      {open && (
        <tr className="border-b border-border bg-background">
          <td colSpan={7} className="px-6 py-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Prompt
                </span>
                <pre className="whitespace-pre-wrap break-words rounded-[6px] border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground/80">
                  {event.prompt || "—"}
                </pre>
                {event.system_prompt && (
                  <>
                    <span className="mt-2 font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      System Prompt
                    </span>
                    <pre className="whitespace-pre-wrap break-words rounded-[6px] border border-border bg-card p-3 font-mono text-xs leading-relaxed text-muted-foreground">
                      {event.system_prompt}
                    </pre>
                  </>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Response
                </span>
                <pre className="whitespace-pre-wrap break-words rounded-[6px] border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground/80">
                  {event.response || "—"}
                </pre>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-3">
              <div className="flex items-center gap-1.5">
                <Clock size={10} className="text-muted-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">{fmtTs(event.timestamp)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Cpu size={10} className="text-muted-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">{event.model_id}</span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">
                {event.token_count?.input ?? 0} in / {event.token_count?.output ?? 0} out tokens
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                session {event.session_id?.slice(0, 8) ?? "—"}
              </span>
            </div>

            {alertCount > 0 && (
              <div className="mt-4 flex flex-col gap-2">
                <span className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Alerts ({alertCount})
                </span>
                {event.alerts.map((a: ApiAlert) => {
                  const sevKey = severityLabel(a.severity)
                  const isCorr = a.correlation === true
                  const borderCls: Record<string, string> = {
                    critical: "border-destructive/30",
                    high:     "border-[#FFB020]/30",
                    medium:   "border-[#4D8AFF]/30",
                    low:      "border-border",
                  }
                  return (
                    <div
                      key={a.alert_id}
                      className={cn(
                        "flex items-center gap-3 rounded-[6px] border px-3 py-2.5 bg-white/[0.02]",
                        borderCls[sevKey]
                      )}
                    >
                      {isCorr
                        ? <Link2 size={12} className="shrink-0 text-muted-foreground" />
                        : <AlertTriangle size={12} className="shrink-0 text-muted-foreground" />}
                      <Badge
                        variant="outline"
                        className={cn("rounded-[4px] font-sans text-[10px] font-semibold shrink-0", SEV_CLS[sevKey])}
                      >
                        {sevKey.toUpperCase()} {a.severity}
                      </Badge>
                      <span className="font-sans text-sm text-foreground">{a.title}</span>
                      {a.behavior && (
                        <span className="ml-auto rounded-[4px] border border-border bg-secondary px-1.5 py-0.5 font-sans text-[9px] uppercase text-muted-foreground">
                          {a.behavior.replace(/_/g, " ")}
                        </span>
                      )}
                      <span className="ml-auto font-mono text-[10px] text-muted-foreground shrink-0">{a.rule_id}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

export function AuditLogClient() {
  const [events, setEvents] = useState<ApiEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/events?limit=100`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      setEvents(await res.json())
      setError(false)
    } catch {
      setError(true)
      setEvents([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
    const id = setInterval(loadData, 15_000)
    return () => clearInterval(id)
  }, [loadData])

  const totalAlerts = events.reduce((s, e) => s + (e.alerts?.length ?? 0), 0)

  if (loading && events.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <RotateCw size={18} className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error && events.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p className="font-heading text-sm font-semibold text-foreground">Manager unreachable</p>
        <p className="font-sans text-xs text-muted-foreground">Is the TUP manager running on :55000?</p>
        <Button variant="outline" size="sm" onClick={loadData} className="mt-1 rounded-[6px]">
          <RotateCw data-icon="inline-start" size={12} /> Retry
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Summary bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-heading text-sm font-semibold text-foreground">Event Log</span>
          <Separator orientation="vertical" className="h-4" />
          <span className="font-sans text-xs text-muted-foreground">
            {events.length} event{events.length !== 1 ? "s" : ""} · {totalAlerts} alert{totalAlerts !== 1 ? "s" : ""}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          disabled={loading}
          className="rounded-[6px]"
        >
          <RotateCw data-icon="inline-start" size={11} className={loading ? "animate-spin" : ""} />
          Refresh
        </Button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-[6px] border border-white/[0.08]">
        <table className="w-full min-w-[800px] border-collapse">
          <thead>
            <tr className="border-b border-border bg-card">
              {["Timestamp", "Source", "Model", "Prompt", "Alerts", "Latency", ""].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="flex flex-col items-center gap-3 py-16 text-center">
                    <div className="flex size-10 items-center justify-center rounded-[6px] border border-border bg-card">
                      <Clock size={16} className="text-muted-foreground" />
                    </div>
                    <p className="font-heading text-sm font-semibold text-foreground">No events logged</p>
                    <p className="max-w-xs font-sans text-xs text-muted-foreground">
                      Events appear here when the collector sends telemetry to the manager.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              events.map((e) => <EventRow key={e.event_id} event={e} />)
            )}
          </tbody>
        </table>
      </div>

      {events.length > 0 && (
        <p className="font-sans text-xs text-muted-foreground">
          Showing latest {events.length} events · auto-refreshes every 15s
        </p>
      )}
    </div>
  )
}
