"use client"

import { useEffect, useState } from "react"
import { Sidebar } from "./sidebar"
import { TopBar } from "./top-bar"
import { DetectionStackBanner } from "./detection-stack-banner"

export type SidebarMode = "docked" | "open" | "closed"

const DOCK_BREAKPOINT = 1024

export function DashboardShell({ children, title = "Overview" }: { children: React.ReactNode; title?: string }) {
  const [mode, setMode] = useState<SidebarMode>("docked")

  // Sync sidebar mode with viewport width
  useEffect(() => {
    const sync = () => {
      if (window.innerWidth < DOCK_BREAKPOINT) {
        setMode((m) => (m === "docked" ? "closed" : m))
      } else {
        setMode((m) => (m === "closed" ? "docked" : m))
      }
    }
    sync()
    window.addEventListener("resize", sync)
    return () => window.removeEventListener("resize", sync)
  }, [])

  const toggle = () => setMode((m) => (m === "closed" ? "open" : "closed"))

  return (
    <div className="relative flex h-screen overflow-hidden bg-background text-foreground">
      {/* Docked sidebar — occupies flex space */}
      {mode === "docked" && (
        <Sidebar mode="docked" onUndock={() => setMode("closed")} />
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar sidebarMode={mode} onToggle={toggle} title={title} />
        <DetectionStackBanner />
        <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6">{children}</main>
      </div>

      {/* Floating overlay */}
      {mode === "open" && (
        <>
          <div
            className="absolute inset-0 z-20 bg-black/60 backdrop-blur-[2px]"
            style={{ animation: "tup-fade-in 140ms ease both" }}
            onClick={() => setMode("closed")}
          />
          <div className="absolute inset-y-0 left-0 z-30">
            <Sidebar
              mode="floating"
              onClose={() => setMode("closed")}
              onDock={() => setMode("docked")}
            />
          </div>
        </>
      )}
    </div>
  )
}
