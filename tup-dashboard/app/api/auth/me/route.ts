import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

export async function GET(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_TUP_AUTH_DISABLED === "true") {
    return NextResponse.json({
      id: 0,
      email: "dev@local",
      role: "super_admin",
      mfa_reconfigure_required: false,
    })
  }

  const accessToken = request.cookies.get("tup_access")?.value
  if (!accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  try {
    const res = await fetch(`${MANAGER}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: "Manager unreachable" }, { status: 503 })
  }
}
