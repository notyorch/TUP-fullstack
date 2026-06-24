"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

export type Settings = {
  showUnimplemented: boolean
}

const DEFAULTS: Settings = { showUnimplemented: true }

type Ctx = [Settings, (patch: Partial<Settings>) => void]

const SettingsContext = createContext<Ctx>([DEFAULTS, () => {}])

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS)

  useEffect(() => {
    try {
      const raw = localStorage.getItem("tup-settings")
      if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) })
    } catch {}
  }, [])

  const update = (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      try { localStorage.setItem("tup-settings", JSON.stringify(next)) } catch {}
      return next
    })
  }

  return <SettingsContext.Provider value={[settings, update]}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)
