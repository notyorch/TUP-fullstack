"use client"

import Cookies from "js-cookie"

const COOKIE_ACCESS = "tup_access"
const COOKIE_OPTS = { sameSite: "strict" as const, path: "/" }

export function getAccessToken(): string | null {
  return Cookies.get(COOKIE_ACCESS) ?? null
}

export function setAccessToken(token: string): void {
  Cookies.set(COOKIE_ACCESS, token, {
    ...COOKIE_OPTS,
    expires: new Date(Date.now() + 15 * 60 * 1000),
  })
}

export function clearAccessToken(): void {
  Cookies.remove(COOKIE_ACCESS, { path: "/" })
}

export function decodeToken(token: string): { sub: string; role: string; exp: number } | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]))
    return payload as { sub: string; role: string; exp: number }
  } catch {
    return null
  }
}

export function isTokenExpired(token: string): boolean {
  const payload = decodeToken(token)
  if (!payload) return true
  return payload.exp * 1000 < Date.now()
}

export async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
    if (!res.ok) return null
    const data = await res.json()
    if (data.access_token) {
      setAccessToken(data.access_token)
      return data.access_token
    }
    return null
  } catch {
    return null
  }
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  let token = getAccessToken()

  if (token && isTokenExpired(token)) {
    token = await refreshAccessToken()
  }

  const headers = new Headers(options.headers)
  if (token) headers.set("Authorization", `Bearer ${token}`)

  const res = await fetch(url, { ...options, headers, credentials: "include" })

  if (res.status === 401) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      headers.set("Authorization", `Bearer ${refreshed}`)
      return fetch(url, { ...options, headers, credentials: "include" })
    }
    if (typeof window !== "undefined") {
      window.location.href = "/login"
    }
  }

  return res
}
