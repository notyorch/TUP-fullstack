"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import { Bell, X, AlertTriangle, Link2, Check } from "lucide-react"
import Link from "next/link"
import { cn, fmtTs } from "@/lib/utils"
import { fetchAlerts, type ApiAlert } from "@/lib/tup-api"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { API_BASE, authFetch } from "@/lib/api-client"

const SEV_CLS: Record<string, string> = {
  CRITICAL: "border-destructive/30 bg-destructive/10 text-destructive",
  HIGH:     "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]",
  MEDIUM:   "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]",
  LOW:      "border-border bg-muted text-muted-foreground",
}

function severityHex(s: number): string {
  if (s >= 14) return "#FF4D6D"
  if (s >= 12) return "#FFB020"
  if (s >= 7)  return "#4D8AFF"
  return "#00F5A0"
}

function severityKey(s: number): string {
  if (s >= 14) return "CRITICAL"
  if (s >= 12) return "HIGH"
  if (s >= 7)  return "MEDIUM"
  return "LOW"
}

export function NotificationsPanel() {
  const [open, setOpen] = useState(false)
  const [alerts, setAlerts] = useState<ApiAlert[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await authFetch(`${API_BASE}/api/v1/alerts?limit=8`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      setAlerts(await res.json())
    } catch {
      setError(true)
      setAlerts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { if (open) loadAlerts() }, [open, loadAlerts])

  useEffect(() => {
    const poll = setInterval(() => {
      if (!open) {
        authFetch(`${API_BASE}/api/v1/alerts?limit=8`, { signal: AbortSignal.timeout(3000) })
          .then((r) => r.ok ? r.json() : [])
          .then((raw: ApiAlert[]) => setAlerts(raw))
          .catch(() => {})
      }
    }, 30_000)
    return () => clearInterval(poll)
  }, [open])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [open])

  const unreadCount = alerts.filter((a) => a.severity >= 12 || a.correlation === true).length

  return (
    <div ref={panelRef} className="relative">
      {/* Trigger */}
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className={cn("relative rounded-[6px]", open && "bg-secondary text-foreground")}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-destructive" />
          </span>
        )}
      </Button>

      {/* Dropdown panel */}
      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-80 origin-top-right overflow-hidden rounded-[6px] border border-white/[0.08] bg-card shadow-xl"
          style={{ animation: "tup-fade-in 120ms ease both" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3">
            <span className="font-heading text-sm font-semibold text-foreground">Notifications</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <Badge variant="outline" className="rounded-[4px] border-destructive/30 bg-destructive/10 font-mono text-[9.5px] font-semibold text-destructive">
                  {unreadCount} new
                </Badge>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setOpen(false)}
                className="rounded-[6px]"
              >
                <X size={13} />
              </Button>
            </div>
          </div>

          <Separator />

          {/* Body */}
          <ScrollArea className="max-h-[360px]">
            {loading && (
              <div className="flex items-center justify-center py-10">
                <span className="font-sans text-xs text-muted-foreground">Loading alerts…</span>
              </div>
            )}

            {!loading && error && (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="font-sans text-xs text-destructive">Manager unreachable</span>
                <span className="font-sans text-[10.5px] text-muted-foreground">Is the TUP manager running on :55000?</span>
              </div>
            )}

            {!loading && !error && alerts.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <div className="flex size-9 items-center justify-center rounded-[6px] border border-primary/30 bg-primary/5">
                  <Check size={15} className="text-primary" />
                </div>
                <span className="font-sans text-xs font-medium text-foreground">All clear</span>
                <span className="font-sans text-[10.5px] text-muted-foreground">No alerts in the queue.</span>
              </div>
            )}

            {!loading && !error && alerts.length > 0 && (
              <div className="flex flex-col divide-y divide-border">
                {alerts.map((a) => {
                  const hex = severityHex(a.severity)
                  const sevKey = severityKey(a.severity)
                  const isCorr = a.correlation === true
                  return (
                    <Link
                      key={a.alert_id}
                      href="/alerts"
                      onClick={() => setOpen(false)}
                      className="group flex items-start gap-2.5 px-4 py-2.5 transition-colors hover:bg-white/[0.03]"
                    >
                      <div
                        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-[4px]"
                        style={{ backgroundColor: hex + "18", border: `1px solid ${hex}30` }}
                      >
                        {isCorr
                          ? <Link2 size={11} style={{ color: hex }} />
                          : <AlertTriangle size={11} style={{ color: hex }} />}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={cn("rounded-[4px] font-mono text-[9px] font-semibold h-4", SEV_CLS[sevKey])}>
                            {sevKey}
                          </Badge>
                          <span className="font-mono text-[8.5px] text-muted-foreground">{a.rule_id}</span>
                          {isCorr && (
                            <Badge variant="outline" className="rounded-[4px] border-[#8B7CF6]/30 bg-[#8B7CF6]/10 font-mono text-[7.5px] font-semibold text-[#8B7CF6] h-4">
                              correlated
                            </Badge>
                          )}
                        </div>
                        <span className="truncate font-sans text-xs text-foreground group-hover:text-white">
                          {a.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[9px] text-muted-foreground">{a.model_id || a.source || "unknown"}</span>
                          <span className="text-muted-foreground/30">·</span>
                          <span className="font-mono text-[9px] text-muted-foreground">{fmtTs(a.timestamp)}</span>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </ScrollArea>

          {/* Footer */}
          {alerts.length > 0 && (
            <>
              <Separator />
              <Link
                href="/alerts"
                onClick={() => setOpen(false)}
                className="flex items-center justify-center py-2.5 font-sans text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-primary"
              >
                View all alerts →
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}
