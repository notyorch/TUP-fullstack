import { API_BASE as BASE, authFetch } from "@/lib/api-client"

export const STALE_THRESHOLD_MS = 10 * 60 * 1000

export type LiveDataStatus = {
  managerReachable: boolean
  hasLiveData: boolean
  isStale: boolean
  lastEventAt: string | null
  eventCount: number
  alertCount: number
  modelCount: number
}

const DEAD: LiveDataStatus = {
  managerReachable: false,
  hasLiveData: false,
  isStale: false,
  lastEventAt: null,
  eventCount: 0,
  alertCount: 0,
  modelCount: 0,
}

export async function fetchLiveStatus(timeoutMs = 3000): Promise<LiveDataStatus> {
  try {
    const ctrl = new AbortController()
    const tid = setTimeout(() => ctrl.abort(), timeoutMs)

    const [evR, stR] = await Promise.allSettled([
      authFetch(`${BASE}/api/v1/events?limit=5`, { signal: ctrl.signal }),
      authFetch(`${BASE}/api/v1/stats`, { signal: ctrl.signal }),
    ])
    clearTimeout(tid)

    if (evR.status === "rejected" && stR.status === "rejected") return DEAD

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let events: any[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let stats: any = null

    if (evR.status === "fulfilled" && evR.value.ok) events = await evR.value.json()
    if (stR.status === "fulfilled" && stR.value.ok) stats = await stR.value.json()

    const lastEventAt: string | null = events[0]?.timestamp ?? null
    const isStale = lastEventAt
      ? Date.now() - new Date(lastEventAt).getTime() > STALE_THRESHOLD_MS
      : true

    return {
      managerReachable: true,
      hasLiveData: events.length > 0,
      isStale,
      lastEventAt,
      eventCount: events.length,
      alertCount: stats?.open_alerts ?? 0,
      modelCount: stats?.active_models ?? 0,
    }
  } catch {
    return DEAD
  }
}

export function formatRelative(ts: string | null): string {
  if (!ts) return "never"
  const diff = Date.now() - new Date(ts).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
