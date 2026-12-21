"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useIsPhoneViewport } from "@/hooks/useIsPhoneViewport";
import {
  DEFAULT_WEBSITE_TEXT,
  parseWebsiteText,
  type WebsiteText,
} from "@/lib/website-text-shared";
import { shouldSoftRefreshCms } from "@/lib/cms-soft-refresh";

const WebsiteTextContext = createContext<WebsiteText>(DEFAULT_WEBSITE_TEXT);

type TextSections = { [K in keyof WebsiteText]: Partial<WebsiteText[K]> };

function withSections(base: WebsiteText, sections: TextSections): WebsiteText {
  return {
    home: { ...base.home, ...sections.home },
    pages: { ...base.pages, ...sections.pages },
  };
}

export function WebsiteTextProvider({
  desktopChanges,
  mobileChanges,
  children,
}: {
  desktopChanges: TextSections;
  mobileChanges: TextSections;
  children: ReactNode;
}) {
  const initial = useMemo(() => withSections(DEFAULT_WEBSITE_TEXT, desktopChanges), [desktopChanges]);
  const initialMobile = useMemo(() => withSections(initial, mobileChanges), [initial, mobileChanges]);
  const [preview, setPreview] = useState<{ desktop: WebsiteText; mobile: WebsiteText } | null>(null);
  const isPhone = useIsPhoneViewport();

  /* Soft refresh only for admin preview (?cmsRefresh=1 / ?logoTune=1). */
  useEffect(() => {
    if (!shouldSoftRefreshCms()) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/website-text?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          settings?: unknown;
          settingsMobile?: unknown;
        };
        if (cancelled) return;
        const next = parseWebsiteText(data.settings);
        setPreview({
          desktop: next,
          mobile: data.settingsMobile ? parseWebsiteText(data.settingsMobile) : next,
        });
      } catch {
        /* keep SSR / defaults */
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const desktop = preview?.desktop ?? initial;
  const mobile = preview?.mobile ?? initialMobile;
  return (
    <WebsiteTextContext.Provider value={isPhone ? mobile : desktop}>
      {children}
    </WebsiteTextContext.Provider>
  );
}

export function useWebsiteText(): WebsiteText {
  return useContext(WebsiteTextContext);
}
