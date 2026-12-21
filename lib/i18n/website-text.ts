import type { PublicLocale } from "@/lib/i18n/locale";
import { PAGES_DE } from "@/lib/i18n/website-text-de";
import { PAGES_RU } from "@/lib/i18n/website-text-ru";
import { PAGES_IT } from "@/lib/i18n/website-text-it";
import type { WebsiteText } from "@/lib/website-text-shared";

const PAGES_BY_LOCALE: Record<PublicLocale, Partial<WebsiteText["pages"]>> = {
  en: {},
  it: PAGES_IT,
  de: PAGES_DE,
  ru: PAGES_RU,
};

/** The dashboard text for a language: its translated sections over the live English. */
export function localizeWebsiteText(
  text: WebsiteText,
  locale: PublicLocale,
  section?: keyof WebsiteText["pages"],
): WebsiteText {
  const pages = PAGES_BY_LOCALE[locale];
  // Standalone routes only need their own translation in the HTML payload.
  if (section) {
    const translated = pages[section];
    return translated ? { ...text, pages: { ...text.pages, [section]: translated } } : text;
  }
  if (!Object.keys(pages).length) return text;
  return { ...text, pages: { ...text.pages, ...pages } };
}
