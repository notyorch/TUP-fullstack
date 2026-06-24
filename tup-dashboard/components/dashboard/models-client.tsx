"use client"

import React, { useState, useCallback, useEffect, useRef } from "react"
import Link from "next/link"
import {
  Plus, X, ExternalLink, ChevronRight,
  Database, Lock, Eye, EyeOff, Check, Loader2, Pencil,
} from "lucide-react"
import { EmptyDataState } from "@/components/dashboard/live-data-banner"
import { DemoActivityModal } from "@/components/dashboard/demo-activity-modal"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"

// ── Types ─────────────────────────────────────────────────────────────────────

type Provider = "ollama" | "bedrock" | "openai" | "groq" | "anthropic" | "nim" | "nvidia" | "unknown"
type RegisterProvider = "ollama" | "bedrock" | "openai" | "groq" | "anthropic" | "nim" | "custom"

type ModelRow = {
  model_id: string
  provider: Provider
  collector: string
  firstSeenTs: string
  lastEventTs: string
  events24h: number
  alerts24h: number
  totalEvents: number
  totalAlerts: number
  avgTokens: number
  maxSeverity: number
  nickname: string
  topRules: { rule_id: string; count: number }[]
  recentEvents: {
    timestamp: string
    session_id: string
    token_count: { input: number; output: number; total: number }
  }[]
}

// ── Nickname storage (no-op stubs; backend registry is source of truth) ──────

import { API_BASE, authFetch } from "@/lib/api-client"

function loadNicknames(): Record<string, string> {
  return {}
}

function persistNickname(_modelId: string, _nickname: string) {
  // no-op — nicknames persist via POST /api/v1/models/registry
}

// ── Data Derivation ───────────────────────────────────────────────────────────

function detectProvider(source: string): Provider {
  const s = source.toLowerCase()
  if (s === "ollama") return "ollama"
  if (s === "bedrock") return "bedrock"
  if (s === "openai") return "openai"
  if (s === "groq") return "groq"
  if (s === "anthropic") return "anthropic"
  if (s === "nim" || s === "nvidia") return "nim"
  return "unknown"
}

function collectorForSource(source: string): string {
  const s = source.toLowerCase()
  if (s === "ollama") return "OllamaCollector"
  if (s === "bedrock") return "BedrockCollector"
  if (s === "nim" || s === "nvidia") return "NvidiaCollector"
  return "Manual"
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeApiModel(a: any): ModelRow {
  const source: string = a.source ?? "unknown"
  const provider = detectProvider(source)
  return {
    model_id:    a.model_id,
    provider,
    collector:   collectorForSource(source),
    firstSeenTs: a.registered_at ?? a.last_seen ?? new Date().toISOString(),
    lastEventTs: a.last_seen ?? a.registered_at ?? new Date().toISOString(),
    events24h:   0,
    alerts24h:   0,
    totalEvents: a.event_count ?? 0,
    totalAlerts: 0,
    avgTokens:   0,
    maxSeverity: a.max_severity ?? 0,
    nickname:    a.nickname ?? a.display_name ?? "",
    topRules:    [],
    recentEvents: [],
  }
}

// ── Visual Helpers ────────────────────────────────────────────────────────────

const PROVIDER_META: Record<Provider, { label: string; text: string; bg: string; dot: string }> = {
  ollama:    { label: "Ollama",      text: "text-[#8B7CF6]", bg: "bg-[#8B7CF6]/15", dot: "#8B7CF6" },
  bedrock:   { label: "AWS Bedrock", text: "text-[#FFB020]", bg: "bg-[#FFB020]/15", dot: "#FFB020" },
  openai:    { label: "OpenAI",      text: "text-primary",   bg: "bg-primary/15",   dot: "#00F5A0" },
  groq:      { label: "Groq",        text: "text-[#4D8AFF]", bg: "bg-[#4D8AFF]/15", dot: "#4D8AFF" },
  anthropic: { label: "Anthropic",   text: "text-destructive", bg: "bg-destructive/15", dot: "#FF4D6D" },
  nim:       { label: "NVIDIA NIM",  text: "text-[#76B900]", bg: "bg-[#76B900]/15", dot: "#76B900" },
  nvidia:    { label: "NVIDIA NIM",  text: "text-[#76B900]", bg: "bg-[#76B900]/15", dot: "#76B900" },
  unknown:   { label: "Unknown",     text: "text-muted-foreground", bg: "bg-secondary", dot: "#6B7570" },
}

function ProviderBadge({ provider }: { provider: Provider }) {
  const m = PROVIDER_META[provider]
  return (
    <Badge
      variant="outline"
      className={cn("rounded-[4px] font-sans text-[10px] font-medium gap-1.5 border-transparent", m.bg, m.text)}
    >
      <span className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: m.dot }} />
      {m.label}
    </Badge>
  )
}

function riskScore(model: ModelRow): { label: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"; cls: string } {
  const s = model.maxSeverity
  if (s >= 14) return { label: "CRITICAL", cls: "border-destructive/30 bg-destructive/10 text-destructive" }
  if (s >= 12) return { label: "HIGH",     cls: "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]" }
  if (s >= 7)  return { label: "MEDIUM",   cls: "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]" }
  return              { label: "LOW",      cls: "border-border bg-muted text-muted-foreground" }
}

function fmtDate(ts: string) {
  return new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric" })
}

function fmtDateTime(ts: string) {
  return new Date(ts).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  })
}

function fmtTime(ts: string) {
  return new Date(ts).toISOString().slice(11, 19)
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="border-b border-border">
      {[60, 100, 80, 50, 40, 40, 60, 55, 40].map((w, i) => (
        <td key={i} className="px-4 py-3.5">
          <div className="h-3 animate-pulse rounded bg-secondary" style={{ width: w }} />
        </td>
      ))}
    </tr>
  )
}

// ── Empty State ───────────────────────────────────────────────────────────────

function EmptyState({ onRegister, onOpenDemo }: { onRegister: () => void; onOpenDemo: () => void }) {
  return (
    <div className="flex flex-col items-center gap-6 py-24 text-center">
      <div className="flex size-16 items-center justify-center rounded-[6px] border border-border bg-card">
        <Database size={26} className="text-muted-foreground" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-heading text-[17px] font-semibold text-foreground">No models registered yet</p>
        <p className="max-w-[380px] font-sans text-xs leading-relaxed text-muted-foreground">
          Register a model to deploy it for monitoring and sandbox testing. Models seen by the collector appear on Sources, not here.
        </p>
      </div>
      <div className="flex gap-3">
        <Button variant="outline" size="sm" onClick={onOpenDemo} className="rounded-[6px]">
          Run Demo Activity
        </Button>
        <Button size="sm" onClick={onRegister} className="rounded-[6px]">
          <Plus data-icon="inline-start" size={11} />
          Register Model
        </Button>
      </div>
    </div>
  )
}

// ── Nickname Editor ───────────────────────────────────────────────────────────

function NicknameEditor({
  modelId,
  current,
  onChange,
  onDone,
}: {
  modelId: string
  current: string
  onChange: (v: string) => void
  onDone: () => void
}) {
  const [draft, setDraft] = useState(current)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length
  const tooLong = draft.trim().length > 0 && wordCount > 3

  function save() {
    const trimmed = draft.trim()
    onChange(trimmed)
    persistNickname(modelId, trimmed)
    onDone()
  }

  function cancel() {
    setDraft(current)
    onDone()
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save()
            if (e.key === "Escape") cancel()
          }}
          placeholder="e.g. Customer Support Bot"
          maxLength={48}
          className="rounded-[6px] border border-border bg-secondary px-3 py-2 font-heading text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/40"
        />
        <div className="flex items-center justify-between px-0.5">
          <span className={cn("font-sans text-[10.5px]", tooLong ? "text-[#FFB020]" : "text-muted-foreground")}>
            {tooLong ? "Keep to 2–3 words for clearest display" : "2–3 words · shown globally in place of the model ID"}
          </span>
          {draft.trim() && (
            <button
              type="button"
              onClick={() => { setDraft(""); persistNickname(modelId, ""); onChange(""); onDone() }}
              className="font-sans text-[10px] text-muted-foreground hover:text-destructive"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={save} className="rounded-[6px] h-7">
          <Check data-icon="inline-start" size={11} /> Save
        </Button>
        <Button variant="outline" size="sm" onClick={cancel} className="rounded-[6px] h-7">
          Cancel
        </Button>
      </div>
    </div>
  )
}

// ── Model Detail Panel ────────────────────────────────────────────────────────

function ModelDetailPanel({
  model,
  nickname,
  onNicknameChange,
  onClose,
}: {
  model: ModelRow
  nickname: string
  onNicknameChange: (v: string) => void
  onClose: () => void
}) {
  const [editingNick, setEditingNick] = useState(false)
  const risk = riskScore(model)

  const metaRows: [string, string][] = [
    ["Provider",       PROVIDER_META[model.provider].label],
    ["Collector",      model.collector],
    ["First Seen",     fmtDateTime(model.firstSeenTs)],
    ["Last Event",     fmtDateTime(model.lastEventTs)],
    ["Total Events",   String(model.totalEvents)],
    ["Total Alerts",   String(model.totalAlerts)],
    ["Avg Tokens/req", String(model.avgTokens)],
    ["Risk Score",     risk.label],
  ]

  return (
    <div className="fixed inset-0 z-50 flex" style={{ animation: "tup-fade-in 120ms ease both" }}>
      <div className="flex-1" onClick={onClose} style={{ backgroundColor: "rgba(0,0,0,0.6)" }} />
      <div
        className="flex w-[480px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-card"
        style={{ animation: "tup-slide-right 160ms cubic-bezier(0.16,1,0.3,1) both" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border px-6 py-5">
          <div className="flex flex-1 flex-col gap-2 pr-4">
            <ProviderBadge provider={model.provider} />

            {editingNick ? (
              <>
                <NicknameEditor
                  modelId={model.model_id}
                  current={nickname}
                  onChange={onNicknameChange}
                  onDone={() => setEditingNick(false)}
                />
                <span className="font-mono text-[10.5px] text-muted-foreground">{model.model_id}</span>
              </>
            ) : (
              <div className="flex flex-col gap-1">
                {nickname ? (
                  <>
                    <div className="group flex items-center gap-2">
                      <h2 className="font-heading text-base font-semibold leading-snug text-foreground">
                        {nickname}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setEditingNick(true)}
                        title="Edit nickname"
                        className="opacity-0 transition-opacity group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil size={11} />
                      </button>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">{model.model_id}</span>
                  </>
                ) : (
                  <div className="group flex items-center gap-2">
                    <h2 className="font-mono text-sm font-semibold leading-snug text-foreground">
                      {model.model_id}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingNick(true)}
                      title="Add nickname"
                      className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 font-sans text-[10.5px] text-muted-foreground hover:text-foreground"
                    >
                      <Pencil size={10} /> Add nickname
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <Button variant="ghost" size="icon-sm" onClick={onClose} className="mt-0.5 shrink-0 rounded-[6px]">
            <X size={14} />
          </Button>
        </div>

        {/* Metadata grid */}
        <div className="border-b border-border px-6 py-5">
          <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            {metaRows.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1">
                <span className="font-sans text-[9.5px] font-semibold uppercase tracking-widest text-muted-foreground">{k}</span>
                <span className="font-mono text-xs text-foreground/70">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top rules */}
        {model.topRules.length > 0 && (
          <div className="border-b border-border px-6 py-5">
            <p className="mb-3 font-sans text-[9.5px] font-semibold uppercase tracking-widest text-muted-foreground">
              Top Rules Triggered
            </p>
            <div className="flex flex-col gap-1.5">
              {model.topRules.map((r) => (
                <div
                  key={r.rule_id}
                  className="flex items-center justify-between rounded-[6px] border border-border bg-secondary px-3 py-2"
                >
                  <span className="font-mono text-xs text-destructive">{r.rule_id}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{r.count}x</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent events timeline */}
        <div className="flex-1 px-6 py-5">
          <p className="mb-3 font-sans text-[9.5px] font-semibold uppercase tracking-widest text-muted-foreground">
            Recent Events
          </p>
          {model.recentEvents.length === 0 ? (
            <p className="font-sans text-xs text-muted-foreground">No events yet.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {model.recentEvents.map((e, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-[6px] border border-border bg-secondary px-3 py-2"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[10.5px] text-foreground/70">{fmtTime(e.timestamp)}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{e.session_id.slice(0, 20)}…</span>
                  </div>
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {e.token_count.input}+{e.token_count.output}
                    <span className="ml-1 text-foreground/60">={e.token_count.total}t</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 border-t border-border px-6 py-4">
          <Link
            href={`/discover?model=${encodeURIComponent(model.model_id)}`}
            className="flex items-center gap-1.5 rounded-[6px] border border-border px-4 py-2 font-sans text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            <ExternalLink size={12} />
            View in Discover
          </Link>
          <button
            type="button"
            disabled
            title="Coming soon"
            className="flex cursor-not-allowed items-center gap-1.5 rounded-[6px] border border-border px-4 py-2 font-sans text-xs text-muted-foreground opacity-40"
          >
            Quarantine
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Register Model Panel ──────────────────────────────────────────────────────

const REGISTER_PROVIDERS: { value: RegisterProvider; label: string }[] = [
  { value: "ollama",    label: "Ollama (self-hosted)" },
  { value: "bedrock",   label: "Amazon Bedrock" },
  { value: "openai",    label: "OpenAI" },
  { value: "groq",      label: "Groq" },
  { value: "anthropic", label: "Anthropic" },
  { value: "nim",       label: "NVIDIA NIM" },
  { value: "custom",    label: "Custom / Other" },
]

const inputCls = "rounded-[6px] border-border bg-secondary font-mono text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-primary/40"
const selectCls = "w-full rounded-[6px] border border-border bg-secondary px-3 py-2 font-sans text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"

function FieldLabel({ children, optional }: { children: React.ReactNode; optional?: boolean }) {
  return (
    <label className="font-sans text-[11px] font-medium text-muted-foreground">
      {children}
      {optional && <span className="ml-1 text-muted-foreground/60">(optional)</span>}
    </label>
  )
}

function TextInput({
  label, placeholder, value, onChange, optional, hint,
}: {
  label: string; placeholder: string; value: string
  onChange: (v: string) => void; optional?: boolean; hint?: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel optional={optional}>{label}</FieldLabel>
      <Input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={inputCls}
      />
      {hint && <span className="font-sans text-[10px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

function CredentialField({ label, placeholder, value, onChange }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>{label}</FieldLabel>
      <div className="relative">
        <Lock size={11} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type={show ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-[6px] border border-border bg-secondary py-2 pl-8 pr-9 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
        >
          {show ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
      </div>
      <span className="font-sans text-[10px] text-muted-foreground">Stored at rest in the model registry</span>
    </div>
  )
}

function TagsInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [input, setInput] = useState("")

  const add = () => {
    const t = input.trim().toLowerCase()
    if (t && !tags.includes(t)) onChange([...tags, t])
    setInput("")
  }

  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel optional>Tags</FieldLabel>
      <div className="flex min-h-[38px] flex-wrap gap-1.5 rounded-[6px] border border-border bg-secondary px-2 py-2">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-[4px] bg-primary/15 px-2 py-0.5 font-mono text-[10.5px] text-primary"
          >
            {tag}
            <button type="button" onClick={() => onChange(tags.filter((t) => t !== tag))}>
              <X size={9} />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add() }
          }}
          placeholder={tags.length === 0 ? "Add tag, press Enter…" : ""}
          className="min-w-[120px] flex-1 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
    </div>
  )
}

function RegisterModelPanel({
  onClose,
  onSuccess,
  onNicknameSet,
}: {
  onClose: () => void
  onSuccess: (model: ModelRow) => void
  onNicknameSet: (modelId: string, nickname: string) => void
}) {
  const [provider, setProvider] = useState<RegisterProvider>("ollama")
  const [modelName, setModelName] = useState("")
  const [nickname, setNickname] = useState("")
  const [description, setDescription] = useState("")
  const [collectorType, setCollectorType] = useState("OllamaCollector")
  const [tags, setTags] = useState<string[]>([])
  const [endpointUrl, setEndpointUrl] = useState("http://localhost:11434")
  const [awsRegion, setAwsRegion] = useState("us-east-1")
  const [authType, setAuthType] = useState<"none" | "bearer" | "api_key">("none")
  const [apiKey, setApiKey] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [submitError, setSubmitError] = useState("")

  const nickWordCount = nickname.trim().split(/\s+/).filter(Boolean).length
  const nickTooLong = nickname.trim().length > 0 && nickWordCount > 3

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modelName.trim() || submitting || done) return
    setSubmitting(true)
    setSubmitError("")
    try {
      const providerVal = provider === "custom" ? "unknown" : provider
      const endpointVal = provider === "bedrock" ? awsRegion : endpointUrl
      const res = await authFetch(`${API_BASE}/api/v1/models/registry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: providerVal,
          model_id: modelName.trim(),
          endpoint_url: endpointVal || null,
          nickname: nickname.trim() || null,
          description: description.trim() || null,
          tags,
          auth_type: authType,
          api_key: apiKey.trim() || null,
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (res.status === 409) {
          setSubmitError("This model is already registered.")
        } else {
          setSubmitError(err.detail ?? `HTTP ${res.status}`)
        }
        setSubmitting(false)
        return
      }
      setSubmitting(false)
      setDone(true)
      setTimeout(() => { onSuccess({
        model_id: modelName.trim(),
        provider: providerVal as Provider,
        collector: collectorType,
        firstSeenTs: new Date().toISOString(),
        lastEventTs: new Date().toISOString(),
        events24h: 0, alerts24h: 0,
        totalEvents: 0, totalAlerts: 0, avgTokens: 0, maxSeverity: 0,
        nickname: nickname.trim(),
        topRules: [], recentEvents: [],
      }); onClose() }, 600)
    } catch (e) {
      setSubmitting(false)
      setSubmitError(String(e))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex" style={{ animation: "tup-fade-in 120ms ease both" }}>
      <div className="flex-1" onClick={onClose} style={{ backgroundColor: "rgba(0,0,0,0.6)" }} />
      <div
        className="flex w-[480px] shrink-0 flex-col border-l border-white/[0.08] bg-card"
        style={{ animation: "tup-slide-right 160ms cubic-bezier(0.16,1,0.3,1) both" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <h2 className="font-heading text-sm font-semibold text-foreground">Register AI Model</h2>
          <Button variant="ghost" size="icon-sm" onClick={onClose} className="rounded-[6px]">
            <X size={14} />
          </Button>
        </div>

        {/* Form — scrollable */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
          <div className="flex flex-col gap-5 px-6 py-6">
            {submitError && (
              <div className="rounded-[6px] border border-destructive/30 bg-destructive/5 px-3 py-2">
                <span className="font-mono text-xs text-destructive">{submitError}</span>
              </div>
            )}
            <TextInput
              label="Model Name / ID"
              placeholder="e.g. gpt-4o, llama3.2:3b"
              value={modelName}
              onChange={setModelName}
            />

            {/* Nickname */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel optional>Nickname</FieldLabel>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Customer Support Bot"
                maxLength={48}
                className="rounded-[6px] border border-border bg-secondary px-3 py-2 font-heading text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
              <span className={cn("font-sans text-[10px]", nickTooLong ? "text-[#FFB020]" : "text-muted-foreground")}>
                {nickTooLong
                  ? "Keep to 2–3 words for clearest display"
                  : "2–3 words · shown globally in place of the model ID"}
              </span>
            </div>

            {/* Provider */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Provider</FieldLabel>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as RegisterProvider)}
                className={selectCls}
              >
                {REGISTER_PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>

            {/* Provider-specific fields */}
            {(provider === "ollama" || provider === "custom") && (
              <TextInput
                label="Endpoint URL"
                placeholder={provider === "ollama" ? "http://localhost:11434" : "https://your-api.example.com"}
                value={endpointUrl}
                onChange={setEndpointUrl}
              />
            )}
            {provider === "openai" && (
              <TextInput
                label="API Base URL"
                placeholder="https://api.openai.com"
                value={endpointUrl}
                onChange={setEndpointUrl}
                optional
                hint="Leave blank for the default OpenAI endpoint"
              />
            )}
            {provider === "groq" && (
              <TextInput
                label="API Base URL"
                placeholder="https://api.groq.com/openai"
                value={endpointUrl}
                onChange={setEndpointUrl}
                optional
              />
            )}
            {provider === "anthropic" && (
              <TextInput
                label="API Base URL"
                placeholder="https://api.anthropic.com"
                value={endpointUrl}
                onChange={setEndpointUrl}
                optional
              />
            )}
            {provider === "nim" && (
              <TextInput
                label="API Base URL"
                placeholder="https://integrate.api.nvidia.com"
                value={endpointUrl}
                onChange={setEndpointUrl}
                optional
                hint="NVIDIA NIM OpenAI-compatible endpoint"
              />
            )}
            {provider === "bedrock" && (
              <TextInput label="AWS Region" placeholder="us-east-1" value={awsRegion} onChange={setAwsRegion} />
            )}

            {/* Auth */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Authentication</FieldLabel>
              <select
                value={authType}
                onChange={(e) => { setAuthType(e.target.value as typeof authType); if (e.target.value === "none") setApiKey("") }}
                className={selectCls}
              >
                <option value="none">None</option>
                <option value="bearer">Bearer Token</option>
                <option value="api_key">API Key header (X-API-Key)</option>
              </select>
            </div>
            {authType !== "none" && (
              <CredentialField
                label={authType === "bearer" ? "Bearer Token / API Key" : "API Key"}
                placeholder={
                  provider === "openai" ? "sk-…" :
                  provider === "groq" ? "gsk_…" :
                  provider === "anthropic" ? "sk-ant-…" :
                  provider === "nim" ? "nvapi-…" : "your-api-key"
                }
                value={apiKey}
                onChange={setApiKey}
              />
            )}

            {/* Description */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel optional>Description</FieldLabel>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description of this model's usage…"
                rows={3}
                className="resize-none rounded-[6px] border border-border bg-secondary px-3 py-2 font-sans text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>

            {/* Collector type */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel>Collector Type</FieldLabel>
              <select
                value={collectorType}
                onChange={(e) => setCollectorType(e.target.value)}
                className={selectCls}
              >
                {["OllamaCollector", "BedrockCollector", "OpenAI Middleware", "Agentless API", "Custom"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <TagsInput tags={tags} onChange={setTags} />
          </div>

          {/* Footer */}
          <div className="mt-auto flex gap-3 border-t border-border px-6 py-4">
            <Button
              type="submit"
              disabled={submitting || done || !modelName.trim()}
              className="flex-1 rounded-[6px]"
            >
              {done ? (
                <><Check data-icon="inline-start" size={13} /> Registered</>
              ) : submitting ? (
                <><Loader2 data-icon="inline-start" size={13} className="animate-spin" /> Registering…</>
              ) : (
                "Register Model"
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-[6px]"
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function ModelsClient() {
  const [models, setModels]           = useState<ModelRow[]>([])
  const [loading, setLoading]         = useState(true)
  const [apiError, setApiError]       = useState(false)
  const [selectedModel, setSelectedModel] = useState<ModelRow | null>(null)
  const [registerOpen, setRegisterOpen]   = useState(false)
  const [nicknames, setNicknames]     = useState<Record<string, string>>({})
  const [demoOpen, setDemoOpen]       = useState(false)

  useEffect(() => { setNicknames(loadNicknames()) }, [])

  const updateNickname = useCallback((modelId: string, value: string) => {
    setNicknames((prev) => {
      const next = { ...prev }
      if (value) next[modelId] = value
      else delete next[modelId]
      return next
    })
  }, [])

  const loadData = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/models`, { signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error("non-ok")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any[] = await res.json()
      setModels(raw.map(normalizeApiModel))
      setApiError(false)
    } catch {
      setApiError(true)
      setModels([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
    const id = setInterval(loadData, 30_000)
    return () => clearInterval(id)
  }, [loadData])

  const handleRegisterSuccess = useCallback((model: ModelRow) => {
    setModels((prev) => [model, ...prev])
    loadData()
  }, [loadData])

  const cutoff24h = new Date(Date.now() - 24 * 60 * 60e3)

  return (
    <div className="flex flex-col gap-4">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-xl font-bold text-foreground">AI Models Registry</h1>
          <p className="font-sans text-xs text-muted-foreground">
            Manually registered models for monitoring and sandbox use
          </p>
        </div>
        <Button
          onClick={() => setRegisterOpen(true)}
          size="sm"
          className="shrink-0 rounded-[6px]"
        >
          <Plus data-icon="inline-start" size={12} />
          Register Model
        </Button>
      </div>

      {apiError && (
        <div className="flex items-center gap-3 rounded-[6px] border border-[#FFB020]/30 bg-[#FFB020]/5 px-4 py-2.5">
          <span className="font-sans text-xs text-[#FFB020]">
            Manager unreachable — showing cached data
          </span>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-[6px] border border-white/[0.08]">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b border-border bg-card">
              {["Model", "Provider", "Collector", "Status", "Events 24h", "Alerts 24h", "Risk Score", "Registered", ""].map(
                (h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground"
                  >
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
            ) : models.length === 0 ? (
              <tr>
                <td colSpan={9}>
                  <EmptyState onRegister={() => setRegisterOpen(true)} onOpenDemo={() => setDemoOpen(true)} />
                </td>
              </tr>
            ) : (
              models.map((model) => {
                const isActive = new Date(model.lastEventTs) >= cutoff24h
                const risk = riskScore(model)
                const nick = model.nickname || nicknames[model.model_id] || ""
                return (
                  <tr
                    key={model.model_id}
                    onClick={() => setSelectedModel(model)}
                    className="cursor-pointer border-b border-border transition-colors hover:bg-white/[0.03]"
                  >
                    {/* MODEL cell — nickname stacked above model_id */}
                    <td className="px-4 py-3">
                      {nick ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-heading text-sm font-semibold leading-snug text-foreground">
                            {nick}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">{model.model_id}</span>
                        </div>
                      ) : (
                        <span className="font-mono text-xs font-medium text-foreground">
                          {model.model_id}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ProviderBadge provider={model.provider} />
                    </td>
                    <td className="px-4 py-3 font-sans text-xs text-muted-foreground">
                      {model.collector}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 font-sans text-xs", isActive ? "text-primary" : "text-muted-foreground")}>
                        <span className={cn("size-1.5 rounded-full", isActive ? "bg-primary" : "bg-muted-foreground/50")} />
                        {isActive ? "Active" : "Idle"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {model.events24h}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <span className={model.alerts24h > 0 ? "text-destructive" : "text-muted-foreground"}>
                        {model.alerts24h}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={cn("rounded-[4px] font-sans text-[10px] font-semibold", risk.cls)}>
                        {risk.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-sans text-xs text-muted-foreground">
                      {fmtDate(model.firstSeenTs)}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => { e.stopPropagation(); setSelectedModel(model) }}
                        className="rounded-[6px] h-7 gap-1 font-sans text-xs"
                      >
                        View <ChevronRight size={10} />
                      </Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && models.length > 0 && (
        <div className="flex items-center justify-between">
          <p className="font-sans text-xs text-muted-foreground">
            {models.length} model{models.length !== 1 ? "s" : ""} in registry
          </p>
        </div>
      )}

      {selectedModel && (
        <ModelDetailPanel
          model={selectedModel}
          nickname={(selectedModel.nickname || nicknames[selectedModel.model_id]) ?? ""}
          onNicknameChange={(v) => updateNickname(selectedModel.model_id, v)}
          onClose={() => setSelectedModel(null)}
        />
      )}
      {registerOpen && (
        <RegisterModelPanel
          onClose={() => setRegisterOpen(false)}
          onSuccess={handleRegisterSuccess}
          onNicknameSet={updateNickname}
        />
      )}
      <DemoActivityModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  )
}
