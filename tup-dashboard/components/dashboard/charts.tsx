"use client"

import { useEffect, useState } from "react"

/**
 * Dashboard chart components for TUP Overview page.
 *
 * CHART CONTRACT (read before migrating to another library):
 * ─────────────────────────────────────────────────────────
 * Every chart component must expose:
 *   1. A <Panel title="…"> wrapper — no-bg card with a floating capsule title.
 *   2. A fixed height container (currently h-64 = 256px) wrapping the chart renderer.
 *   3. Colors sourced exclusively from `palette` in lib/tup-data.ts — never hardcoded hex inside components.
 *   4. A `textStyle: { color: palette.axis }` at the EChartsOption root to override the library default.
 *   5. Axis labels, split lines and legend text all use palette.axis (#6B7570).
 *   6. Tooltip: bg #111613, border palette.grid, text #FFFFFF.
 *
 * To migrate to another chart library:
 *   - Replace <EChart option={…}/> with the new renderer, keeping <Panel> and height container.
 *   - Map EChartsOption fields to the new API using the comments per component below.
 *   - Keep all color references pointing to `palette` — no hex literals in JSX.
 */

import type { EChartsOption } from "echarts"
import { EChart } from "./echart"
import { palette } from "@/lib/tup-data"
import type { ApiTimelinePoint, ApiSeverity, ApiCategoryPoint, ApiModel, ApiPolicySummary, ApiEvent } from "@/lib/tup-api"
import { buildRagTimelineFromEvents, totalRetrievalChunks } from "@/lib/rag-utils"
import { ChartEmptyOverlay } from "@/components/dashboard/live-data-banner"

const OWASP_NAMES: Record<string, string> = {
  LLM01: "Prompt Injection",
  LLM02: "Insecure Output",
  LLM03: "Training Poisoning",
  LLM04: "Model DoS",
  LLM05: "Supply Chain",
  LLM06: "Sensitive Info",
  LLM07: "Insecure Plugin",
  LLM08: "Excessive Agency",
  LLM09: "Overreliance",
  LLM10: "Model Theft",
}

// ─── Shared panel wrapper ────────────────────────────────────────────────────

function Panel({
  title,
  className,
  delay = 0,
  children,
}: {
  title: string
  className?: string
  delay?: number
  children: React.ReactNode
}) {
  return (
    <section
      className={`relative flex flex-col rounded-lg border border-[#232B27] p-5 pt-8 ${className ?? ""}`}
      style={{
        animation: "tup-scale-in 0.45s cubic-bezier(0.22,1,0.36,1) both",
        animationDelay: `${delay}ms`,
      }}
    >
      {/* Floating capsule title — centered on top border, bg masks the border line */}
      <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
        <span className="block whitespace-nowrap rounded-full bg-[#161C19] px-4 py-1 font-heading text-[11px] font-medium uppercase tracking-widest text-foreground">
          {title}
        </span>
      </div>
      {children}
    </section>
  )
}

// ─── Shared ECharts primitives ───────────────────────────────────────────────

const baseGrid = { left: 8, right: 16, top: 12, bottom: 8, containLabel: true }
const axisLine = { lineStyle: { color: palette.grid } }
const axisLabel = { color: palette.axis, fontSize: 11 }
const splitLine = { lineStyle: { color: palette.grid, type: "dashed" as const } }

/** Root-level textStyle applied to every option so ECharts overrides its internal default color. */
const rootText = { color: palette.axis, fontSize: 11, fontFamily: "inherit" }

const tooltip = {
  backgroundColor: "#111613",
  borderColor: palette.grid,
  textStyle: { color: "#FFFFFF", fontSize: 12 },
}

// ─── Components ──────────────────────────────────────────────────────────────

/**
 * Last24hAlerts — smooth area line chart.
 *
 * Data:  last24hHours (x labels, string[12]) · last24hAlerts (y values, number[12])
 * Color: emerald (#00F5A0) line + gradient fill fade to transparent
 * Grid:  xl:col-span-2 (2/3 of the 3-col chart row)
 * Migration: line chart, single series, area fill with vertical gradient
 */
export function Last24hAlerts({ timeline }: { timeline?: ApiTimelinePoint[] | null }) {
  const hasData = timeline != null && timeline.length > 0

  const option: EChartsOption = {
    textStyle: rootText,
    grid: baseGrid,
    tooltip: { ...tooltip, trigger: "axis" },
    xAxis: {
      type: "category",
      data: hasData ? timeline!.map((p) => p.hour) : [],
      axisLine,
      axisLabel,
      axisTick: { show: false },
    },
    yAxis: {
      type: "value",
      axisLabel,
      splitLine,
      axisLine: { show: false },
    },
    series: [
      {
        type: "line",
        smooth: true,
        symbol: "none",
        data: hasData ? timeline!.map((p) => p.count) : [],
        lineStyle: { color: palette.emerald, width: 2.5 },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(0,245,160,0.30)" },
              { offset: 1, color: "rgba(0,245,160,0)" },
            ],
          },
        },
      },
    ],
  }
  return (
    <Panel title="Last 24 Hour Alerts" className="md:col-span-2 xl:col-span-2" delay={50}>
      <div className="h-52 sm:h-64">
        {!hasData ? <ChartEmptyOverlay /> : <EChart option={option} />}
      </div>
    </Panel>
  )
}

/**
 * ActivityBySeverity — 2×2 stat grid (no chart renderer).
 *
 * Data:  severity[] from tup-data — { label, value, sub, color }
 * Color: each tile uses s.color (rose/amber/blue/emerald per severity level)
 * Sub:   text-muted-foreground (#6B7570) — "Rule level X to Y" labels
 * Migration: pure React JSX — no chart library needed, swap styles only
 */
export function ActivityBySeverity({ severity: apiSev }: { severity?: ApiSeverity | null }) {
  const tiles = [
    { label: "Critical", value: apiSev?.critical ?? 0, sub: "Rule level 15",   color: palette.rose },
    { label: "High",     value: apiSev?.high     ?? 0, sub: "Rule level 12–14", color: palette.amber },
    { label: "Medium",   value: apiSev?.medium   ?? 0, sub: "Rule level 7–11",  color: palette.blue },
    { label: "Low",      value: apiSev?.low      ?? 0, sub: "Rule level 0–6",   color: palette.emerald },
  ]

  return (
    <Panel title="Activity by Severity" delay={110}>
      <div className="grid h-52 grid-cols-2 gap-3 sm:h-64 sm:gap-4">
        {tiles.map((s) => (
          <div key={s.label} className="flex flex-col justify-center rounded-lg p-4">
            <span className="font-heading text-3xl font-bold tracking-tight" style={{ color: s.color }}>
              {s.value.toLocaleString()}
            </span>
            <span className="mt-1 text-sm font-medium text-foreground">{s.label} severity</span>
            <span className="mt-0.5 text-[11px] text-muted-foreground">{s.sub}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

/**
 * RiskByCategory — donut pie chart + vertical legend.
 *
 * Data:  riskByCategory[] — { name, value, color }
 * Layout: donut center at 32% / 50%, legend right-aligned vertical
 * Colors: rose/amber/purple/emerald/blue per category (palette tokens)
 * Migration: donut/pie chart, legend outside right, circle legend icons 8×8
 */
const CATEGORY_COLORS = [palette.rose, palette.amber, palette.purple, palette.emerald, palette.blue]

export function RiskByCategory({ categories }: { categories?: ApiCategoryPoint[] | null }) {
  const data = (categories ?? []).map((c, i) => ({
    name: OWASP_NAMES[c.owasp_mapping] ?? c.owasp_mapping,
    value: c.count,
    itemStyle: { color: CATEGORY_COLORS[i % CATEGORY_COLORS.length] },
  }))

  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: { ...tooltip, trigger: "item" },
    legend: {
      orient: "vertical",
      right: 0,
      top: "center",
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: palette.axis, fontSize: 12 },
    },
    series: [
      {
        type: "pie",
        radius: ["55%", "78%"],
        center: ["32%", "50%"],
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        data,
      },
    ],
  }
  return (
    <Panel title="Risk by Category" delay={170}>
      <div className="h-52 sm:h-64">
        {data.length === 0 ? <ChartEmptyOverlay /> : <EChart option={option} />}
      </div>
    </Panel>
  )
}

/**
 * TopRiskyModels — horizontal bar, risk score 0–100 (max_severity / 15 * 100).
 *
 * Data:  ApiModel[] sorted desc by max_severity, top 5
 * Color: purple (#8B7CF6) bars, borderRadius right corners only
 * Fallback: riskyAgents mock when models is null
 */
export function TopRiskyModels({ models }: { models?: ApiModel[] | null }) {
  const top5 = models != null && models.length > 0
    ? [...models].sort((a, b) => b.max_severity - a.max_severity).slice(0, 5)
    : []

  const names  = top5.map((m) => m.display_name)
  const scores = top5.map((m) => Math.round((m.max_severity / 15) * 100))

  const option: EChartsOption = {
    textStyle: rootText,
    grid: baseGrid,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params: unknown) => {
        const p = (params as { name: string; value: number }[])[0]
        return `<span style="color:#9AA39D;font-size:11px">${p.name}</span><br/><b style="color:#fff">Risk score: ${p.value}</b>`
      },
    },
    xAxis: {
      type: "value",
      max: 100,
      axisLabel,
      splitLine,
      axisLine: { show: false },
    },
    yAxis: {
      type: "category",
      data: names,
      axisLine,
      axisLabel: { ...axisLabel, fontFamily: "monospace" },
      axisTick: { show: false },
    },
    series: [
      {
        type: "bar",
        data: scores,
        barWidth: "55%",
        itemStyle: { color: palette.purple, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: "right", color: palette.axis, fontSize: 11, formatter: "{c}" },
      },
    ],
  }
  return (
    <Panel title="Top Risky Models" delay={230}>
      <div className="h-52 sm:h-64">
        {top5.length === 0 ? <ChartEmptyOverlay /> : <EChart option={option} />}
      </div>
    </Panel>
  )
}

/**
 * PolicyCompliance — vertical bar chart (Allowed / Warned / Blocked).
 *
 * Data:  ApiPolicySummary from /api/v1/stats/policy-summary
 * Color: emerald=allowed · amber=warned · rose=blocked
 * Fallback: policyCompliance mock when summary is null
 */
export function PolicyCompliance({ summary }: { summary?: ApiPolicySummary | null }) {
  const data = [
    { name: "Allowed", value: summary?.allowed ?? 0, color: palette.emerald },
    { name: "Warned",  value: summary?.warned  ?? 0, color: palette.amber },
    { name: "Blocked", value: summary?.blocked  ?? 0, color: palette.rose },
  ]

  const option: EChartsOption = {
    textStyle: rootText,
    grid: baseGrid,
    tooltip: { ...tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: {
      type: "category",
      data: data.map((p) => p.name),
      axisLine,
      axisLabel,
      axisTick: { show: false },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel,
      splitLine,
      axisLine: { show: false },
    },
    series: [
      {
        type: "bar",
        barWidth: "45%",
        data: data.map((p) => ({
          value: p.value,
          itemStyle: { color: p.color, borderRadius: [4, 4, 0, 0] },
        })),
        label: { show: true, position: "top", color: palette.axis, fontSize: 11, formatter: "{c}" },
      },
    ],
  }
  return (
    <Panel title="Policy Compliance" delay={290}>
      <div className="h-52 sm:h-64">
        <EChart option={option} />
      </div>
    </Panel>
  )
}

/**
 * RagActivity — retrieval events per hour from live telemetry (GET /events).
 */
export function RagActivity() {
  const [timeline, setTimeline] = useState<ApiTimelinePoint[] | null>(null)
  const [chunkTotal, setChunkTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { API_BASE, authFetch } = await import("@/lib/api-client")
        const res = await authFetch(`${API_BASE}/api/v1/events?limit=200`, {
          signal: AbortSignal.timeout(3000),
        })
        if (!res.ok) throw new Error("non-ok")
        const events = (await res.json()) as ApiEvent[]
        if (cancelled) return
        setTimeline(buildRagTimelineFromEvents(events))
        setChunkTotal(totalRetrievalChunks(events))
      } catch {
        if (!cancelled) {
          setTimeline(null)
          setChunkTotal(0)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  const hasData = timeline != null && timeline.length > 0
  const option: EChartsOption = {
    textStyle: rootText,
    grid: baseGrid,
    tooltip: { ...tooltip, trigger: "axis" },
    xAxis: {
      type: "category",
      data: hasData ? timeline!.map((p) => `${p.hour}:00`) : [],
      axisLine,
      axisLabel,
      axisTick: { show: false },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel,
      splitLine,
      axisLine: { show: false },
    },
    series: [
      {
        type: "bar",
        data: hasData ? timeline!.map((p) => p.count) : [],
        itemStyle: { color: palette.purple, borderRadius: [4, 4, 0, 0] },
        label: { show: true, position: "top", color: palette.axis, fontSize: 11, formatter: "{c}" },
      },
    ],
  }

  return (
    <Panel title="RAG Activity" delay={350}>
      <div className="relative h-52 sm:h-64">
        {!loading && !hasData ? (
          <ChartEmptyOverlay />
        ) : (
          <EChart option={option} />
        )}
      </div>
      {!loading && hasData && (
        <p className="mt-2 font-mono text-[10px] text-muted-foreground">
          {chunkTotal} chunk{chunkTotal !== 1 ? "s" : ""} retrieved across {timeline!.reduce((s, p) => s + p.count, 0)} event{timeline!.reduce((s, p) => s + p.count, 0) !== 1 ? "s" : ""}
        </p>
      )}
    </Panel>
  )
}

/**
 * EventsBy24hBar — 24-hour rolling vertical bar chart.
 *
 * Builds a 24-slot window ending at the current local hour ("Now").
 * X-axis: hours ordered oldest→newest; last bar labeled "Now" and highlighted.
 * Y-axis: event count. Zero-count slots render as dim grid-color bars.
 */
export function EventsBy24hBar({ timeline }: { timeline?: ApiTimelinePoint[] | null }) {
  const currentHour = new Date().getHours()

  const slots = Array.from({ length: 24 }, (_, i) => (currentHour - 23 + i + 24) % 24)

  const countMap: Record<string, number> = {}
  if (timeline) {
    for (const p of timeline) countMap[p.hour] = p.count
  }

  const labels = slots.map((h, i) =>
    i === 23 ? "Now" : `${String(h).padStart(2, "0")}:00`
  )
  const counts = slots.map((h) => countMap[String(h).padStart(2, "0")] ?? 0)
  const total = counts.reduce((a, b) => a + b, 0)

  const option: EChartsOption = {
    textStyle: rootText,
    grid: { left: 8, right: 16, top: 12, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: (params: unknown) => {
        const p = (params as { name: string; value: number }[])[0]
        return `<span style="color:#9AA39D;font-size:11px">${p.name}</span><br/><b style="color:#fff">${p.value} event${p.value !== 1 ? "s" : ""}</b>`
      },
    },
    xAxis: {
      type: "category",
      data: labels,
      axisLine,
      axisTick: { show: false },
      axisLabel: {
        ...axisLabel,
        fontFamily: "monospace",
        fontSize: 10,
        interval: 1,
        rotate: 45,
      },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel,
      splitLine,
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        type: "bar",
        data: counts.map((v, i) => ({
          value: v,
          itemStyle: {
            color: i === 23
              ? palette.emerald
              : v > 0
                ? "rgba(0,245,160,0.45)"
                : palette.grid,
            borderRadius: [2, 2, 0, 0],
          },
        })),
        barCategoryGap: "30%",
      },
    ],
  }

  return (
    <Panel title={`Event Volume · Last 24 h · ${total} total`} delay={0}>
      <div className="h-52 sm:h-64">
        {timeline !== null && total === 0 ? (
          <ChartEmptyOverlay />
        ) : (
          <EChart option={option} />
        )}
      </div>
    </Panel>
  )
}
