import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const DOMAIN = "vibes.base.org";

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const path = request.nextUrl.pathname;

  // OPTIONS preflight — reply immediately
  if (request.method === "OPTIONS") {
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  // Subdomain routing — only rewrite page paths, not /api/* which routes
  // correctly regardless of which subdomain the request originates from.
  if (!path.startsWith("/api")) {
    // faucet.vibes.base.org/* → /faucet/*
    if (host === `faucet.${DOMAIN}` && !path.startsWith("/faucet")) {
      const url = request.nextUrl.clone();
      url.pathname = `/faucet${path === "/" ? "" : path}`;
      return NextResponse.rewrite(url);
    }

    // explorer.vibes.base.org/* → /explorer/*
    if (host === `explorer.${DOMAIN}` && !path.startsWith("/explorer")) {
      const url = request.nextUrl.clone();
      url.pathname = `/explorer${path === "/" ? "" : path}`;
      return NextResponse.rewrite(url);
    }
  }

  const response = NextResponse.next();
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
