import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

export const maxDuration = 120

async function proxySandbox(request: NextRequest, method: string, path: string[]) {
  const accessToken = request.cookies.get("tup_access")?.value
  if (!accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  const subPath = path.join("/")
  const url = new URL(request.url)
  const managerUrl = `${MANAGER}/api/v1/sandbox/${subPath}${url.search}`

  const headers: HeadersInit = {
    Authorization: `Bearer ${accessToken}`,
  }

  let body: string | undefined
  if (method !== "GET" && method !== "DELETE") {
    headers["Content-Type"] = "application/json"
    try {
      body = JSON.stringify(await request.json())
    } catch {
      body = undefined
    }
  }

  try {
    const res = await fetch(managerUrl, { method, headers, body })
    if (res.status === 204) return new NextResponse(null, { status: 204 })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ detail: "Manager unreachable" }, { status: 503 })
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxySandbox(request, "GET", path)
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxySandbox(request, "POST", path)
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxySandbox(request, "DELETE", path)
}
