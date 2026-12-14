import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, authorizedSession } from "@/lib/auth";

import { canAccessWorkspace } from "@/lib/permissions";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (["/login", "/api/auth/login", "/api/auth/logout"].includes(path) ||
      path.startsWith("/brand/")) return NextResponse.next();

  const headers = { "Cache-Control": "private, no-store" };
  try {
    const session = await authorizedSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (session) {
      if (path === "/api/auth/profile" && request.method === "GET") {
        return NextResponse.json({email: session.email, role: session.role}, {headers});
      }
      if (!canAccessWorkspace(session.role, request.method, request.nextUrl)) {
        if (path.startsWith("/api/") || !["GET", "HEAD"].includes(request.method)) {
          return NextResponse.json({error:"Admin access required."},{status:403,headers});
        }
        return NextResponse.redirect(new URL("/monitoring", request.url), {headers});
      }
      const response = NextResponse.next();
      response.headers.set("Cache-Control", headers["Cache-Control"]);
      return response;
    }
  } catch {
    return new NextResponse("Workspace access could not be verified. Please retry.", {status:503,headers});
  }
  if (path.startsWith("/api/")) return NextResponse.json({error:"Please sign in to continue."},{status:401,headers});
  const login = new URL("/login", request.url);
  return NextResponse.redirect(login,{headers});
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};
