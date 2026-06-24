import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get("tup_refresh")?.value

  try {
    await fetch(`${MANAGER}/api/v1/auth/logout`, {
      method: "POST",
      headers: refreshToken ? { Cookie: `tup_refresh=${refreshToken}` } : {},
    })
  } catch {
    // best-effort
  }

  const response = NextResponse.json({ ok: true })
  response.cookies.delete("tup_access")
  response.cookies.delete("tup_refresh")
  return response
}
