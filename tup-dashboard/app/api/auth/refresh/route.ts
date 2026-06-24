import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

const ACCESS_MAX_AGE = 15 * 60

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get("tup_refresh")?.value
  if (!refreshToken) {
    return NextResponse.json({ error: "No refresh token" }, { status: 401 })
  }

  try {
    const res = await fetch(`${MANAGER}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { Cookie: `tup_refresh=${refreshToken}` },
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

    return response
  } catch {
    return NextResponse.json({ error: "Manager unreachable" }, { status: 503 })
  }
}
