import type { ReactNode } from "react";
import { PublicWebsiteText } from "@/components/public/PublicCmsTextRuntime";
import { localizeWebsiteText } from "@/lib/i18n/website-text";
import type { PublicLocale } from "@/lib/i18n/locale";
import { loadPublicCmsBundle } from "@/lib/public-cms-bundle";
import type { WebsiteText } from "@/lib/website-text-shared";

/**
 * Gives a translated page its own dashboard text: the live English with the
 * language's translated sections laid over it. Nested inside the public
 * layout's provider, so only this page's content reads it — English pages,
 * the header and the footer are untouched.
 */
export async function LocaleWebsiteText({
  locale,
  section,
  children,
}: {
  locale: PublicLocale;
  section?: keyof WebsiteText["pages"];
  children: ReactNode;
}) {
  if (locale === "en") return <>{children}</>;
  const cms = await loadPublicCmsBundle();
  return (
    <PublicWebsiteText
      initial={localizeWebsiteText(cms.websiteText, locale, section)}
      initialMobile={localizeWebsiteText(cms.websiteTextMobile, locale, section)}
    >
      {children}
    </PublicWebsiteText>
  );
}
