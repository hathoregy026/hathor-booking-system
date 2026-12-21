/** Run with tsx --test scripts/test-semrush-seo.ts. No network or database required. */
import assert from "node:assert/strict";
import test from "node:test";
import { BLOG_POSTS_DE } from "@/lib/i18n/blog-posts-de";
import { BLOG_POSTS_IT } from "@/lib/i18n/blog-posts-it";
import { BLOG_POSTS_RU } from "@/lib/i18n/blog-posts-ru";
import { blogSearchTitle } from "@/lib/i18n/blog-search-titles";
import { localizeWebsiteText } from "@/lib/i18n/website-text";
import { DEFAULT_WEBSITE_TEXT } from "@/lib/website-text-shared";
import { relatedBlogPosts, serializeBlogPostDetail } from "@/lib/blog-display";
import { blogPostsListedIn } from "@/lib/i18n/blog-posts";
import {
  DEFAULT_TYPOGRAPHY_SETTINGS,
  phoneTypographyCss,
  typographyToImportantCss,
} from "@/lib/typography-settings-shared";
import { PUBLIC_CONTACT } from "@/lib/public-contact";
import {
  PUBLIC_LOCALES, TRANSLATED_PATHS, hreflangAlternates, indexedSiteLanguages,
  localizedHref, splitLocalePath,
} from "@/lib/i18n/locale";
import { discoveryGuide } from "@/lib/seo/discovery-guide";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { localizedGuide } from "@/lib/i18n/route-copy";
import { SEO_SITE_ORIGIN } from "@/lib/seo/site";
import { BLOG_POSTS } from "@/scripts/data/blog-posts";
import { HATHOR_CRUISES } from "@/lib/hathor-catalog";
import { cabinDetailHref } from "@/lib/selection-catalog";

test("each sailing card links to the cabin's translated room page", () => {
  const expected = new Map([
    ["Luxury King Bed", "/rooms/luxury-king-room"],
    ["Luxury Twin Bed", "/rooms/luxury-twin-room"],
    ["Luxury Suite", "/rooms/luxury-suite"],
    ["Luxury Royal Suite", "/rooms/royal-suite"],
  ]);
  for (const { rooms } of HATHOR_CRUISES) {
    for (const { name } of rooms) {
      const path = cabinDetailHref(name);
      assert.equal(path, expected.get(name));
      for (const locale of PUBLIC_LOCALES) {
        assert.equal(localizedHref(path, locale), hreflangAlternates(path)?.[locale]);
      }
    }
  }
  assert.equal(cabinDetailHref("Unknown"), "/rooms");
});

test("public URLs are self-canonical with reciprocal language links and an English default", () => {
  assert.deepEqual(indexedSiteLanguages(), ["en", "it", "de", "ru"]);
  const paths = TRANSLATED_PATHS.ru.filter((path) => !path.startsWith("/booking"));
  for (const path of paths) {
    const group = hreflangAlternates(path);
    assert.ok(group);
    assert.equal(group["x-default"], path);
    for (const locale of PUBLIC_LOCALES) {
      const url = localizedHref(path, locale);
      assert.equal(group[locale], url);
      assert.equal(splitLocalePath(url).locale, locale);
      const metadata = buildPageMetadata({ path: url, title: "Hathor", description: "Hathor" });
      assert.deepEqual(metadata.alternates, { canonical: url, languages: group });
      assert.ok(typeof metadata.robots === "object" && metadata.robots?.index);
    }
  }
  assert.equal(hreflangAlternates("/blogs/english-only-post"), undefined);
  const hidden = buildPageMetadata({ title: "Hathor", description: "", path: "/ru/booking", index: false });
  assert.ok(typeof hidden.robots === "object" && hidden.robots?.index === false);
});

test("AI discovery guides use the visible FAQ and keep links in the reader’s language", async () => {
  for (const locale of PUBLIC_LOCALES) {
    const guide = localizedGuide(locale);
    const response = discoveryGuide(locale);
    const text = await response.text();
    assert.equal(response.headers.get("content-language"), locale);
    assert.ok(text.includes(guide.intro));
    for (const item of guide.faq) assert.ok(text.includes(item.answer));
    for (const item of guide.voyages) assert.ok(text.includes(localizedHref(item.href, locale)));
    const guides = new Set<string>();
    for (const [, href] of text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)) {
      const url = new URL(href);
      assert.equal(url.origin, SEO_SITE_ORIGIN);
      const target = splitLocalePath(url.pathname);
      if (target.path === "/llms.txt") guides.add(target.locale);
      else assert.equal(target.locale, locale, href);
      assert.doesNotMatch(target.path, /^\/(booking|admin|api)\b/);
    }
    assert.deepEqual(guides, new Set(PUBLIC_LOCALES));
  }
});

test("English journal titles fit the same search budget as translations", () => {
  const titles = BLOG_POSTS.map(({ slug, title }) => blogSearchTitle("en", slug, title));
  for (const title of titles) assert.ok(title.length <= 60, title);
  assert.equal(new Set(titles).size, titles.length);
});

test("translated journal titles are unique, fit the title budget and differ from the H1", () => {
  const posts = { de: BLOG_POSTS_DE, it: BLOG_POSTS_IT, ru: BLOG_POSTS_RU };
  const titles = new Set<string>();
  for (const locale of ["de", "it", "ru"] as const) {
    for (const [slug, { title }] of Object.entries(posts[locale])) {
      const search = blogSearchTitle(locale, slug, title);
      assert.notEqual(search, title);
      assert.ok(search.length <= 60, search);
      assert.ok(!titles.has(search), search);
      titles.add(search);
    }
  }
});

test("the article client receives no duplicate body", () => {
  const post = { slug: "esna", title: "Esna", excerpt: "The temple", publishedAt: new Date(0), content: "<p>Body</p>" };
  assert.deepEqual(serializeBlogPostDetail(post), {
    slug: post.slug, title: post.title, excerpt: post.excerpt, publishedAt: post.publishedAt.toISOString(),
  });
});

test("the published journal has three relevant incoming recommendations per article and language", () => {
  for (const locale of PUBLIC_LOCALES) {
    const posts = blogPostsListedIn(BLOG_POSTS, locale);
    const incoming = new Map(posts.map(({ slug }) => [slug, 0]));
    for (const { slug } of posts) {
      const links = relatedBlogPosts(posts, slug).map((post) => post.slug);
      assert.equal(new Set(links).size, 3);
      assert.ok(!links.includes(slug));
      for (const link of links) incoming.set(link, (incoming.get(link) ?? 0) + 1);
    }
    for (const count of incoming.values()) assert.equal(count, 3);
  }
  const small = [{ slug: "first" }, { slug: "second" }];
  assert.deepEqual(relatedBlogPosts(small, "first"), [small[1]]);
  assert.deepEqual(relatedBlogPosts(small.slice(0, 1), "first"), []);
});

test("a scoped translation matches the full translation and keeps unrelated CMS edits", () => {
  const text = structuredClone(DEFAULT_WEBSITE_TEXT);
  text.pages.contact.formTitle = "Live form title";
  for (const locale of ["de", "it", "ru"] as const) {
    const scoped = localizeWebsiteText(text, locale, "suites");
    assert.deepEqual(scoped.pages.suites, localizeWebsiteText(text, locale).pages.suites);
    assert.equal(scoped.pages.contact.formTitle, "Live form title");
  }
});

test("mobile typography emits changed variables and preserves mode-specific rules", () => {
  const desktop = DEFAULT_TYPOGRAPHY_SETTINGS;
  const mobile = structuredClone(desktop);
  assert.equal(phoneTypographyCss(desktop, mobile), "");
  mobile.body_text.fontSize = desktop.body_text.fontSize + 1;
  const css = phoneTypographyCss(desktop, mobile);
  assert.ok(css.includes(`--typo-body-text-size: ${mobile.body_text.fontSize}px`));
  assert.doesNotMatch(css, /--typo-hero-title-size/);
  mobile.page_styles.contact.body_text = mobile.body_text;
  assert.match(phoneTypographyCss(desktop, mobile), /data-wt-page="contact"/);
  mobile.hero_second_shimmer.enabled = !desktop.hero_second_shimmer.enabled;
  assert.equal(phoneTypographyCss(desktop, mobile), typographyToImportantCss(mobile));
});

test("WhatsApp points directly to the reservations number", () => {
  const url = new URL(PUBLIC_CONTACT.whatsappUrl);
  assert.equal(url.origin, "https://api.whatsapp.com");
  assert.equal(url.pathname, "/send");
  assert.equal(url.searchParams.get("phone"), PUBLIC_CONTACT.phone.slice(1));
});
