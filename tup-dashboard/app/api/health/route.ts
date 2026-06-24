import { NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

export async function GET() {
  try {
    const res = await fetch(`${MANAGER}/api/v1/health`, {
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ status: "unreachable" }, { status: 503 })
  }
}
