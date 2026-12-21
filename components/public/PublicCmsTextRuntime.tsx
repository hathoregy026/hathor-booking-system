import type { ReactNode } from "react";
import { TypographySettingsProvider } from "@/components/public/TypographySettingsProvider";
import { WebsiteTextPageScope } from "@/components/public/WebsiteTextPageScope";
import { WebsiteTextProvider } from "@/components/public/WebsiteTextProvider";
import type { TypographySettings } from "@/lib/typography-settings-shared";
import { DEFAULT_WEBSITE_TEXT, type WebsiteText } from "@/lib/website-text-shared";

/** The client already has the defaults. Send complete changed sections only,
 * keeping mobile-only edits (including edits back to the default) intact. */
function changedSections<T extends object>(text: T, base: T): Partial<T> {
  const changes: Partial<T> = {};
  for (const key of Object.keys(text) as (keyof T)[]) {
    if (text[key] !== base[key] && JSON.stringify(text[key]) !== JSON.stringify(base[key])) {
      changes[key] = text[key];
    }
  }
  return changes;
}

function overrides(text: WebsiteText, base: WebsiteText) {
  return {
    home: changedSections(text.home, base.home),
    pages: changedSections(text.pages, base.pages),
  };
}

export function PublicWebsiteText({
  initial = DEFAULT_WEBSITE_TEXT,
  initialMobile = initial,
  children,
}: {
  initial?: WebsiteText;
  initialMobile?: WebsiteText;
  children: ReactNode;
}) {
  return (
    <WebsiteTextProvider
      desktopChanges={overrides(initial, DEFAULT_WEBSITE_TEXT)}
      mobileChanges={overrides(initialMobile, initial)}
    >
      {children}
    </WebsiteTextProvider>
  );
}

/** CMS copy + typography for routes outside the public layout group. */
export function PublicCmsTextRuntime({
  websiteText,
  websiteTextMobile,
  typography,
  typographyMobile,
  children,
}: {
  websiteText?: WebsiteText;
  websiteTextMobile?: WebsiteText;
  typography?: TypographySettings;
  typographyMobile?: TypographySettings;
  children: ReactNode;
}) {
  return (
    <TypographySettingsProvider
      initial={typography}
      initialMobile={typographyMobile}
    >
      <PublicWebsiteText
        initial={websiteText}
        initialMobile={websiteTextMobile}
      >
        <WebsiteTextPageScope />
        {children}
      </PublicWebsiteText>
    </TypographySettingsProvider>
  );
}
