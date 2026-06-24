"use client"

import React, { useState, useEffect, useCallback } from "react"
import { X, Copy, Check, ExternalLink, Terminal, Database, Activity } from "lucide-react"
import Link from "next/link"
import { fetchLiveStatus, type LiveDataStatus, formatRelative } from "@/lib/live-data"

// ── Copy button ───────────────────────────────────────────────────────────────

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }, [text])
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="ml-2 shrink-0 rounded p-1 text-[#6B7570] transition-colors hover:text-[#9AA39D]"
      title="Copy"
    >
      {copied ? <Check size={12} className="text-[#00F5A0]" /> : <Copy size={12} />}
    </button>
  )
}

// ── Code block ────────────────────────────────────────────────────────────────

function Code({ children }: { children: string }) {
  return (
    <div className="relative flex items-start justify-between gap-2 rounded border border-[#232B27] bg-[#0A0F0D] px-4 py-3">
      <pre className="overflow-x-auto font-mono text-[11.5px] leading-relaxed text-[#9AA39D]">
        {children}
      </pre>
      <CopyBtn text={children} />
    </div>
  )
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionHeader({
  icon: Icon,
  label,
  tag,
}: {
  icon: React.ElementType
  label: string
  tag: string
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-8 shrink-0 items-center justify-center rounded border border-[#232B27] bg-[#161C19]">
        <Icon size={14} className="text-[#6B7570]" />
      </div>
      <div>
        <p className="font-heading text-[13px] font-semibold text-foreground">{label}</p>
        <p className="font-mono text-[10px] text-[#6B7570]">{tag}</p>
      </div>
    </div>
  )
}

// ── Step label ────────────────────────────────────────────────────────────────

function Step({ n, text }: { n: number; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-[#232B27] bg-[#161C19] font-mono text-[10px] text-[#6B7570]">
        {n}
      </span>
      <span className="font-sans text-[12.5px] text-[#9AA39D]">{text}</span>
    </div>
  )
}

// ── API status section ────────────────────────────────────────────────────────

function ApiStatusSection({ open }: { open: boolean }) {
  const [status, setStatus] = useState<LiveDataStatus | null>(null)

  useEffect(() => {
    if (!open) return
    fetchLiveStatus().then(setStatus)
  }, [open])

  const rows = [
    {
      label: "Manager reachable",
      value: status === null ? "…" : status.managerReachable ? "YES" : "NO",
      ok: status?.managerReachable,
    },
    {
      label: "Last event",
      value: status === null ? "…" : formatRelative(status.lastEventAt),
      ok: status?.hasLiveData,
    },
    {
      label: "Active models",
      value: status === null ? "…" : String(status.modelCount),
      ok: status !== null,
    },
    {
      label: "Open alerts",
      value: status === null ? "…" : String(status.alertCount),
      ok: status !== null,
    },
  ]

  const endpoints = [
    { path: "/api/v1/events", desc: "Raw event stream with enrichment" },
    { path: "/api/v1/alerts", desc: "Rule-triggered security alerts" },
    { path: "/api/v1/stats", desc: "Aggregated posture metrics" },
    { path: "/api/v1/health", desc: "Manager health + event count" },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded border border-[#232B27] bg-[#0A0F0D]">
        {rows.map((r, i) => (
          <div
            key={r.label}
            className={`flex items-center justify-between px-4 py-2.5 ${i < rows.length - 1 ? "border-b border-[#232B27]" : ""}`}
          >
            <span className="font-sans text-[12px] text-[#6B7570]">{r.label}</span>
            <span
              className={`font-mono text-[11.5px] ${
                status === null
                  ? "text-[#6B7570]"
                  : r.ok
                    ? "text-[#00F5A0]"
                    : "text-[#FF4D6D]"
              }`}
            >
              {r.value}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {endpoints.map((ep) => (
          <div key={ep.path} className="flex items-center gap-3 rounded border border-[#232B27] bg-[#0A0F0D] px-4 py-2.5">
            <span className="font-mono text-[11px] text-[#4D8AFF]">GET</span>
            <span className="font-mono text-[11px] text-[#9AA39D]">{ep.path}</span>
            <span className="ml-auto font-sans text-[11px] text-[#6B7570]">{ep.desc}</span>
            <CopyBtn text={`${process.env.NEXT_PUBLIC_TUP_API ?? "http://localhost:55000"}${ep.path}`} />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Main modal ────────────────────────────────────────────────────────────────

type Tab = "ollama" | "bedrock" | "api"

export function DemoActivityModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>("ollama")

  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [open, onClose])

  if (!open) return null

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: "ollama", label: "Ollama Demo" },
    { key: "bedrock", label: "Bedrock Demo" },
    { key: "api", label: "API Status" },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ animation: "tup-fade-in 120ms ease both" }}>
      <div
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
      />
      <div
        className="relative flex w-full max-w-[680px] flex-col overflow-hidden rounded border border-[#232B27] bg-[#111613]"
        style={{
          maxHeight: "88vh",
          animation: "tup-scale-in 200ms cubic-bezier(0.22,1,0.36,1) both",
        }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#232B27] px-6 py-4">
          <div>
            <h2 className="font-heading text-[15px] font-semibold text-foreground">Run Demo Activity</h2>
            <p className="mt-0.5 font-sans text-[11.5px] text-[#6B7570]">
              Populate the manager with realistic AI security events
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[#6B7570] transition-colors hover:bg-[#161C19] hover:text-foreground"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 gap-0 border-b border-[#232B27] px-6">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-4 py-3 font-sans text-[12px] transition-colors ${
                tab === t.key
                  ? "border-[#00F5A0] text-[#00F5A0]"
                  : "border-transparent text-[#6B7570] hover:text-[#9AA39D]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {tab === "ollama" && (
            <div className="flex flex-col gap-5">
              <SectionHeader icon={Terminal} label="Ollama Live Demo" tag="option-a · local llm" />
              <div className="flex flex-col gap-3">
                <Step n={1} text="Start the TUP Manager (if not already running)" />
                <Code>{`cd tup-manager\npython -m uvicorn tup_manager.main:app --host 0.0.0.0 --port 8000`}</Code>
                <Step n={2} text="Ensure Ollama is running with the required model" />
                <Code>{`ollama serve\n# in a separate terminal:\nollama pull llama3.2:3b`}</Code>
                <Step n={3} text="Open the Ollama collector notebook and run all cells" />
                <Code>{`# From repo root:\njupyter notebook notebooks/02_ollama_collector.ipynb`}</Code>
                <Step n={4} text="The notebook will send safe + malicious prompts to Ollama. Events and alerts will appear in the dashboard within seconds." />
              </div>
              <div className="rounded border border-[#232B27] bg-[#0A0F0D] px-4 py-3">
                <p className="font-sans text-[11.5px] leading-relaxed text-[#6B7570]">
                  <span className="font-semibold text-[#9AA39D]">Note:</span>{" "}
                  <code className="font-mono text-[11px]">scripts/smoke_detection.py</code> is the current ingest smoke test against{" "}
                  <code className="font-mono text-[11px]">:55000</code>. See{" "}
                  <code className="font-mono text-[11px]">scripts/prompt_injection_lab.ipynb</code> for interactive lab flows.
                </p>
              </div>
            </div>
          )}

          {tab === "bedrock" && (
            <div className="flex flex-col gap-5">
              <SectionHeader icon={Database} label="Bedrock Mock Demo" tag="option-b · aws bedrock" />
              <div className="flex flex-col gap-3">
                <Step n={1} text="Open the Bedrock collector notebook" />
                <Code>{`jupyter notebook notebooks/04_bedrock_collector.ipynb`}</Code>
                <Step n={2} text="Ensure the TUP Manager is running on :8000, then run the mock validation cell. The notebook monkey-patches boto3 — no real AWS calls are made." />
                <Step n={3} text="Run the full notebook to generate Bedrock telemetry events including prompt captures, token counts, and alert triggers." />
                <Step n={4} text="Verify alerts appear in the dashboard Alerts page." />
              </div>
              <div className="rounded border border-[#232B27] bg-[#0A0F0D] px-4 py-3">
                <p className="font-sans text-[11.5px] leading-relaxed text-[#6B7570]">
                  <span className="font-semibold text-[#9AA39D]">Models tested:</span>{" "}
                  Claude 3.5 Haiku · amazon.titan-text-lite-v1. Requires{" "}
                  <code className="font-mono text-[11px]">boto3</code> and{" "}
                  <code className="font-mono text-[11px]">botocore</code> installed in the notebook environment.
                </p>
              </div>
            </div>
          )}

          {tab === "api" && (
            <div className="flex flex-col gap-5">
              <SectionHeader icon={Activity} label="API Sanity Check" tag="option-c · live status" />
              <ApiStatusSection open={open && tab === "api"} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#232B27] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#232B27] px-4 py-2 font-sans text-[12px] text-[#9AA39D] transition-colors hover:border-[#9AA39D]/40 hover:text-foreground"
          >
            Close
          </button>
          <div className="flex items-center gap-2">
            <Link
              href="/discover"
              onClick={onClose}
              className="flex items-center gap-1.5 rounded border border-[#232B27] px-4 py-2 font-sans text-[12px] text-[#9AA39D] transition-colors hover:border-[#00F5A0]/40 hover:text-[#00F5A0]"
            >
              Open Discover
              <ExternalLink size={11} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
