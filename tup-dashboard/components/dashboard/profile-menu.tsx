"use client"

import { useEffect, useRef, useState } from "react"
import { LogOut, ShieldCheck } from "lucide-react"
import { useAuth } from "@/lib/auth-context"

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  detection_engineer: "Detection Engineer",
  soc_analyst: "SOC Analyst",
  viewer: "Viewer",
}

export function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { user, logout } = useAuth()

  const initial = user?.email?.[0]?.toUpperCase() ?? "?"
  const role = user?.role ? (ROLE_LABELS[user.role] ?? user.role) : ""

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Profile"
        className="flex size-9 items-center justify-center rounded-full bg-primary font-heading text-sm font-bold text-primary-foreground transition-opacity hover:opacity-85"
      >
        {initial}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-[#232B27] bg-[#111613] p-4"
          style={{ animation: "tup-scale-in 140ms cubic-bezier(0.16,1,0.3,1) both" }}
        >
          <div className="mb-3 border-b border-[#232B27] pb-2">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-base font-bold text-primary-foreground">
                {initial}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold uppercase tracking-wide text-foreground">
                  {role}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{user?.email ?? "—"}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12px] font-medium text-muted-foreground opacity-60">
              <ShieldCheck size={13} />
              {role || "Unknown role"}
            </div>

            <button
              type="button"
              onClick={() => { setOpen(false); logout() }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-medium text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut size={13} />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
