import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteAnalytics } from "@/components/public/SiteAnalytics";
import { isCustomDomainLive } from "@/lib/public-url";
import {
  HATHOR_APPLE_TOUCH_ICON_SRC,
  HATHOR_FAVICON_ICO_SRC,
  HATHOR_FAVICON_SRC,
} from "@/lib/branding";
import { SiteStructuredData } from "@/components/seo/SiteStructuredData";
import { LeadTracking } from "@/components/analytics/LeadTracking";
import { getMetaPixelBootScript } from "@/lib/meta-pixel";
import { getOpenAiPixelBootScript } from "@/lib/openai-pixel";
import { TEMPORARY_DEPLOYMENT_ROBOTS } from "@/lib/temporary-deployment-seo";
import { SEO_SITE_ORIGIN } from "@/lib/seo/site";
import {
  PUBLIC_THEME_DEFAULT,
  getPublicThemeBlockingScript,
  getHomeBootCriticalStyle,
  getHomeScrollPendingBlockingScript,
  getPublicHeroBootCriticalStyle,
  getWelcomeSplashBlockingScript,
  getWelcomeSplashCriticalStyle,
  getHeroTypeReadyBlockingScript,
  getBithoTitleReadyBlockingScript,
  getBithoTitleReadyCriticalStyle,
} from "@/lib/public-theme";
import { getTouchDeviceBlockingScript } from "@/lib/touch-device";
import { LocalizedHtml } from "@/components/public/HtmlLangSync";
import { TouchDeviceBootstrap } from "@/components/public/TouchDeviceBootstrap";
import { DeployBoot } from "@/components/public/DeployBoot";
import { SiteBookingChrome } from "@/components/public/SiteBookingChrome";
import { SiteImagePreviewScroll } from "@/components/public/SiteImagePreviewScroll";
import { SelectionProvider } from "@/components/selection/SelectionProvider";
import "./hathor-fonts.css";
import "./hathor-fonts-cyrillic.css";
import "./globals.css";
import "./mobile-touch.css";
import "./floating-actions.css";
import "./booking-modal.css";
import "./nav-controls.css";

/*
 * hathorcruise.com keeps its existing Google Analytics property (and history);
 * until the domain moves, the rebuild reports to its own test property.
 */
const GA_MEASUREMENT_ID = isCustomDomainLive() ? "G-XH35BQ76FN" : "G-3QKFST6VXE";

/* Test deployments never report to the live ad account's pixel. */
const META_PIXEL_ENABLED = isCustomDomainLive();

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

/* No public page sets text in the mono face; it loads only where used. */
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

/*
 * Static metadata — never call headers()/cookies() here or the whole tree
 * becomes dynamic and CDN ISR dies. Host-specific noindex stays in middleware.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SEO_SITE_ORIGIN),
  title: {
    default: "Luxury Dahabiya Nile Cruise | Hathor Dahabiya",
    template: "%s | Hathor Dahabiya",
  },
  description:
    "Sail a private luxury Dahabiya on the Nile between Luxor and Aswan. 32 guests, Nile-view suites and unhurried temple days aboard Hathor.",
  icons: {
    /* ICO first as the fallback; browsers that read SVG icons prefer the adaptive one. */
    icon: [
      { url: HATHOR_FAVICON_ICO_SRC, sizes: "48x48" },
      { url: HATHOR_FAVICON_SRC, type: "image/svg+xml" },
    ],
    apple: [{ url: HATHOR_APPLE_TOUCH_ICON_SRC, sizes: "180x180" }],
  },
  robots: TEMPORARY_DEPLOYMENT_ROBOTS,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <LocalizedHtml
      data-public-theme={PUBLIC_THEME_DEFAULT}
      style={{ ["--font-playfair" as string]: '"Gamgote", Georgia, serif' }}
      /* Blocking scripts set data-public-theme + touch/home classes on <html> before hydrate. */
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: getPublicThemeBlockingScript() }}
        />
        {/* Kill gold welcome splash before paint — including stale cached shells. */}
        <style
          dangerouslySetInnerHTML={{
            __html: getWelcomeSplashCriticalStyle(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: getWelcomeSplashBlockingScript(false),
          }}
        />
        <link
          rel="preload"
          href="/fonts/bitho-luxury-italic-1784552304-0/BithoLuxury-Italic-Exfont89bb.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/more-fonts/carista-calligraphy.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Gabigaile is already preloaded by next/font in the public layout — do not duplicate. */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              getHomeBootCriticalStyle() +
              getPublicHeroBootCriticalStyle() +
              getBithoTitleReadyCriticalStyle(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: getHomeScrollPendingBlockingScript(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: getHeroTypeReadyBlockingScript(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: getBithoTitleReadyBlockingScript(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: getTouchDeviceBlockingScript(),
          }}
        />
        {/* Disable GA on /admin before gtag loads — staff traffic must not inflate reports. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(location.pathname.indexOf("/admin")===0){window["ga-disable-${GA_MEASUREMENT_ID}"]=true;}}catch(e){}})();`,
          }}
        />
        {/* Google tag (gtag.js) — site-wide, after first-paint boot scripts. */}
        <script
          async
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
(function(){
  /* Do not forward reservation tokens, booking references or arbitrary query strings. */
  function clean(href){try{
    var u=new URL(href),q=new URLSearchParams();
    ['gclid','gbraid','wbraid','gad_campaignid','gad_source','utm_id','utm_source','utm_medium','utm_campaign','utm_term','utm_content'].forEach(function(k){
      var v=u.searchParams.get(k); if(v&&/^[a-zA-Z0-9_.~ +|()-]{1,200}$/.test(v))q.set(k,v);
    });
    u.search=q.toString();u.hash='';return u.toString();
  }catch(e){return '';}}
  var cfg={page_location:clean(location.href)};
  if(document.referrer){try{cfg.page_referrer=new URL(document.referrer).origin;}catch(e){cfg.page_referrer='';}}
  gtag('config', '${GA_MEASUREMENT_ID}', cfg);
})();`,
          }}
        />
        {/*
          Meta pixel ("Hathor Cruise website") — hathorcruise.com only, never on
          staff pages or booking links that carry an access token. Page views
          are sent by LeadTracking on each route.
        */}
        {META_PIXEL_ENABLED ? (
          <script
            dangerouslySetInnerHTML={{
              __html: getMetaPixelBootScript(),
            }}
          />
        ) : null}
        {/*
          ChatGPT ads Measurement Pixel ("Hathor website") — same rules as the
          Meta pixel: hathorcruise.com only, never on staff pages or token links.
        */}
        {META_PIXEL_ENABLED ? (
          <script
            dangerouslySetInnerHTML={{
              __html: getOpenAiPixelBootScript(),
            }}
          />
        ) : null}
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        /* Page boot scripts (e.g. the cruises list) set the body colour as they load. */
        suppressHydrationWarning
      >
        <TouchDeviceBootstrap />
        {/* Dashboard “View on site” links (?viewImage=slot) work on every page. */}
        <SiteImagePreviewScroll />
        <DeployBoot />
        {/*
          Favorites + My Voyage state. Renders no markup of its own — it hydrates
          the selection store after mount and keeps tabs in sync. Sits above
          SiteBookingChrome so booking chrome can read selections later.
        */}
        <SelectionProvider>
          <SiteBookingChrome>
            <SiteStructuredData />
            <Suspense fallback={null}><LeadTracking /></Suspense>
            {children}
          </SiteBookingChrome>
        </SelectionProvider>
        <SiteAnalytics />
      </body>
    </LocalizedHtml>
  );
}
