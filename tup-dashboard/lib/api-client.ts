export const API_BASE =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_TUP_API ?? "http://localhost:55000")
    : (process.env.TUP_API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_TUP_API ?? "http://localhost:55000")

export function getClientToken(): string | undefined {
  if (typeof document === "undefined") return undefined
  const m = document.cookie.match(/(?:^|;\s*)tup_access=([^;]+)/)
  return m?.[1]
}

export function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = getClientToken()
  return fetch(url, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> | undefined),
    },
  })
}
