"use client"

import React, { useEffect, useCallback } from "react"
import Link from "next/link"
import { X, Settings } from "lucide-react"
import { type Playbook, type PlaybookStep } from "@/lib/tup-data"
import { cn } from "@/lib/utils"

// ── Color maps (text-only, no fills) ─────────────────────────────────────────

type SeverityLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
type ActionType = PlaybookStep["action_type"]

const SEV_COLOR: Record<SeverityLevel, string> = {
  CRITICAL: "text-[#FF4D6D]",
  HIGH:     "text-[#FF8C42]",
  MEDIUM:   "text-[#FFB020]",
  LOW:      "text-[#4D8AFF]",
}

const ACTION_COLOR: Record<ActionType, string> = {
  log_event:   "text-[#4D8AFF]",
  tag_session: "text-[#8B7CF6]",
  notify:      "text-[#FFB020]",
  quarantine:  "text-[#FF4D6D]",
  review:      "text-[#FF8C42]",
}

function severityLevel(threshold: number): SeverityLevel {
  if (threshold >= 14) return "CRITICAL"
  if (threshold >= 12) return "HIGH"
  if (threshold >= 7)  return "MEDIUM"
  return "LOW"
}

// ── Timeline step ─────────────────────────────────────────────────────────────

function TimelineStep({
  step,
  isLast,
}: {
  step: PlaybookStep
  isLast: boolean
}) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div className="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-[#232B27] bg-[#0A0F0D]">
          <span className="font-mono text-[9px] font-semibold text-[#6B7570]">
            {step.step_number}
          </span>
        </div>
        {!isLast && (
          <div className="mt-1 w-px flex-1 bg-[#232B27]" style={{ minHeight: 28 }} />
        )}
      </div>

      <div className={cn("flex flex-col gap-1", isLast ? "pb-0" : "pb-5")}>
        <span className={cn("font-mono text-[11px] font-semibold", ACTION_COLOR[step.action_type])}>
          {step.action_type}
        </span>
        <span className="font-sans text-[13px] leading-snug text-[#9AA39D]">
          {step.description}
        </span>
        {step.condition && (
          <span className="font-mono text-[10.5px] italic text-[#6B7570]">
            if {step.condition}
          </span>
        )}
      </div>
    </div>
  )
}

// ── Modal ─────────────────────────────────────────────────────────────────────

export function PlaybookDetailModal({
  playbook,
  onClose,
}: {
  playbook: Playbook
  onClose: () => void
}) {
  const level = severityLevel(playbook.severity_threshold)

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    },
    [onClose],
  )

  useEffect(() => {
    document.addEventListener("keydown", handleKey)
    return () => document.removeEventListener("keydown", handleKey)
  }, [handleKey])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ animation: "tup-fade-in 120ms ease both" }}
    >
      {/* Overlay */}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: "rgba(0,0,0,0.65)" }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pb-modal-title"
        className="relative flex w-full max-w-[720px] flex-col rounded border border-[#232B27] bg-[#111613] shadow-[0_24px_64px_rgba(0,0,0,0.6)]"
        style={{
          maxHeight: "88vh",
          animation: "tup-scale-in 160ms cubic-bezier(0.16,1,0.3,1) both",
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#232B27] px-6 py-5">
          <div className="flex flex-col gap-1.5">
            <h2
              id="pb-modal-title"
              className="font-heading text-[16px] font-semibold leading-snug text-foreground"
            >
              {playbook.title}
            </h2>
            <span className="font-mono text-[10.5px] text-[#6B7570]">{playbook.id}</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 font-sans text-[12px] font-medium text-[#00F5A0]">
              <span className="size-1.5 rounded-full bg-[#00F5A0]" />
              Active
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[#6B7570] transition-colors hover:bg-[#161C19] hover:text-foreground focus:outline-none focus:ring-1 focus:ring-[#00F5A0]/40"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Metadata row */}
        <div className="flex flex-wrap gap-x-8 gap-y-3 border-b border-[#232B27] px-6 py-4">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#6B7570]">
              Trigger Rules
            </span>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
              {playbook.trigger_rules.map((r) => (
                <span key={r} className="font-mono text-[11.5px] text-[#9AA39D]">
                  {r}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#6B7570]">
              Severity Threshold
            </span>
            <span className={cn("font-mono text-[11.5px] font-semibold", SEV_COLOR[level])}>
              {level} {playbook.severity_threshold}+
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#6B7570]">
              Steps
            </span>
            <span className="flex items-center gap-1.5 font-sans text-[11.5px] text-[#9AA39D]">
              <Settings size={11} className="text-[#6B7570]" />
              {playbook.step_count}
            </span>
          </div>
        </div>

        {/* Steps timeline */}
        <div className="overflow-y-auto px-6 py-5">
          <p className="mb-4 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#6B7570]">
            Response Workflow
          </p>

          {playbook.steps.length === 0 ? (
            <p className="font-sans text-[12px] text-[#6B7570]">Step details unavailable.</p>
          ) : (
            <div className="flex flex-col">
              {playbook.steps.map((step, i) => (
                <TimelineStep
                  key={step.step_number}
                  step={step}
                  isLast={i === playbook.steps.length - 1}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-[#232B27] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded border border-[#232B27] bg-transparent px-4 font-sans text-[12px] font-medium text-[#9AA39D] transition-colors hover:border-[#6B7570] hover:text-foreground focus:outline-none focus:ring-1 focus:ring-[#00F5A0]/40"
          >
            Close
          </button>
          <Link
            href={`/alerts?playbook=${playbook.id}`}
            className="flex h-8 items-center rounded border border-[#00F5A0]/30 bg-[#00F5A0]/10 px-4 font-sans text-[12px] font-medium text-[#00F5A0] transition-colors hover:bg-[#00F5A0]/15 focus:outline-none focus:ring-1 focus:ring-[#00F5A0]/40"
          >
            View Related Alerts
          </Link>
        </div>
      </div>
    </div>
  )
}
