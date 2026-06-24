import { NextRequest, NextResponse } from "next/server"

const MANAGER =
  process.env.TUP_API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_TUP_API ??
  "http://localhost:55000"

async function proxyAdmin(request: NextRequest, method: string, path: string[]) {
  const accessToken = request.cookies.get("tup_access")?.value
  if (!accessToken) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  const subPath = path.join("/")
  const url = new URL(request.url)
  const managerUrl = `${MANAGER}/api/v1/admin/${subPath}${url.search}`

  const headers: HeadersInit = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  }

  let body: string | undefined
  if (method !== "GET" && method !== "DELETE") {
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
    return NextResponse.json({ error: "Manager unreachable" }, { status: 503 })
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxyAdmin(request, "GET", path)
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxyAdmin(request, "POST", path)
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxyAdmin(request, "PATCH", path)
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return proxyAdmin(request, "DELETE", path)
}
