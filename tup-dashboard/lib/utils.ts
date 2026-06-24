import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format any ISO 8601 / RFC 3339 string as "YYYY-MM-DD HH:MM:SS UTC".
// All timestamps in TUP are stored in UTC — this makes that explicit in the UI.
export function fmtTs(ts: string | null | undefined): string {
  if (!ts) return "—"
  try {
    const d = new Date(ts)
    if (isNaN(d.getTime())) return ts
    const p = (n: number) => String(n).padStart(2, "0")
    return (
      `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
      `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`
    )
  } catch {
    return ts
  }
}
