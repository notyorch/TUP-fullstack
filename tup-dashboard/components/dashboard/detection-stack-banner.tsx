"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { API_BASE, authFetch } from "@/lib/api-client"
import type { ApiHealth } from "@/lib/tup-api"

export function DetectionStackBanner() {
  const [health, setHealth] = useState<ApiHealth | null>(null)

  useEffect(() => {
    let cancelled = false
    authFetch(`${API_BASE}/api/v1/health`, { signal: AbortSignal.timeout(4000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ApiHealth | null) => {
        if (!cancelled) setHealth(data)
      })
      .catch(() => {
        if (!cancelled) setHealth(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!health || health.detection_stack === "full") return null

  const disconnected: string[] = []
  if (health.sentinel_status === "not_connected") disconnected.push("Sentinel (L2)")
  if (health.judge_status === "not_connected") disconnected.push("LLM Judge (L3)")
  if (disconnected.length === 0) return null

  return (
    <div className="border-b border-[#E0A800]/30 bg-[#E0A800]/5 px-4 py-2.5">
      <div className="mx-auto flex max-w-none items-start gap-2.5">
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#FFB020]" />
        <div className="min-w-0 flex-1 font-sans text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">
            Hybrid detection not fully connected
          </span>
          {" — "}
          running <span className="text-foreground">L1 regex rules only</span>.
          {" Not connected: "}
          <span className="text-foreground">{disconnected.join(", ")}</span>.
          {" "}
          <Link href="/system-health" className="text-primary underline-offset-2 hover:underline">
            System Health
          </Link>
        </div>
      </div>
    </div>
  )
}
