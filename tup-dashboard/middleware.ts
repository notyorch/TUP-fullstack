import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_TUP_AUTH_DISABLED === "true") {
    return NextResponse.next()
  }

  const { pathname } = request.nextUrl
  const accessToken = request.cookies.get("tup_access")?.value

  if (pathname.startsWith("/api/")) return NextResponse.next()
  if (pathname.startsWith("/invite/")) return NextResponse.next()
  if (pathname.startsWith("/_next/")) return NextResponse.next()

  if (pathname === "/setup" || pathname === "/login" || pathname === "/mfa-reconfigure") {
    if (accessToken && pathname !== "/mfa-reconfigure") return NextResponse.redirect(new URL("/", request.url))
    return NextResponse.next()
  }

  if (!accessToken) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  if (pathname.startsWith("/admin")) {
    try {
      const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64").toString())
      if (payload.role !== "super_admin") {
        return NextResponse.redirect(new URL("/", request.url))
      }
    } catch {
      return NextResponse.redirect(new URL("/login", request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
