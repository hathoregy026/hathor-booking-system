import type { NextConfig } from "next";
import { LEGACY_HATHORCRUISE_REDIRECTS } from "./lib/seo/legacy-redirects";

/*
 * Content Security Policy — enforced to block unapproved scripts, frames,
 * forms, plug-ins and network destinations.
 *
 * 'unsafe-inline' / 'unsafe-eval' on script-src are required by Next's inline
 * bootstrap and by GSAP/Lenis-style runtime code. Tightening those needs a
 * nonce pass — a separate job, after launch.
 */
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://www.googletagmanager.com https://challenges.cloudflare.com https://connect.facebook.net https://bzrcdn.openai.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://jgkmiettciwacrpcubil.supabase.co https://images.unsplash.com https://hathor-booking-system.vercel.app https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://lh3.googleusercontent.com https://*.tripadvisor.com https://*.tacdn.com https://www.facebook.com https://bzr.openai.com",
  "media-src 'self' blob: https://jgkmiettciwacrpcubil.supabase.co",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://jgkmiettciwacrpcubil.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net https://bzr.openai.com https://bzrcdn.openai.com",
  "worker-src 'self' blob:",
  "frame-src 'self' https://challenges.cloudflare.com",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

/* Applied to every route. None of these change rendering. */
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: CSP_DIRECTIVES,
  },
  {
    // Browsers must use HTTPS for this origin. No `preload` yet — that is a
    // one-way door (removal from the preload list takes months).
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    // Blocks clickjacking of the admin panel. CSP frame-ancestors above is the
    // modern equivalent; this covers older browsers.
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    // Stop the browser guessing content types (MIME-confusion attacks).
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    // Send the full URL to ourselves, only the origin to third parties.
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Deny hardware APIs the site never uses.
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
];

const nextConfig: NextConfig = {
  // Keep metadata in <head> even for readers that never execute page scripts.
  htmlLimitedBots: /.*/,
  // Development uses Turbopack. The production webpack build also compacts
  // the static styles injected into the Suites iframe, which JS minifiers skip.
  turbopack: {},
  webpack(config, { dev, isServer }) {
    if (!dev && !isServer) {
      config.module.rules.push({
        enforce: "pre",
        test: /[\\/](?:lib[\\/](?:suites-(?:clone-layout-fix|mobile-design|reference-hero|typography-shared)|embedded-public-theme)\.ts|components[\\/]pages[\\/]SuitesNormalHomepagePage\.tsx)$/,
        loader: require.resolve("./scripts/minify-suites-css.mjs"),
      });
    }
    return config;
  },
  // Unsubscribe URLs carry opaque opt-out capabilities; never print them in dev logs.
  logging: { incomingRequests: { ignore: [/^\/bulk-email\/unsubscribe(?:\?|$)/] } },
  outputFileTracingIncludes: {
    "/api/admin/bulk-emails/import": ["./scripts/bulk-email-import-worker.mjs", ...["read-excel-file", "pdfjs-dist", "yauzl", "fflate", "saxen", "unzipper-esm", "worker-f", "graceful-fs", "node-int64", "pend"].map(name => `./node_modules/${name}/**/*`), "./node_modules/@napi-rs/canvas*/**/*"],
  },
  images: {
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    // Next 16 defaults qualities to [75] only — anything else snaps to 75.
    // 90 keeps photo detail; 75 stays allowed for any legacy callers.
    qualities: [75, 90],
    // Keep in sync with SITE_IMAGE_OPTIMIZER_WIDTH in lib/local-optimized-site-images.ts
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // Prefer WebP over AVIF: re-encoding already-compressed photo WebPs as
    // AVIF at the old q75 default looked blocky / “pixelated” site-wide.
    formats: ["image/webp"],
    // Keep optimized derivatives on the Vercel image cache so repeat views
    // do not re-fetch origin files from Supabase Storage.
    minimumCacheTTL: 60 * 60 * 24 * 31,
    remotePatterns: [
      {
        protocol: "https",
        // Pinned to this project: a wildcard lets anyone run images from their own
        // Supabase project through this site's paid image optimizer.
        hostname: "jgkmiettciwacrpcubil.supabase.co",
      },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
    // Prefer fresh Flight/RSC payloads on soft nav (min static staleTimes is 30s in Next 16).
    staleTimes: {
      dynamic: 0,
      static: 30,
    },
  },
  async headers() {
    /*
     * Cache strategy (safe for deploys + performance):
     * - Hashed Next chunks (`/_next/static/*`): immutable forever (filename changes per build).
     * - HTML / documents: browsers must revalidate; Vercel still ISR-invalidates on deploy.
     * - Unhashed public JS/CSS (Springs iframes): short revalidate so in-place edits land.
     * - Versioned media/video under content-addressed paths: long immutable.
     */
    return [
      {
        // Security headers on every route. Listed first; later entries in this
        // array only add Cache-Control, so nothing here is overwritten.
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      {
        /*
         * Production only. In dev this header makes the browser hold on to
         * chunks that Turbopack has already rebuilt, so CSS and JS edits stop
         * reaching the page — Next warns about exactly this at startup.
         */
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value:
              process.env.NODE_ENV === "production"
                ? "public, max-age=31536000, immutable"
                : "no-store, must-revalidate",
          },
        ],
      },
      {
        // Kill-switch SW must never be sticky — clients need the latest unregister logic.
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        // Videos: revalidate so in-place swaps recover; prefer versioned filenames.
        source: "/media/hathor/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, must-revalidate",
          },
          {
            key: "Accept-Ranges",
            value: "bytes",
          },
        ],
      },
      {
        source: "/media/hathor/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/email/hathor-email-icon.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/email/hathor-email-logo.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/email/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Reuse public fonts across pages without pinning unversioned files indefinitely.
        source: "/fonts/:path*.woff2",
        headers: [
          {
            key: "Cache-Control",
            value: process.env.NODE_ENV === "production"
              ? "public, max-age=86400, must-revalidate"
              : "no-store",
          },
        ],
      },
      {
        // Branding can change in place — never pin forever or browsers keep old glyphs forever.
        source: "/branding/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Springs clone assets use stable filenames (shared.js, design.js) — revalidate.
        source: "/suites-springs/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/accommodation-springs/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/gastronomy-springs/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/springs-layout/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/suites-normal/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/home-amenities-springs/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/js/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/cruises",
        destination: "/cruises-list",
        permanent: true,
      },
      {
        source: "/mask-reveal",
        destination: "/cruises-list",
        permanent: true,
      },
      {
        source: "/Luxury-Royal-Suites-Nile-Dahabiya-Cruise",
        destination: "/royal-suites",
        permanent: true,
      },
      {
        source: "/luxury-suites",
        destination: "/rooms",
        permanent: true,
      },
      {
        source: "/rooms/dahabiya-nile-cruise-aswan-to-luxor",
        destination: "/voyages/aswan-to-luxor",
        permanent: true,
      },
      {
        source: "/rooms/dahabiya-nile-cruise-luxor-to-aswan",
        destination: "/voyages/luxor-to-aswan",
        permanent: true,
      },
      {
        source: "/blog",
        destination: "/blogs",
        permanent: true,
      },
      {
        source: "/journal",
        destination: "/blogs",
        permanent: true,
      },
      {
        source: "/contact-us",
        destination: "/contact",
        permanent: true,
      },
      {
        source: "/accommodation",
        destination: "/luxury-cabins-Nile-Cruise",
        permanent: true,
      },
      {
        source: "/accommodations",
        destination: "/luxury-cabins-Nile-Cruise",
        permanent: true,
      },
      {
        source: "/dining",
        destination: "/gastronomy",
        permanent: true,
      },
      {
        source: "/Nile-Cruise-Luxury-Suites",
        destination: "/rooms",
        permanent: true,
      },
      {
        source: "/homepage-2",
        destination: "/",
        permanent: true,
      },
      {
        source: "/homepage-3",
        destination: "/",
        permanent: true,
      },
      {
        source: "/home-3",
        destination: "/",
        permanent: true,
      },
      /* Old www.hathorcruise.com URLs, so their rankings follow the domain here. */
      ...LEGACY_HATHORCRUISE_REDIRECTS.map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
    ];
  },
};

export default nextConfig;
