import { cache } from "react";
import { isValidBlogSlug } from "@/lib/blog-slug";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase-server";

export type BlogPostSummary = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: Date;
};

export type BlogPostDetail = BlogPostSummary & {
  content: string;
};

type BlogPostRow = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
};

export { isValidBlogSlug } from "@/lib/blog-slug";

const BLOG_POST_LIST_SELECT = {
  slug: true,
  title: true,
  excerpt: true,
  publishedAt: true,
} as const;

const BLOG_POST_DETAIL_SELECT = {
  ...BLOG_POST_LIST_SELECT,
  content: true,
} as const;

/** Supabase PostgreSQL paths can stall on larger results; use the existing
 * HTTPS read path for both direct and pooled Supabase connections. */
function prefersSupabaseBlogData(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  return /db\.[a-z0-9-]+\.supabase\.co(?::5432)?|[a-z\d.-]+\.pooler\.supabase\.com/i.test(url) && !!process.env.SUPABASE_URL;
}

function mapBlogPostSummary(row: BlogPostRow): BlogPostSummary {
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    publishedAt: new Date(row.publishedAt),
  };
}

function mapBlogPostDetail(
  row: BlogPostRow & { content: string },
): BlogPostDetail {
  return {
    ...mapBlogPostSummary(row),
    content: row.content,
  };
}

async function getPublishedBlogPostsViaPrisma(): Promise<BlogPostSummary[]> {
  return prisma.blogPost.findMany({
    orderBy: { publishedAt: "desc" },
    select: BLOG_POST_LIST_SELECT,
  });
}

async function getPublishedBlogPostBySlugViaPrisma(
  slug: string,
): Promise<BlogPostDetail | null> {
  return prisma.blogPost.findUnique({
    where: { slug },
    select: BLOG_POST_DETAIL_SELECT,
  });
}

async function getPublishedBlogPostsViaSupabase(): Promise<BlogPostSummary[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("BlogPost")
    .select("slug, title, excerpt, publishedAt")
    .order("publishedAt", { ascending: false })
    .abortSignal(AbortSignal.timeout(8000));

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => mapBlogPostSummary(row as BlogPostRow));
}

async function getPublishedBlogPostBySlugViaSupabase(
  slug: string,
): Promise<BlogPostDetail | null> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("BlogPost")
    .select("slug, title, excerpt, content, publishedAt")
    .eq("slug", slug)
    .abortSignal(AbortSignal.timeout(8000))
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return mapBlogPostDetail(data as BlogPostRow & { content: string });
}

export async function getPublishedBlogPosts(): Promise<BlogPostSummary[]> {
  if (prefersSupabaseBlogData()) {
    try {
      return await getPublishedBlogPostsViaSupabase();
    } catch (fallbackError) {
      console.error("[blog-posts] supabase-first load failed:", fallbackError);
    }
  }

  try {
    return await getPublishedBlogPostsViaPrisma();
  } catch (prismaError) {
    console.error(
      "[blog-posts] prisma failed, trying supabase fallback:",
      prismaError,
    );
  }

  try {
    return await getPublishedBlogPostsViaSupabase();
  } catch (fallbackError) {
    console.error("[blog-posts] failed to load posts:", fallbackError);
    return [];
  }
}

/** Share one read between metadata and article rendering within a request. */
export const getPublishedBlogPostBySlug = cache(async function getPublishedBlogPostBySlug(
  slug: string,
): Promise<BlogPostDetail | null> {
  if (!isValidBlogSlug(slug)) {
    return null;
  }

  if (prefersSupabaseBlogData()) {
    try {
      return await getPublishedBlogPostBySlugViaSupabase(slug);
    } catch (fallbackError) {
      console.error("[blog-posts] supabase-first slug load failed:", fallbackError);
    }
  }

  try {
    return await getPublishedBlogPostBySlugViaPrisma(slug);
  } catch (prismaError) {
    console.error(
      "[blog-posts] prisma failed, trying supabase fallback:",
      prismaError,
    );
  }

  try {
    return await getPublishedBlogPostBySlugViaSupabase(slug);
  } catch (fallbackError) {
    console.error("[blog-posts] failed to load post:", fallbackError);
    return null;
  }
});
