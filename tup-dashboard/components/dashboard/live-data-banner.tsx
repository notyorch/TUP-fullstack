"use client"

import React, { useState, useEffect } from "react"
import { Wifi, Play, BarChart2 } from "lucide-react"
import { fetchLiveStatus, formatRelative, type LiveDataStatus } from "@/lib/live-data"
import { DemoActivityModal } from "@/components/dashboard/demo-activity-modal"
import { Button } from "@/components/ui/button"

// ── Live status banner ────────────────────────────────────────────────────────

export function LiveDataBanner() {
  const [status, setStatus] = useState<LiveDataStatus | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)

  useEffect(() => {
    fetchLiveStatus().then(setStatus)
  }, [])

  if (status === null) return null

  if (!status.managerReachable) {
    return (
      <>
        <div className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-[#FFB020]" />
          <span className="font-sans text-xs text-[#FFB020]">Mock data</span>
          <span className="font-sans text-xs text-muted-foreground">· manager unreachable</span>
        </div>
        <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />
      </>
    )
  }

  if (!status.hasLiveData || status.isStale) {
    const subtext = status.lastEventAt
      ? `last event ${formatRelative(status.lastEventAt)}`
      : "no events yet"

    return (
      <>
        <div className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-[#FFB020]" />
          <span className="font-sans text-xs text-[#FFB020]">Stale data</span>
          <span className="font-sans text-xs text-muted-foreground">· {subtext}</span>
          <Button
            variant="outline"
            size="xs"
            onClick={() => setDemoOpen(true)}
            className="ml-3 rounded-[6px]"
          >
            <Play data-icon="inline-start" size={9} />
            Run demo
          </Button>
        </div>
        <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />
      </>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <span className="size-1.5 animate-pulse rounded-full bg-primary" />
      <span className="font-sans text-xs text-primary">Live</span>
      <span className="font-sans text-xs text-muted-foreground">
        · {status.eventCount} events
        {status.modelCount > 0 && <> · {status.modelCount} models</>}
      </span>
    </div>
  )
}

// ── Demo CTA panel ────────────────────────────────────────────────────────────

export function DemoCtaPanel() {
  const [status, setStatus] = useState<LiveDataStatus | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)
  const [apiOpen, setApiOpen] = useState(false)

  useEffect(() => {
    fetchLiveStatus().then(setStatus)
  }, [])

  if (status === null || (status.hasLiveData && !status.isStale)) return null

  return (
    <>
      <div
        className="flex items-start gap-4 rounded-[6px] border border-white/[0.08] bg-card px-5 py-4"
        style={{ animation: "tup-fade-up 0.35s cubic-bezier(0.22,1,0.36,1) both" }}
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-[6px] border border-border bg-secondary">
          <BarChart2 size={15} className="text-[#4D8AFF]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <p className="font-heading text-sm font-semibold text-foreground">Generate demo activity</p>
            <p className="mt-1 font-sans text-xs leading-relaxed text-muted-foreground">
              Populate the dashboard with realistic AI security events for demonstrations and QA.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setDemoOpen(true)}
              className="rounded-[6px]"
            >
              <Play data-icon="inline-start" size={11} />
              Run Demo Activity
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setApiOpen(true)}
              className="rounded-[6px]"
            >
              View API Status
            </Button>
          </div>
        </div>
      </div>

      <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />
      <DemoActivityModal open={apiOpen}  onClose={() => setApiOpen(false)} />
    </>
  )
}

// ── Empty state for tables / charts ──────────────────────────────────────────

export function EmptyDataState({
  title = "No recent activity",
  description = "No events recorded in the current time window.",
  onOpenDemo,
}: {
  title?: string
  description?: string
  onOpenDemo?: () => void
}) {
  const [demoOpen, setDemoOpen] = useState(false)
  const open = onOpenDemo ?? (() => setDemoOpen(true))

  return (
    <>
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="flex size-11 items-center justify-center rounded-[6px] border border-border bg-card">
          <Wifi size={18} className="text-muted-foreground" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="font-heading text-sm font-semibold text-foreground">{title}</p>
          <p className="max-w-[280px] font-sans text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={open} className="rounded-[6px]">
          <Play data-icon="inline-start" size={11} />
          Run Demo Activity
        </Button>
      </div>
      {!onOpenDemo && <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />}
    </>
  )
}

// ── Chart empty overlay ───────────────────────────────────────────────────────

export function ChartEmptyOverlay({ onOpenDemo }: { onOpenDemo?: () => void }) {
  const [demoOpen, setDemoOpen] = useState(false)
  const open = onOpenDemo ?? (() => setDemoOpen(true))

  return (
    <>
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <span className="size-1.5 rounded-full bg-border" />
        <p className="font-sans text-xs text-muted-foreground">No data in range</p>
        <Button variant="ghost" size="xs" onClick={open} className="rounded-[6px]">
          <Play data-icon="inline-start" size={9} />
          Run demo
        </Button>
      </div>
      {!onOpenDemo && <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />}
    </>
  )
}
