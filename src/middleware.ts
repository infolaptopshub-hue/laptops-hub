import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { prelaunchDecision } from "@/lib/prelaunch";
import { siteMode } from "@/lib/site-url";
import { isCrossSiteAdminWrite } from "@/lib/security/admin-origin";
import { apexRedirectTarget, nonCanonicalProductionHost } from "@/lib/security/canonical-host";

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Self-hosted production: apex → www (Vercel does this at its edge). See canonical-host.ts.
  const canonical = apexRedirectTarget({
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    pathname,
    search: request.nextUrl.search,
  });
  if (canonical) return NextResponse.redirect(canonical, 308);

  if (siteMode() === "restricted") {
    const decision = prelaunchDecision(pathname, searchParams);
    if (decision === "blockApi") {
      return NextResponse.json(
        { error: "prelaunch", message: "Laptops HUB is preparing to launch. Online ordering is not available yet." },
        { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
      );
    }
    if (decision === "blockImage") {
      return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (decision === "comingSoon") {
      const url = request.nextUrl.clone();
      url.pathname = "/coming-soon";
      url.search = "";
      return NextResponse.rewrite(url, { headers: { "Cache-Control": "no-store" } });
    }
  }

  if (
    isCrossSiteAdminWrite({
      method: request.method,
      pathname,
      origin: request.headers.get("origin"),
      url: request.url,
      host: request.headers.get("x-forwarded-host") || request.headers.get("host"),
    })
  ) {
    return NextResponse.json(
      { error: "forbidden_origin", message: "This change must be made from the Laptops HUB admin itself." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  // The image optimiser only needs the gate above; skip the session refresh for it.
  const response = pathname === "/_next/image" ? NextResponse.next() : await updateSession(request);
  // Self-hosted production reached on a non-canonical host (Hostinger's temporary name): never indexable.
  if (nonCanonicalProductionHost({ host: request.headers.get("host"), forwardedHost: request.headers.get("x-forwarded-host") })) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    // _next/image is matched so restricted mode can refuse remote catalog photos.
    "/((?!_next/static|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
