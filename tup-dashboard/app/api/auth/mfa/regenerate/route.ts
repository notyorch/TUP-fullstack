import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

export async function POST(_request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("tup_access")?.value
    const res = await fetch(`${MANAGER}/api/v1/auth/mfa/regenerate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: "Manager unreachable" }, { status: 503 })
  }
}
