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

  // Subdomain routing — only rewrite page paths. Skip:
  //   - /api/*           (resolves the same on every subdomain)
  //   - anything with a file extension (favicons, static assets, robots.txt)
  //     The Next.js icon.svg file convention generates a request to
  //     /icon.svg at the root, and we don't want to rewrite that to e.g.
  //     /faucet/icon.svg (which doesn't exist).
  const isAsset = /\.[a-z0-9]+$/i.test(path);
  if (!path.startsWith("/api") && !isAsset) {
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
