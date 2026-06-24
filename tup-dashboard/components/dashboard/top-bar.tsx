"use client"

import Image from "next/image"
import Link from "next/link"
import logo from "@/logo.png"
import { Menu, Search, X } from "lucide-react"
import { ProfileMenu } from "./profile-menu"
import { NotificationsPanel } from "./notifications-panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { SidebarMode } from "./dashboard-shell"

export function TopBar({
  sidebarMode,
  onToggle,
  title = "Overview",
}: {
  sidebarMode: SidebarMode
  onToggle: () => void
  title?: string
}) {
  const isOpen = sidebarMode === "open"

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-4">
      {/* Left */}
      <div className="flex items-center gap-2 sm:gap-3">
        {sidebarMode !== "docked" && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            aria-label={isOpen ? "Close sidebar" : "Open sidebar"}
          >
            {isOpen ? <X /> : <Menu />}
          </Button>
        )}

        <Link href="/" aria-label="Go to Overview">
          <Image src={logo} alt="TUP" width={26} height={26} className="shrink-0 transition-opacity hover:opacity-80" />
        </Link>

        <h1 className="font-heading text-lg font-bold tracking-tight text-foreground sm:text-xl">
          {title}
        </h1>
      </div>

      {/* Right */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Search — hidden on xs */}
        <div className="relative hidden items-center sm:flex">
          <Search
            size={13}
            className="pointer-events-none absolute left-3 text-muted-foreground"
          />
          <Input
            type="text"
            placeholder="Search events, rules..."
            className="h-8 w-36 pl-8 text-[12px] transition-all focus:w-48 md:w-48 md:focus:w-60"
          />
        </div>

        <NotificationsPanel />
        <ProfileMenu />

        <Button
          variant="ghost"
          size="sm"
          className="hidden md:flex"
        >
          Help
        </Button>
      </div>
    </header>
  )
}
