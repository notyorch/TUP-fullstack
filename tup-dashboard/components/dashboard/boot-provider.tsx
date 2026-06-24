"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"

type BootStatus = "checking" | "ready" | "timeout"

const HEALTH_URL = "/api/health"
const RETRY_INTERVAL_MS = 2500
const TIMEOUT_AFTER_ATTEMPTS = 12

const AUTH_PATHS = ["/login", "/setup", "/invite", "/mfa-reconfigure"]

export function BootProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [status, setStatus] = useState<BootStatus>("checking")
  const [attempt, setAttempt] = useState(0)
  const [showSkip, setShowSkip] = useState(false)
  const cancelRef = useRef(false)

  const isAuthPage = AUTH_PATHS.some((p) => pathname.startsWith(p))

  useEffect(() => {
    if (isAuthPage) return
    cancelRef.current = false

    async function check() {
      try {
        const r = await fetch(HEALTH_URL, {
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        })
        if (!cancelRef.current && r.ok) {
          setStatus("ready")
        } else if (!cancelRef.current) {
          scheduleRetry()
        }
      } catch {
        if (!cancelRef.current) scheduleRetry()
      }
    }

    function scheduleRetry() {
      setTimeout(() => {
        if (!cancelRef.current) setAttempt(a => a + 1)
      }, RETRY_INTERVAL_MS)
    }

    check()
    return () => { cancelRef.current = true }
  }, [attempt, isAuthPage])

  useEffect(() => {
    if (attempt >= TIMEOUT_AFTER_ATTEMPTS) setShowSkip(true)
  }, [attempt])

  if (isAuthPage || status === "ready") return <>{children}</>

  return (
    <LoadingScreen
      attempt={attempt}
      showSkip={showSkip}
      onSkip={() => setStatus("ready")}
    />
  )
}

function LoadingScreen({
  attempt,
  showSkip,
  onSkip,
}: {
  attempt: number
  showSkip: boolean
  onSkip: () => void
}) {
  const dots = ".".repeat((attempt % 3) + 1).padEnd(3, " ")

  const services = [
    { label: "TUP Manager", ready: false },
    { label: "Rules Engine", ready: false },
    { label: "Playbook Engine", ready: false },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-10"
      style={{ backgroundColor: "#0A0F0D" }}
    >
      {/* Wordmark */}
      <div className="flex flex-col items-center gap-1">
        <span
          className="font-display text-[2.5rem] font-bold tracking-tight text-white"
          style={{ fontFamily: "var(--font-syne, sans-serif)" }}
        >
          TUP
        </span>
        <span
          className="font-mono text-[11px] uppercase tracking-[0.2em]"
          style={{ color: "#6B7570" }}
        >
          AI Governance Platform
        </span>
      </div>

      {/* Pulse indicator */}
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-12 w-12 items-center justify-center">
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-30"
            style={{ backgroundColor: "#00F5A0" }}
          />
          <span
            className="relative inline-flex h-5 w-5 rounded-full"
            style={{ backgroundColor: "#00F5A0" }}
          />
        </div>
        <p
          className="font-mono text-[12px]"
          style={{ color: "#9AA39D", minWidth: "18ch", textAlign: "center" }}
        >
          Connecting to manager{dots}
        </p>
      </div>

      {/* Service checklist */}
      <div
        className="flex flex-col gap-2 rounded border px-6 py-4"
        style={{ borderColor: "#232B27", backgroundColor: "#111613", minWidth: "220px" }}
      >
        {services.map(({ label, ready }) => (
          <div key={label} className="flex items-center gap-3">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: ready ? "#00F5A0" : "#232B27" }}
            />
            <span
              className="font-mono text-[11px]"
              style={{ color: ready ? "#9AA39D" : "#6B7570" }}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      {/* Skip option — appears after ~30 s */}
      <div style={{ minHeight: "24px" }}>
        {showSkip && (
          <button
            onClick={onSkip}
            className="font-mono text-[11px] underline underline-offset-2 transition-opacity hover:opacity-80"
            style={{ color: "#6B7570" }}
          >
            Enter in offline mode
          </button>
        )}
      </div>
    </div>
  )
}
