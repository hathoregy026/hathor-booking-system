import type { MetadataRoute } from "next";
import { getPublishedBlogPosts } from "@/lib/blog-posts";
import { SEO_SITE_ORIGIN } from "@/lib/seo/site";
import { loadPublicCmsBundle } from "@/lib/public-cms-bundle";
import { isPageLive } from "@/lib/page-visibility-shared";
import { pageLanguageVersions, PUBLIC_LOCALE_HREFLANG } from "@/lib/i18n/locale";
import { ROOM_SHOWCASES } from "@/lib/room-showcase";
import { isValidBlogSlug } from "@/lib/blog-slug";

export const revalidate = 3600;

const STATIC_PATHS = [
  "/",
  "/voyages",
  "/voyages/luxor-to-aswan",
  "/voyages/aswan-to-luxor",
  "/voyages/luxor-aswan-luxor",
  "/charter",
  "/suites",
  "/luxury-cabins-Nile-Cruise",
  "/rooms",
  "/royal-suites",
  "/cruises-list",
  "/highlights",
  "/wellness",
  "/gastronomy",
  "/about",
  "/blogs",
  "/partners",
  "/contact",
  "/terms-and-conditions",
] as const;

const absolute = (path: string) =>
  path === "/" ? `${SEO_SITE_ORIGIN}/` : `${SEO_SITE_ORIGIN}${path}`;

/**
 * One entry per language version of a page, each listing every version
 * (hreflang). Pages in English only come back exactly as before.
 */
function withLanguageVersions(
  entry: MetadataRoute.Sitemap[number],
  path: string,
): MetadataRoute.Sitemap {
  const versions = pageLanguageVersions(path);
  if (!versions.length) return [entry];
  const languages: Record<string, string> = {};
  for (const version of versions) {
    languages[PUBLIC_LOCALE_HREFLANG[version.locale]] = absolute(version.path);
  }
  languages["x-default"] = absolute(path);
  return versions.map((version) => ({
    ...entry,
    url: absolute(version.path),
    alternates: { languages },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Build time isn't a reliable modification date for editorial pages.
  const { pageVisibility } = await loadPublicCmsBundle();
  const staticPaths = STATIC_PATHS.filter((path) => isPageLive(path, pageVisibility));

  const entries: MetadataRoute.Sitemap = staticPaths.flatMap((path) => withLanguageVersions({
    url: absolute(path),
    changeFrequency: path === "/" || path === "/voyages" ? "weekly" : "monthly",
    priority:
      path === "/"
        ? 1
        : path === "/voyages" || path === "/charter" || path === "/suites"
          ? 0.9
          : path.startsWith("/voyages/") ||
              path === "/royal-suites" ||
              path === "/luxury-cabins-Nile-Cruise"
            ? 0.85
            : 0.7,
  }, path));

  // Include all indexed translations of each room.
  for (const room of ROOM_SHOWCASES) {
    const path = `/rooms/${room.slug}`;
    entries.push(...withLanguageVersions({
      url: absolute(path),
      changeFrequency: "monthly",
      priority: 0.8,
    }, path));
  }

  if (isPageLive("/blogs", pageVisibility)) {
    const posts = await getPublishedBlogPosts();
    for (const post of posts) {
      if (!isValidBlogSlug(post.slug)) continue;
      entries.push(...withLanguageVersions({
        url: `${SEO_SITE_ORIGIN}/blogs/${post.slug}`,
        lastModified: post.publishedAt,
        changeFrequency: "monthly",
        priority: 0.55,
      }, `/blogs/${post.slug}`));
    }
  }

  return entries;
}
