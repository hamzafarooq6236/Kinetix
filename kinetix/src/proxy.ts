import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Next.js 16 proxy (Node runtime) performing an optimistic session-cookie redirect
 * for protected workspace routes. Every page, server action, and API route still
 * enforces live database session validation via `getCurrentSession()` / `requireSession()`.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const signInUrl = new URL("/signin", request.url);
    const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    if (nextPath.startsWith("/") && !nextPath.startsWith("//")) {
      signInUrl.searchParams.set("next", nextPath);
    }
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/profile/:path*",
    "/verification/:path*",
    "/passport",
    "/admin/:path*",
    "/projects/:path*",
  ],
};
