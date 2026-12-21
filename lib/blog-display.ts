export const BLOG_HERO_IMAGE_NAMES = [
  "highlights-hero",
  "highlights-lifestyle",
  "landmark-hatshepsut",
  "landmark-obelisk",
  "landmark-valley-kings",
  "gastronomy-hero",
] as const;

export type BlogPostSummaryClient = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
};

// Slugs are shared across translations. Arrange the published articles in
// reading order so older guides remain reachable from the newest ones.
const JOURNAL_TOPICS = [
  /choose|what-is|why-choose|different|cost|luxury-travel/,
  /clothes|pack|best-time|tips|safe|cabin/,
  /relaxing|unplugged|sleeping|slow-travel|honeymoon|time-travel/,
  /history-of-dahabiya|trade-route|spiritual/,
  /west-bank|memnon|valley-of-the-kings|hatshepsut/,
  /east-bank|luxor-temple|karnak|explore-luxor/,
  /esna|edfu|kom-ombo/,
  /philae|aswan-high-dam|nubian|gems-of-aswan/,
  /islands|hidden-gems|untouched|secret-spots/,
];

export function relatedBlogPosts<T extends { slug: string }>(posts: readonly T[], slug: string): T[] {
  const ordered = posts.map((post) => ({
    post, topic: JOURNAL_TOPICS.findIndex((topic) => topic.test(post.slug)),
  })).sort((a, b) => a.topic - b.topic || a.post.slug.localeCompare(b.post.slug, "en"));
  const index = ordered.findIndex(({ post }) => post.slug === slug);
  if (index < 0) return posts.slice(0, 3);
  // Neighbours in both directions keep the reading list connected. Wrap at
  // the ends, including when some translations have not yet been published.
  const result = new Map<string, T>();
  for (const offset of [1, -1, 2]) {
    const { post } = ordered[(index + offset + ordered.length) % ordered.length];
    if (post.slug !== slug) result.set(post.slug, post);
  }
  return [...result.values()];
}

export function serializeBlogPostSummaries(
  posts: Array<{
    slug: string;
    title: string;
    excerpt: string;
    publishedAt: Date;
  }>,
): BlogPostSummaryClient[] {
  return posts.map(serializeBlogPostDetail);
}

/** The article body is already rendered in server blocks. Send only its header to the client. */
export function serializeBlogPostDetail(post: {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: Date;
}): BlogPostSummaryClient {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    publishedAt: post.publishedAt.toISOString(),
  };
}

/** `dateLocale` is an Intl locale ("en-US", the default, or "it-IT"). */
export function formatBlogPublishedDate(value: string | Date, dateLocale = "en-US"): string {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(dateLocale, {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function getBlogHeroImageName(slug: string): (typeof BLOG_HERO_IMAGE_NAMES)[number] {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash + slug.charCodeAt(i)) % BLOG_HERO_IMAGE_NAMES.length;
  }
  return BLOG_HERO_IMAGE_NAMES[hash]!;
}

/** Supporting crop for article layouts — offset from the hero slot. */
export function getBlogSupportImageName(
  slug: string,
): (typeof BLOG_HERO_IMAGE_NAMES)[number] {
  const hero = getBlogHeroImageName(slug);
  const index = BLOG_HERO_IMAGE_NAMES.indexOf(hero);
  const next = (index + 2) % BLOG_HERO_IMAGE_NAMES.length;
  return BLOG_HERO_IMAGE_NAMES[next]!;
}

export function getBlogArticleParagraphs(
  content: string,
  excerpt: string,
): string[] {
  const trimmed = content.trim();
  if (trimmed) {
    return trimmed
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
  }
  return [excerpt];
}

/**
 * A deterministic run of image slots for one article, offset by the slug so
 * two articles rarely open with the same picture, and with no slot repeating
 * back-to-back inside a single piece.
 */
export function getBlogArticleImageNames(
  slug: string,
  count: number,
): Array<(typeof BLOG_HERO_IMAGE_NAMES)[number]> {
  const pool = BLOG_HERO_IMAGE_NAMES;
  const start = pool.indexOf(getBlogHeroImageName(slug));
  return Array.from(
    { length: Math.max(0, count) },
    /* One step at a time: no interlude repeats the one before it. */
    (_, index) => pool[(start + 1 + index) % pool.length]!,
  );
}

/**
 * One hero photo per post for a list page, nudged along the pool whenever it
 * would repeat the card before it — so no two cards in a row carry the same
 * picture. Pass the slugs in the order the page renders them.
 */
export function assignBlogImageNames(
  slugs: readonly string[],
): Record<string, (typeof BLOG_HERO_IMAGE_NAMES)[number]> {
  const pool = BLOG_HERO_IMAGE_NAMES;
  const assigned: Record<string, (typeof BLOG_HERO_IMAGE_NAMES)[number]> = {};
  let previous: string | null = null;

  for (const slug of slugs) {
    if (assigned[slug]) {
      previous = assigned[slug];
      continue;
    }
    const start = pool.indexOf(getBlogHeroImageName(slug));
    let pick = pool[start]!;
    for (let step = 1; pick === previous && step < pool.length; step += 1) {
      pick = pool[(start + step) % pool.length]!;
    }
    assigned[slug] = pick;
    previous = pick;
  }

  return assigned;
}
