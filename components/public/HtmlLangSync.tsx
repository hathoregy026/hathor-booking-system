"use client";

import type { ComponentPropsWithoutRef } from "react";
import { usePublicLocale } from "@/hooks/usePublicLocale";
import { PUBLIC_LOCALE_HTML_LANG } from "@/lib/i18n/locale";

/** usePathname is available during prerender and on subsequent navigations.
 * The outer document stays static without using request headers or cookies. */
export function LocalizedHtml(props: Omit<ComponentPropsWithoutRef<"html">, "lang">) {
  const locale = usePublicLocale();
  return <html {...props} lang={PUBLIC_LOCALE_HTML_LANG[locale]} />;
}
