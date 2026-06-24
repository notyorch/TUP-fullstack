"use client"

import type { EChartsOption } from "echarts"
import { EChart } from "./echart"
import { palette } from "@/lib/tup-data"
import type { ApiCategoryPoint } from "@/lib/tup-api"

const OWASP_NAMES: Record<string, string> = {
  LLM01: "Prompt Injection",
  LLM02: "Sensitive Info Disclosure",
  LLM03: "Supply Chain",
  LLM04: "Data & Model Poisoning",
  LLM05: "Improper Output Handling",
  LLM06: "Excessive Agency",
  LLM07: "System Prompt Leakage",
  LLM08: "Vector & Embedding Weaknesses",
  LLM09: "Misinformation",
  LLM10: "Unbounded Consumption",
}

const ATLAS_NAMES: Record<string, string> = {
  "AML.T0054": "LLM Prompt Injection",
  "AML.T0024": "Exfiltration via Inference API",
  "AML.T0048": "Unsafe Content Generation",
}

const tooltip = {
  backgroundColor: "#111613",
  borderColor: palette.grid,
  textStyle: { color: "#FFFFFF", fontSize: 12 },
}
const rootText = { color: palette.axis, fontSize: 11, fontFamily: "inherit" }

// ── Panel wrapper ─────────────────────────────────────────────────────────────

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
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

// ── OWASP Coverage donut ──────────────────────────────────────────────────────

export function OWASPCoverageChart({ coveredCount }: { coveredCount: number }) {
  const uncovered = 10 - coveredCount

  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: {
      ...tooltip,
      trigger: "item",
      formatter: "{b}: {c} / 10",
    },
    legend: {
      bottom: 0,
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: palette.axis, fontSize: 11 },
    },
    series: [
      {
        type: "pie",
        radius: ["50%", "72%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: false,
        label: {
          show: true,
          position: "center",
          formatter: `{a|${coveredCount}}\n{b|of 10}`,
          rich: {
            a: { fontSize: 24, fontWeight: "bold", color: "#FFFFFF", lineHeight: 30 },
            b: { fontSize: 11, color: palette.axis, lineHeight: 18 },
          },
        },
        labelLine: { show: false },
        data: [
          { name: "Covered", value: coveredCount, itemStyle: { color: palette.emerald } },
          { name: "Gap",     value: uncovered,    itemStyle: { color: "#232B27" } },
        ],
      },
    ],
  }

  return (
    <Panel title="OWASP LLM Top 10 Coverage">
      <div className="h-56">
        <EChart option={option} />
      </div>
    </Panel>
  )
}

// ── Alert activity by OWASP (horizontal bar) ──────────────────────────────────

export function AlertsByOWASPChart({ categories }: { categories: ApiCategoryPoint[] }) {
  const sorted = [...categories].sort((a, b) => b.count - a.count)
  const names  = sorted.map((c) => OWASP_NAMES[c.owasp_mapping] ?? c.owasp_mapping)
  const counts = sorted.map((c) => c.count)
  const codes  = sorted.map((c) => c.owasp_mapping)

  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: "none" },
      formatter: (params: unknown) => {
        const p = (params as { name: string; value: number; dataIndex: number }[])[0]
        return `<span style="color:#9AA39D;font-size:11px">${codes[p.dataIndex]} · ${p.name}</span><br/><b style="color:#fff">${p.value} alerts</b>`
      },
    },
    grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: "value",
      minInterval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
      splitLine: { lineStyle: { color: palette.grid, type: "dashed" } },
    },
    yAxis: {
      type: "category",
      data: names,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
    },
    series: [
      {
        type: "bar",
        data: counts,
        barMaxWidth: 18,
        itemStyle: {
          color: palette.emerald,
          borderRadius: [0, 2, 2, 0],
        },
        label: {
          show: true,
          position: "right",
          color: "#9AA39D",
          fontSize: 11,
          formatter: "{c}",
        },
      },
    ],
  }

  const empty = categories.length === 0

  return (
    <Panel title="Active Alerts by OWASP Category">
      <div className="h-56 flex items-center justify-center">
        {empty ? (
          <p className="font-sans text-sm text-muted-foreground">No alerts yet</p>
        ) : (
          <EChart option={option} />
        )}
      </div>
    </Panel>
  )
}

// ── Rules per ATLAS technique (bar) ──────────────────────────────────────────

export function ATLASRuleCountChart({
  atlasCounts,
}: {
  atlasCounts: { tech: string; count: number }[]
}) {
  const names  = atlasCounts.map((a) => ATLAS_NAMES[a.tech] ?? a.tech)
  const counts = atlasCounts.map((a) => a.count)

  const option: EChartsOption = {
    textStyle: rootText,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: "none" },
    },
    grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
    xAxis: {
      type: "category",
      data: atlasCounts.map((a) => a.tech),
      axisLine: { lineStyle: { color: palette.grid } },
      axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: palette.axis, fontSize: 11 },
      splitLine: { lineStyle: { color: palette.grid, type: "dashed" } },
    },
    series: [
      {
        type: "bar",
        data: counts.map((v, i) => ({
          value: v,
          name: names[i],
          itemStyle: {
            color: [palette.emerald, palette.amber, palette.blue][i % 3],
            borderRadius: [2, 2, 0, 0],
          },
        })),
        barMaxWidth: 40,
        label: {
          show: true,
          position: "top",
          color: "#9AA39D",
          fontSize: 11,
          formatter: "{c} rules",
        },
      },
    ],
  }

  return (
    <Panel title="Rules per ATLAS Technique">
      <div className="h-56">
        <EChart option={option} />
      </div>
    </Panel>
  )
}
