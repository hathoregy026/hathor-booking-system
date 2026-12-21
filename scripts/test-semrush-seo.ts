/** Run with tsx --test scripts/test-semrush-seo.ts. No network or database required. */
import assert from "node:assert/strict";
import test from "node:test";
import { BLOG_POSTS_DE } from "@/lib/i18n/blog-posts-de";
import { BLOG_POSTS_IT } from "@/lib/i18n/blog-posts-it";
import { BLOG_POSTS_RU } from "@/lib/i18n/blog-posts-ru";
import { blogSearchTitle } from "@/lib/i18n/blog-search-titles";
import { localizeWebsiteText } from "@/lib/i18n/website-text";
import { DEFAULT_WEBSITE_TEXT } from "@/lib/website-text-shared";
import { serializeBlogPostDetail } from "@/lib/blog-display";
import {
  DEFAULT_TYPOGRAPHY_SETTINGS,
  phoneTypographyCss,
  typographyToImportantCss,
} from "@/lib/typography-settings-shared";
import { PUBLIC_CONTACT } from "@/lib/public-contact";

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
