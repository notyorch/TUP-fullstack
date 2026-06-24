"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"
import type { EChartsOption } from "echarts"
import { EChart } from "./echart"
import { palette } from "@/lib/tup-data"
import type { ApiRule } from "@/lib/tup-api"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

// ── Lookups ───────────────────────────────────────────────────────────────────

const ATLAS_NAMES: Record<string, string> = {
  "AML.T0054": "LLM Prompt Injection",
  "AML.T0024": "Exfiltration via Inference API",
  "AML.T0048": "Unsafe Content Generation",
}

const OWASP_NAMES: Record<string, string> = {
  LLM01: "Prompt Injection",
  LLM02: "Sensitive Information Disclosure",
  LLM09: "Misinformation",
}

const NIST_NAMES: Record<string, string> = {
  "GOVERN-1.1": "AI Risk Policies",
  "GOVERN-1.2": "AI Accountability",
  "MAP-3.5":    "Data Risk Mapping",
  "MAP-5.1":    "Output Likelihood Assessment",
}

const EU_NAMES: Record<string, string> = {
  "Article 9":  "Risk Management System",
  "Article 10": "Data and Data Governance",
  "Article 15": "Accuracy, Robustness & Cybersecurity",
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function severityBadgeCls(level: number): string {
  if (level >= 15) return "border-destructive/30 bg-destructive/10 text-destructive"
  if (level >= 12) return "border-[#FFB020]/30 bg-[#FFB020]/10 text-[#FFB020]"
  if (level >= 7)  return "border-[#4D8AFF]/30 bg-[#4D8AFF]/10 text-[#4D8AFF]"
  return "border-border bg-muted text-muted-foreground"
}

function severityLabel(level: number): string {
  if (level >= 15) return "Critical"
  if (level >= 12) return "High"
  if (level >= 7)  return "Medium"
  return "Low"
}

function severityColor(level: number): string {
  if (level >= 15) return "#FF4D6D"
  if (level >= 12) return "#FFB020"
  if (level >= 7)  return "#4D8AFF"
  return "#00F5A0"
}

// ── Expandable rule row ───────────────────────────────────────────────────────

function RuleRow({ rule }: { rule: ApiRule }) {
  const [open, setOpen] = useState(false)
  const fm = rule.framework_mapping

  return (
    <div className="overflow-hidden rounded-[6px] border border-white/[0.08]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 bg-card px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
      >
        <Badge
          variant="outline"
          className={cn("shrink-0 rounded-[4px] font-mono text-[10px] font-semibold tabular-nums", severityBadgeCls(rule.level))}
        >
          {severityLabel(rule.level)}&nbsp;{rule.level}
        </Badge>

        <span className="flex-1 font-sans text-sm text-foreground">{rule.title}</span>

        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          {rule.match.field}
        </span>

        <Badge
          variant="outline"
          className={cn(
            "shrink-0 rounded-[4px] font-mono text-[10px]",
            rule.response.action === "block"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-border bg-muted text-muted-foreground"
          )}
        >
          {rule.response.action}
        </Badge>

        <span className="shrink-0 text-muted-foreground">
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border bg-background px-4 py-4">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <p className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Detection Origin
              </p>
              <div className="flex flex-col gap-2">
                <DetailRow label="Rule ID" value={rule.id} mono />
                <DetailRow label="Monitors" value={`${rule.match.field} field`} />
                <DetailRow
                  label="Severity"
                  value={`Level ${rule.level} · ${severityLabel(rule.level)}`}
                  valueColor={severityColor(rule.level)}
                />
                <DetailRow
                  label="Action"
                  value={rule.response.action}
                  valueColor={rule.response.action === "block" ? "#FF4D6D" : "#9AA39D"}
                />
                <DetailRow label="Status" value={rule.enabled ? "Enabled" : "Disabled"} />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Framework Mapping
              </p>
              <div className="flex flex-col gap-2">
                <FrameworkRow badge={fm.mitre_atlas}  framework="MITRE ATLAS"       name={ATLAS_NAMES[fm.mitre_atlas] ?? fm.mitre_atlas}   color="#00F5A0" />
                <FrameworkRow badge={fm.owasp_llm}    framework="OWASP LLM Top 10"  name={OWASP_NAMES[fm.owasp_llm] ?? fm.owasp_llm}       color="#FFB020" />
                <FrameworkRow badge={fm.nist_ai_rmf}  framework="NIST AI RMF"       name={NIST_NAMES[fm.nist_ai_rmf] ?? fm.nist_ai_rmf}    color="#8B7CF6" />
                <FrameworkRow badge={fm.eu_ai_act}    framework="EU AI Act"          name={EU_NAMES[fm.eu_ai_act] ?? fm.eu_ai_act}           color="#4D8AFF" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function DetailRow({
  label, value, mono = false, valueColor = "#9AA39D",
}: {
  label: string; value: string; mono?: boolean; valueColor?: string
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="w-20 shrink-0 font-sans text-[11px] text-muted-foreground">{label}</span>
      <span
        className={cn("text-[11px]", mono ? "font-mono" : "font-sans")}
        style={{ color: valueColor }}
      >
        {value}
      </span>
    </div>
  )
}

function FrameworkRow({ badge, framework, name, color }: { badge: string; framework: string; name: string; color: string }) {
  return (
    <div className="flex items-start gap-2">
      <span
        className="mt-0.5 shrink-0 rounded-[4px] px-1.5 py-0.5 font-mono text-[9px]"
        style={{ backgroundColor: color + "18", color, border: `1px solid ${color}33` }}
      >
        {badge}
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="font-sans text-[10px] text-muted-foreground">{framework}</span>
        <span className="font-sans text-[11px] text-foreground/60">{name}</span>
      </div>
    </div>
  )
}

// ── Chart helpers ─────────────────────────────────────────────────────────────

const tooltip = {
  backgroundColor: "#111613",
  borderColor: palette.grid,
  textStyle: { color: "#FFFFFF", fontSize: 12 },
}
const rootText = { color: palette.axis, fontSize: 11, fontFamily: "inherit" }

function ChartPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="relative flex flex-col rounded-[6px] border border-white/[0.08] bg-card p-5 pt-8">
      <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
        <span className="block whitespace-nowrap rounded-[4px] border border-border bg-secondary px-3 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          {title}
        </span>
      </div>
      {children}
    </section>
  )
}

function SeverityChart({ rules }: { rules: ApiRule[] }) {
  const buckets = [
    { label: "Critical (15)",  color: palette.rose,    min: 15, max: 99 },
    { label: "High (12–14)",   color: palette.amber,   min: 12, max: 14 },
    { label: "Medium (7–11)",  color: palette.blue,    min: 7,  max: 11 },
    { label: "Low (0–6)",      color: palette.emerald, min: 0,  max: 6  },
  ]
  const data = buckets.map((b) => ({
    name: b.label,
    value: rules.filter((r) => r.level >= b.min && r.level <= b.max).length,
    itemStyle: { color: b.color, borderRadius: [0, 2, 2, 0] },
  }))
  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: { ...tooltip, trigger: "axis", axisPointer: { type: "none" } },
    grid: { left: 8, right: 36, top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: "value", minInterval: 1,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
      splitLine: { lineStyle: { color: palette.grid, type: "dashed" } },
    },
    yAxis: {
      type: "category", data: data.map((d) => d.name),
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
    },
    series: [{
      type: "bar", data, barMaxWidth: 20,
      label: { show: true, position: "right" as const, color: "#9AA39D", fontSize: 11, formatter: "{c}" },
    }],
  }
  return <ChartPanel title="Rules by Severity"><div className="h-44"><EChart option={option} /></div></ChartPanel>
}

function FieldSplitChart({ rules }: { rules: ApiRule[] }) {
  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: { ...tooltip, trigger: "item" },
    legend: { bottom: 0, icon: "circle", itemWidth: 8, itemHeight: 8, textStyle: { color: palette.axis, fontSize: 11 } },
    series: [{
      type: "pie", radius: ["48%", "68%"], center: ["50%", "42%"], avoidLabelOverlap: false,
      label: {
        show: true, position: "center",
        formatter: `{a|${rules.length}}\n{b|rules}`,
        rich: {
          a: { fontSize: 22, fontWeight: "bold", color: "#FFFFFF", lineHeight: 28 },
          b: { fontSize: 11, color: palette.axis, lineHeight: 18 },
        },
      },
      labelLine: { show: false },
      data: [
        { name: "prompt",   value: rules.filter((r) => r.match.field === "prompt").length,   itemStyle: { color: palette.emerald } },
        { name: "response", value: rules.filter((r) => r.match.field === "response").length, itemStyle: { color: palette.purple } },
      ],
    }],
  }
  return <ChartPanel title="Monitored Field"><div className="h-44"><EChart option={option} /></div></ChartPanel>
}

function ActionSplitChart({ rules }: { rules: ApiRule[] }) {
  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: { ...tooltip, trigger: "item" },
    legend: { bottom: 0, icon: "circle", itemWidth: 8, itemHeight: 8, textStyle: { color: palette.axis, fontSize: 11 } },
    series: [{
      type: "pie", radius: ["48%", "68%"], center: ["50%", "42%"], avoidLabelOverlap: false,
      label: { show: false }, labelLine: { show: false },
      data: [
        { name: "log",   value: rules.filter((r) => r.response.action === "log").length,   itemStyle: { color: palette.blue } },
        { name: "block", value: rules.filter((r) => r.response.action === "block").length, itemStyle: { color: palette.rose } },
      ],
    }],
  }
  return <ChartPanel title="Detection Action"><div className="h-44"><EChart option={option} /></div></ChartPanel>
}

// ── Public component ──────────────────────────────────────────────────────────

export function RulesPageClient({ rules }: { rules: ApiRule[] }) {
  const byAtlas = new Map<string, ApiRule[]>()
  for (const rule of rules) {
    const tech = rule.framework_mapping.mitre_atlas
    if (!byAtlas.has(tech)) byAtlas.set(tech, [])
    byAtlas.get(tech)!.push(rule)
  }

  const enabledCount = rules.filter((r) => r.enabled).length
  const atlasCount   = byAtlas.size
  const owaspCount   = new Set(rules.map((r) => r.framework_mapping.owasp_llm)).size

  const stats = [
    { v: rules.length, l: "rules" },
    { v: enabledCount, l: "enabled" },
    { v: atlasCount,   l: "ATLAS techniques" },
    { v: owaspCount,   l: "OWASP categories" },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* KPIs */}
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        {stats.map(({ v, l }, i) => (
          <span key={l} className="flex items-baseline gap-1.5">
            {i > 0 && <span className="text-border">·</span>}
            <span className="font-heading text-2xl font-bold text-foreground">{v}</span>
            <span className="font-sans text-xs text-muted-foreground">{l}</span>
          </span>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SeverityChart rules={rules} />
        <FieldSplitChart rules={rules} />
        <ActionSplitChart rules={rules} />
      </div>

      {/* Rules grouped by ATLAS technique */}
      {[...byAtlas.entries()].map(([tech, techRules]) => (
        <div key={tech} className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold text-primary">{tech}</span>
            <span className="font-heading text-sm font-semibold text-foreground">
              {ATLAS_NAMES[tech] ?? tech}
            </span>
            <span className="ml-auto font-sans text-xs text-muted-foreground">
              {techRules.length} rule{techRules.length !== 1 ? "s" : ""}
            </span>
          </div>
          <Separator />
          <div className="flex flex-col gap-1.5">
            {techRules.map((rule) => (
              <RuleRow key={rule.id} rule={rule} />
            ))}
          </div>
        </div>
      ))}

      {rules.length === 0 && (
        <p className="py-16 text-center font-sans text-sm text-muted-foreground">
          No rules loaded — is the manager running?
        </p>
      )}
    </div>
  )
}
