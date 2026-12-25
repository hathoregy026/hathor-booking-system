import {
  getProductionOrigin,
  isStaleVercelDeploymentHost,
} from "@/lib/public-url";
import {
  isTemporaryDeploymentHost,
  TEMPORARY_DEPLOYMENT_ROBOTS_HEADER,
} from "@/lib/temporary-deployment-seo";
import { resolveDeployId } from "@/lib/deploy-id";
import { PUBLIC_LOCALE_HTML_LANG, splitLocalePath } from "@/lib/i18n/locale";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  hasSignedAdminToken,
} from "@/lib/admin-auth-edge";

/*
 * Reachable without a session. Each sign-in step checks its own short-lived
 * challenge cookie, and logout must always be able to clear cookies.
 */
const PUBLIC_ADMIN_PATHS = [
  "/admin/login",
  "/admin/accept-invite",
  "/api/admin/accept-invite",
  "/api/admin/login",
  "/api/admin/login/mfa",
  "/api/admin/login/enroll",
  "/api/admin/logout",
];

function redirectStaleDeploymentHost(request: NextRequest): NextResponse | null {
  const hostname = request.nextUrl.hostname;
  if (!isStaleVercelDeploymentHost(hostname)) {
    return null;
  }

  // Vercel Cron calls the production deployment host and stops at redirects.
  // Let the payment handler authenticate this request before reading the queue.
  if (
    process.env.VERCEL_ENV === "production" &&
    request.method === "GET" &&
    request.nextUrl.pathname === "/api/cron/paid-conversions"
  ) {
    return null;
  }

  const target = new URL(
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
    getProductionOrigin(),
  );

  return NextResponse.redirect(target, 308);
}

/**
 * Force browsers to revalidate HTML on every navigation without relying on
 * a sticky disk cache. CDN no-store is intentional for private / preview /
 * booking shells; marketing ISR pages intentionally skip this helper.
 */
function withTemporaryNoIndex(
  request: NextRequest,
  response: NextResponse,
): NextResponse {
  if (isTemporaryDeploymentHost(request.nextUrl.hostname)) {
    response.headers.set("X-Robots-Tag", TEMPORARY_DEPLOYMENT_ROBOTS_HEADER);
  }
  return response;
}

/**
 * `/it/…` pages are Italian. The shared root layout renders `<html lang="en">`
 * on the server (it must stay static), so the language is also stated here,
 * where crawlers that read raw HTML — Bing among them — pick it up.
 */
function withContentLanguage(pathname: string, response: NextResponse): NextResponse {
  const { locale } = splitLocalePath(pathname);
  if (locale !== "en") {
    response.headers.set("Content-Language", PUBLIC_LOCALE_HTML_LANG[locale]);
  }
  return response;
}

function withHtmlNoStore(response: NextResponse): NextResponse {
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, max-age=0, must-revalidate",
  );
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  response.headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  response.headers.set("Surrogate-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

/** Browser must revalidate; allow short CDN ISR (matches layout revalidate=300). */
function withHtmlMustRevalidate(response: NextResponse): NextResponse {
  response.headers.set(
    "Cache-Control",
    "public, max-age=0, s-maxage=300, must-revalidate",
  );
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  const deployId = resolveDeployId();
  if (deployId !== "dev") {
    response.headers.set("X-Hathor-Deploy", deployId);
    // Let the page compare its build to the public HTML response without a second request.
    if (/^[A-Za-z0-9_-]{1,12}$/.test(deployId)) {
      response.headers.append("Server-Timing", `hathor-deploy;desc="${deployId}"`);
    }
  }
  return response;
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Tiny no-script page that reloads `path` as a same-origin navigation. */
function sameOriginBounce(path: string): NextResponse {
  const target = escapeHtmlAttribute(path);
  return withHtmlNoStore(
    new NextResponse(
      `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=${target}"><title>Opening dashboard</title></head><body><a href="${target}">Continue to the dashboard</a></body></html>`,
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
    ),
  );
}

function withCachePurge(response: NextResponse): NextResponse {
  withHtmlNoStore(response);
  /* Forces Chromium to drop disk/memory HTTP cache + storage for this origin. */
  response.headers.set("Clear-Site-Data", '"cache", "storage", "executionContexts"');
  return response;
}

/**
 * Clear-Site-Data is destructive (wipes the visitor's cache + storage for this
 * origin), so the purge switch must not be reachable by anyone who guesses the
 * URL. Authorised when EITHER:
 *   - the request carries a valid admin session cookie, or
 *   - `?fresh=<CACHE_PURGE_TOKEN>` matches the env secret (set one to use it
 *     from a logged-out browser; unset means only admins can purge).
 * Unauthorised requests fall through to normal handling — no purge, no error.
 */
async function isPurgeAuthorised(request: NextRequest): Promise<boolean> {
  const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (await hasSignedAdminToken(session)) return true;

  const secret = process.env.CACHE_PURGE_TOKEN?.trim();
  if (!secret) return false;

  const supplied = request.nextUrl.searchParams.get("fresh")?.trim();
  if (!supplied || supplied.length !== secret.length) return false;

  let mismatch = 0;
  for (let index = 0; index < supplied.length; index += 1) {
    mismatch |= supplied.charCodeAt(index) ^ secret.charCodeAt(index);
  }

  return mismatch === 0;
}

/**
 * Routes that must never answer on a production deployment.
 *
 * These are scratch/diagnostic surfaces: they leak build internals, timing
 * data and mail plumbing, and none of them are linked from the public site.
 * Blocking them here — in one place — is safer than remembering to guard each
 * handler individually, and it also covers any dev route added later under the
 * same prefixes.
 */
const PRODUCTION_BLOCKED_PREFIXES = [
  "/api/dev",
  "/api/debug-email",
  "/api/test-email",
  "/dev",
  "/test-create",
  "/test-scroll-reveal",
  "/test-slide",
];

/**
 * Internal-but-useful surfaces. Not deleted, just put behind the admin
 * session so the CMS device preview keeps working while the public cannot
 * reach them.
 */
const ADMIN_ONLY_PREFIXES = ["/preview", "/transition", "/site-index"];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function requiresPrivateHtml(pathname: string): boolean {
  return (
    pathname === "/book" ||
    pathname.startsWith("/booking") ||
    pathname.startsWith("/it/booking") ||
    pathname.startsWith("/de/booking") ||
    pathname.startsWith("/ru/booking") ||
    pathname.startsWith("/preview") ||
    pathname.startsWith("/test-scroll-reveal") ||
    pathname.startsWith("/test-slide") ||
    pathname.startsWith("/transition")
  );
}

export async function middleware(request: NextRequest) {
  try {
    const deploymentRedirect = redirectStaleDeploymentHost(request);
    if (deploymentRedirect) {
      return withHtmlNoStore(deploymentRedirect);
    }

    const { pathname } = request.nextUrl;
    const isProduction = process.env.NODE_ENV === "production";

    /* Dev/diagnostic routes: 404 in production, untouched in local dev. */
    if (isProduction && matchesPrefix(pathname, PRODUCTION_BLOCKED_PREFIXES)) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return new NextResponse(null, { status: 404 });
    }

    /* Preview/transition surfaces: admin session required in production. */
    if (isProduction && matchesPrefix(pathname, ADMIN_ONLY_PREFIXES)) {
      const previewSession = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
      if (!(await hasSignedAdminToken(previewSession))) {
        const loginUrl = new URL("/admin/login", request.url);
        loginUrl.searchParams.set("from", pathname);
        return withHtmlNoStore(NextResponse.redirect(loginUrl));
      }
    }

    if (pathname === "/purge" || request.nextUrl.searchParams.has("fresh")) {
      if (await isPurgeAuthorised(request)) {
        return withCachePurge(NextResponse.next());
      }
      /*
       * The /purge page itself sends Clear-Site-Data and wipes the visitor's
       * storage, so an unauthorised request must not reach it — otherwise any
       * link to /purge erases a guest's in-progress booking state.
       */
      if (pathname === "/purge") {
        return withHtmlNoStore(NextResponse.redirect(new URL("/", request.url)));
      }
      /* Not authorised — ignore the purge request and serve the page normally. */
    }

    if (
      !pathname.startsWith("/admin") &&
      !pathname.startsWith("/api/admin")
    ) {
      // Let branding/font files use next.config Cache-Control (revalidate), not no-store.
      // /sw.js must keep its kill-switch headers from next.config / vercel.json.
      if (
        pathname === "/sw.js" ||
        pathname.startsWith("/branding/") ||
        pathname.startsWith("/email/") ||
        pathname.startsWith("/fonts/") ||
        pathname.startsWith("/_next/") ||
        pathname.startsWith("/media/") ||
        pathname.startsWith("/api/")
      ) {
        return NextResponse.next();
      }

      if (requiresPrivateHtml(pathname)) {
        return withContentLanguage(
          pathname,
          withTemporaryNoIndex(request, withHtmlNoStore(NextResponse.next())),
        );
      }

      /*
       * Marketing HTML: browsers must revalidate (max-age=0). Do NOT set
       * Vercel-CDN-Cache-Control: no-store here — that would kill ISR edge
       * caching. DeployFreshness + /api/deploy-id heal already-open tabs.
       * Do not Clear-Site-Data on every visit.
       */
      return withContentLanguage(
        pathname,
        withTemporaryNoIndex(request, withHtmlMustRevalidate(NextResponse.next())),
      );
    }

    /*
     * Admin API calls must come from the admin UI on this origin. SameSite=Lax on
     * the session cookie still sends it on same-SITE requests, so a sibling
     * subdomain (or an XSS on one) could otherwise submit admin changes.
     */
    if (pathname.startsWith("/api/admin")) {
      const isWrite = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
      const origin = request.headers.get("origin");
      // Compare against the Host the browser actually used: nextUrl.origin can
      // be normalised (e.g. to localhost) and would reject genuine admin saves.
      const servedHosts = [
        request.headers.get("host"),
        request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(),
      ].filter(Boolean);
      let originHost: string | null = null;
      if (origin) {
        try {
          originHost = new URL(origin).host;
        } catch {
          originHost = "invalid";
        }
      }
      // Any method: some admin GETs have side effects (e.g. sending a test email).
      if (
        fetchSite === "cross-site" ||
        fetchSite === "same-site" ||
        (isWrite && originHost !== null && !servedHosts.includes(originHost))
      ) {
        return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
      }
    }

    const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

    /*
     * A signed cookie is only a first gate. Whether the session is still live
     * (not logged out, revoked, idle or disabled) is decided against the
     * database by the panel layout and every /api/admin handler. For the same
     * reason /admin/login does not bounce signed-in visitors here: a revoked
     * cookie would loop between /admin and /admin/login. The login page does
     * that redirect itself after a real session check.
     */
    if (PUBLIC_ADMIN_PATHS.includes(pathname)) {
      return pathname.startsWith("/api/")
        ? NextResponse.next()
        : withHtmlNoStore(NextResponse.next());
    }

    if (!(await hasSignedAdminToken(session))) {
      if (pathname.startsWith("/api/admin")) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401, headers: { "Cache-Control": "no-store" } },
        );
      }

      /*
       * The session cookie is SameSite=Strict, so a link clicked in Gmail or
       * another site arrives without it. Re-request the same page once from
       * our own origin, which does carry the cookie. The second request is
       * same-origin, so this can never loop.
       */
      const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
      if (
        request.method === "GET" &&
        fetchSite === "cross-site" &&
        request.headers.get("sec-fetch-mode") === "navigate"
      ) {
        return sameOriginBounce(`${pathname}${request.nextUrl.search}`);
      }

      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return withHtmlNoStore(NextResponse.redirect(loginUrl));
    }

    return pathname.startsWith("/api/")
      ? NextResponse.next()
      : withHtmlNoStore(NextResponse.next());
  } catch (error) {
    console.error("Middleware error:", error);

    const { pathname } = request.nextUrl;

    if (pathname.startsWith("/api/admin")) {
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }

    /*
     * FAIL CLOSED on protected surfaces.
     *
     * This catch previously ended in a blanket `NextResponse.next()`, which
     * meant *any* unexpected throw above — a missing env var in
     * getProductionOrigin(), a malformed URL, a future edit to this file —
     * handed the caller the admin HTML with no session check at all. The auth
     * check is the thing most likely to be skipped by an error, so an error
     * must never be the thing that grants access.
     *
     * Protected paths therefore bounce to /admin/login on failure; everything
     * else (public marketing pages) still degrades open, which is correct —
     * a broken middleware should not take the public site down.
     */
    const isProtected =
      (pathname.startsWith("/admin") && !PUBLIC_ADMIN_PATHS.includes(pathname)) ||
      matchesPrefix(pathname, ADMIN_ONLY_PREFIXES);

    if (isProtected) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return withHtmlNoStore(NextResponse.redirect(loginUrl));
    }

    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|media/|videos/|assets/|email/).*)",
  ],
};
