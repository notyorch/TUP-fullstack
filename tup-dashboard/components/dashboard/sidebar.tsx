"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Pin, PinOff, X } from "lucide-react"
import { navSections } from "@/lib/tup-data"
import { cn } from "@/lib/utils"
import { useSettings } from "@/lib/settings-store"
import { useAuth } from "@/lib/auth-context"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"

// Stroke-only SVG icons, no fill. 14×14 render, 24×24 viewBox.
const sectionIcons: Record<string, React.ReactNode> = {
  Monitoring: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11L12 4l9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V11z" />
      <path d="M9 21V13h6v8" />
    </svg>
  ),
  "Incident Mgmt": (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3L4 7v5c0 5.25 3.5 9.75 8 11 4.5-1.25 8-5.75 8-11V7L12 3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
  "AI Assets": (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="7" width="10" height="10" rx="1" />
      <path d="M7 9H4M7 12H4M7 15H4M17 9h3M17 12h3M17 15h3M9 7V4M12 7V4M15 7V4M9 17v3M12 17v3M15 17v3" />
    </svg>
  ),
  Automation: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  ),
  Strategy: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="3" x2="12" y2="20" />
      <path d="M5 20h14" />
      <path d="M3 8h4l-2 7z" />
      <path d="M17 8h4l-2 7z" />
      <line x1="6" y1="8" x2="18" y2="8" />
    </svg>
  ),
  System: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  Platform: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3L4 7v5c0 5.25 3.5 9.75 8 11 4.5-1.25 8-5.75 8-11V7L12 3z" />
    </svg>
  ),
}

export function Sidebar({
  mode,
  onClose,
  onDock,
  onUndock,
}: {
  mode: "docked" | "floating"
  onClose?: () => void
  onDock?: () => void
  onUndock?: () => void
}) {
  const pathname = usePathname()
  const [settings, updateSettings] = useSettings()
  const { hasRole } = useAuth()

  return (
    <aside
      className="flex h-full w-[min(288px,85vw)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar"
      style={{
        animation: mode === "floating"
          ? "tup-slide-left 140ms cubic-bezier(0.16,1,0.3,1) both"
          : undefined,
        willChange: "transform",
      }}
    >
      {/* Wordmark header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <Link href="/" className="font-display text-3xl font-extrabold leading-none tracking-tight text-foreground transition-opacity hover:opacity-80">
          TUP<span className="text-primary">.</span>
        </Link>

        {mode === "floating" && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X />
          </Button>
        )}
      </div>

      {/* Nav */}
      <ScrollArea className="flex-1">
        <nav className="px-4 pb-4 pt-4" aria-label="Main navigation">
          {navSections.filter((s) => s.items.length > 0 && (!s.adminOnly || hasRole("super_admin"))).map((section) => (
            <div key={section.title} className="mt-6 first:mt-0">
              <div className="flex items-center gap-1.5 px-0.5 pb-2.5 text-muted-foreground/60">
                {sectionIcons[section.title]}
                <p className="font-display text-[10px] font-bold uppercase tracking-wider">
                  {section.title}
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const href = item.href!
                  const isPlaceholder = href === "/building"
                  const isActive = !isPlaceholder && pathname === href
                  return (
                    <Link
                      key={item.label}
                      href={href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-all duration-150",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
                          : isPlaceholder
                            ? "text-muted-foreground/30 hover:bg-secondary hover:text-muted-foreground"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.badge && (
                        <span className={cn(
                          "flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-destructive/10 text-destructive group-hover:bg-destructive group-hover:text-white"
                        )}>
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
      </ScrollArea>

      {/* Bottom controls */}
      <Separator />
      <div className="flex flex-col gap-1 px-3 py-3">
        {/* Settings toggle */}
        <button
          type="button"
          onClick={() => updateSettings({ showUnimplemented: !settings.showUnimplemented })}
          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <span>Show undeployed features</span>
          <span
            className={cn(
              "flex h-4 w-7 items-center rounded-full px-0.5 transition-colors",
              settings.showUnimplemented ? "bg-primary justify-end" : "bg-border justify-start"
            )}
          >
            <span className="size-3 rounded-full bg-white" />
          </span>
        </button>

        {/* Dock/undock */}
        {mode === "floating" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDock}
            className="w-full justify-start"
          >
            <Pin data-icon="inline-start" />
            Pin Navigation
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={onUndock}
            className="w-full justify-start"
          >
            <PinOff data-icon="inline-start" />
            Release Navigation
          </Button>
        )}
      </div>
    </aside>
  )
}
