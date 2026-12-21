import type { MetadataRoute } from "next";
import { SEO_SITE_ORIGIN } from "@/lib/seo/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // Search and AI search crawlers share the same public routes and
        // exclusions. A separate allow-all group would lose these exclusions.
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
          "/booking",
          "/booking/",
          "/it/booking",
          "/it/booking/",
          "/de/booking",
          "/de/booking/",
          "/ru/booking",
          "/ru/booking/",
          "/book",
          "/preview",
          "/preview/",
          "/dev",
          "/dev/",
          "/site-index",
          "/home-2",
          "/test-scroll-reveal",
          "/test-slide",
        ],
      },
    ],
    sitemap: `${SEO_SITE_ORIGIN}/sitemap.xml`,
    host: SEO_SITE_ORIGIN.replace(/^https?:\/\//, ""),
  };
}
