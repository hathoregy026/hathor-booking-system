"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { combineDesktopAndPhoneCss } from "@/lib/admin-device-preview";
import { safeStyleText } from "@/lib/safe-style";
import { useIsPhoneViewport } from "@/hooks/useIsPhoneViewport";
import {
  DEFAULT_TYPOGRAPHY_SETTINGS,
  phoneTypographyCss,
  typographyToImportantCss,
  typographyToInlineStyle,
  type TypographyRole,
  type TypographySettings,
  type TypographyTextStyle,
} from "@/lib/typography-settings-shared";
import { shouldSoftRefreshCms } from "@/lib/cms-soft-refresh";
import { usePublicLocale } from "@/hooks/usePublicLocale";
import { localizeTypography } from "@/lib/i18n/hero-pages";

const STYLE_ID = "hathor-typography-live";

const TypographySettingsContext = createContext<TypographySettings>(
  DEFAULT_TYPOGRAPHY_SETTINGS,
);

function responsiveCss(desktop: TypographySettings, mobile: TypographySettings) {
  return combineDesktopAndPhoneCss(
    typographyToImportantCss(desktop),
    phoneTypographyCss(desktop, mobile),
  );
}

/** Server-render the style here so Flight references the provider settings
 * instead of embedding a second copy of the complete stylesheet. */
export function PublicTypographyStyle({
  desktop,
  mobile,
}: {
  desktop: TypographySettings;
  mobile: TypographySettings;
}) {
  return (
    <style
      data-hathor-typography-ssr
      dangerouslySetInnerHTML={{ __html: safeStyleText(responsiveCss(desktop, mobile)) }}
    />
  );
}

function applyLiveCss(
  desktop: TypographySettings,
  mobile: TypographySettings,
) {
  if (typeof document === "undefined") return;
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = responsiveCss(desktop, mobile);
  /* Keep last in <head> so it beats bundled page CSS. */
  document.head.appendChild(el);
  /* Amenities Sequence colours must stay after this sheet. */
  const amenities = document.getElementById("hathor-amenities-typo-live");
  if (amenities) document.head.appendChild(amenities);
}

export function TypographySettingsProvider({
  initial,
  initialMobile,
  children,
}: {
  initial?: TypographySettings;
  initialMobile?: TypographySettings;
  children: ReactNode;
}) {
  const [preview, setPreview] = useState<{
    desktop: TypographySettings;
    mobile: TypographySettings;
  } | null>(null);
  const desktop = preview?.desktop ?? initial ?? DEFAULT_TYPOGRAPHY_SETTINGS;
  const mobile = preview?.mobile ?? initialMobile ?? desktop;
  const isPhone = useIsPhoneViewport();

  /*
   * The public layout already renders these exact settings as a <style> in the
   * body, after every stylesheet in <head>, so it decides the cascade.
   * The sheet is written only when there is no server copy, or when a
   * dashboard preview has fetched newer settings. Before paint either way, so
   * the homepage never flashes ink/uppercase defaults.
   */
  useLayoutEffect(() => {
    const serverCopy =
      desktop === initial &&
      mobile === (initialMobile ?? initial) &&
      document.querySelector("style[data-hathor-typography-ssr]");
    if (serverCopy) {
      document.getElementById(STYLE_ID)?.remove();
      return;
    }
    applyLiveCss(desktop, mobile);
  }, [desktop, mobile, initial, initialMobile]);

  /* Soft refresh only for admin preview (?cmsRefresh=1 / ?logoTune=1). */
  useEffect(() => {
    if (!shouldSoftRefreshCms()) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/typography?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          settings?: unknown;
          settingsMobile?: unknown;
        };
        /* the parser (and zod) load only for this preview, never with the page */
        const { parseTypographySettings } = await import(
          "@/lib/typography-settings-schema"
        );
        if (cancelled) return;
        const next = parseTypographySettings(data.settings);
        const nextMobile = data.settingsMobile
          ? parseTypographySettings(data.settingsMobile)
          : next;
        setPreview({ desktop: next, mobile: nextMobile });
      } catch {
        /* keep SSR / defaults */
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = isPhone ? mobile : desktop;

  return (
    <TypographySettingsContext.Provider value={active}>
      {children}
    </TypographySettingsContext.Provider>
  );
}

/** The live settings, with translated hero titles on a translated page's address. */
export function useTypographySettings(): TypographySettings {
  const settings = useContext(TypographySettingsContext);
  const locale = usePublicLocale();
  return useMemo(() => localizeTypography(settings, locale), [settings, locale]);
}

export function useTypographyStyle(role: TypographyRole): TypographyTextStyle {
  return useTypographySettings()[role];
}

export function useTypographyInlineStyle(role: TypographyRole) {
  return typographyToInlineStyle(useTypographyStyle(role));
}
