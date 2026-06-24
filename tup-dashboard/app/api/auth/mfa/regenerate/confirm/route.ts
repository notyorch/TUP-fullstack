import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

const ACCESS_MAX_AGE = 15 * 60
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const res = await fetch(`${MANAGER}/api/v1/auth/mfa/regenerate/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) return NextResponse.json(data, { status: res.status })

    const response = NextResponse.json(data, { status: res.status })

    if (data.access_token) {
      response.cookies.set("tup_access", data.access_token, {
        httpOnly: false,
        sameSite: "strict",
        maxAge: ACCESS_MAX_AGE,
        path: "/",
      })
    }

    const setCookie = res.headers.get("set-cookie")
    if (setCookie) {
      const refreshMatch = setCookie.match(/tup_refresh=([^;]+)/)
      if (refreshMatch) {
        response.cookies.set("tup_refresh", refreshMatch[1], {
          httpOnly: true,
          sameSite: "strict",
          maxAge: REFRESH_MAX_AGE,
          path: "/",
        })
      }
    }

    return response
  } catch {
    return NextResponse.json({ error: "Manager unreachable" }, { status: 503 })
  }
}
