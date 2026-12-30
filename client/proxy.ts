import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// UX guard only: checks that the session cookie exists and sends signed-out
// visitors to /login. Real authorization always happens in FastAPI.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || "ergon_session";

const PUBLIC_PATHS = ["/login"];
const SKIP_PREFIXES = ["/api/", "/_next/", "/icons/"];
const SKIP_FILES = ["/sw.js", "/manifest.webmanifest", "/favicon.ico", "/robots.txt"];

function isStaticAsset(pathname: string): boolean {
  return /\.[a-zA-Z0-9]+$/.test(pathname);
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
    SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    SKIP_FILES.includes(pathname) ||
    isStaticAsset(pathname)
  ) {
    return NextResponse.next();
  }

  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") {
      url.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|icons|sw\\.js|manifest\\.webmanifest|favicon\\.ico).*)"],
};
