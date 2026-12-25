"use client";

/**
 * Desktop/tablet left overlay for Suites, Cruises, Experiences, About, Contact
 * (and their dropdown destinations). Homepage does not mount this.
 *
 * Open is CSS-driven so the cream menu cannot get stuck off-screen:
 * 0.00–0.18  dark gold sheet (#8b6914)
 * 0.16–0.36  light gold sheet (#c9a96e)
 * 0.32–0.52  cream sheet (#ece8df)
 * 0.45–0.78  cream content panel
 * 0.62–1.00  rows rise in
 */

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { ChevronDown, X } from "lucide-react";
import { HATHOR_ICON_GOLD_SRC } from "@/lib/branding";
import { BURGER_NAV_IMAGE_SLOT_NAME } from "@/lib/site-image-slots";
import type { HeaderNavItem } from "@/lib/public-nav";
import { ManagedImage } from "@/components/ui/ManagedImage";
import { useLocalizedHref, usePublicLocale } from "@/hooks/usePublicLocale";
import { CHROME_COPY } from "@/lib/i18n/chrome-copy";
import { localizedHref } from "@/lib/i18n/locale";
import "./EditorialNavOverlay.css";

const LAYER_COLORS = ["#8b6914", "#c9a96e", "#ece8df"] as const;

type EditorialNavOverlayProps = {
  open: boolean;
  onClose: () => void;
  onNavigate: (href: string) => void;
  navItems: HeaderNavItem[];
};

function padIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function EditorialNavOverlay({
  open,
  onClose,
  onNavigate,
  navItems,
}: EditorialNavOverlayProps) {
  const pathname = usePathname();
  const router = useRouter();
  const copy = CHROME_COPY[usePublicLocale()].menu;
  const localHref = useLocalizedHref();
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);

  const closeMenu = useCallback(() => {
    setOpenGroupId(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closeMenu]);

  const handleNavClick = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    event.preventDefault();
    onNavigate(href);
  };

  const handleBookNow = () => {
    closeMenu();
    const safePath =
      pathname.startsWith("/") && !pathname.startsWith("//") ? pathname : "/";
    router.push(`${safePath}?book=1`);
  };

  const toggleGroup = (id: string) => {
    setOpenGroupId((current) => (current === id ? null : id));
  };

  return (
    <div
      className={`eno${open ? " is-open" : ""}`}
      data-open={open || undefined}
      aria-hidden={!open}
    >
      <button
        type="button"
        className="eno-backdrop"
        aria-label={copy.closeMenu}
        tabIndex={open ? 0 : -1}
        onClick={closeMenu}
      />

      <div className="eno-prelayers" aria-hidden="true">
        {LAYER_COLORS.map((color, index) => (
          <div
            key={`${color}-${index}`}
            className={`eno-prelayer eno-prelayer--${index + 1}`}
            style={{ background: color }}
          />
        ))}
      </div>

      <div className="eno-photo" aria-hidden="true">
        <ManagedImage
          name={BURGER_NAV_IMAGE_SLOT_NAME}
          alt=""
          fill
          sizes="(min-width: 1025px) 56vw, (min-width: 768px) 44vw, 100vw"
          className="eno-photo__img"
          quality={90}
          previewAnchor={false}
        />
        <span className="eno-photo__veil" />
      </div>

      <aside
        className="eno-panel"
        aria-hidden={!open}
        aria-label={copy.siteMenu}
        role="dialog"
        aria-modal={open}
      >
        <div className="eno-rail" aria-hidden="true">
          <span className="eno-rail__line" />
          <Image
            src={HATHOR_ICON_GOLD_SRC}
            alt=""
            width={28}
            height={28}
            className="eno-rail__mark"
          />
          <span className="eno-rail__line" />
        </div>

        <header className="eno-top" data-eno-chrome>
          <button
            type="button"
            className="eno-close"
            onClick={closeMenu}
            aria-label={copy.closeMenu}
            tabIndex={open ? 0 : -1}
          >
            <X className="eno-close__icon" aria-hidden strokeWidth={1.5} />
          </button>
          <p className="eno-kicker">{copy.kicker}</p>
        </header>

        <nav className="eno-nav" aria-label={copy.primary}>
          {navItems.map((item, index) => {
            const num = padIndex(index);
            if (item.type === "link") {
              return (
                <div className="eno-row" key={item.href}>
                  <Link
                    prefetch={false}
                    href={item.href}
                    className="eno-link"
                    onClick={(event) => handleNavClick(event, item.href)}
                    tabIndex={open ? 0 : -1}
                  >
                    <span className="eno-num">{num}</span>
                    <span className="eno-label">{item.label}</span>
                  </Link>
                </div>
              );
            }

            const expanded = openGroupId === item.id;
            return (
              <div
                className={`eno-row eno-row--group${expanded ? " is-open" : ""}`}
                key={item.id}
              >
                <button
                  type="button"
                  className="eno-link eno-link--group"
                  aria-expanded={expanded}
                  aria-controls={`eno-group-${item.id}`}
                  onClick={() => toggleGroup(item.id)}
                  tabIndex={open ? 0 : -1}
                >
                  <span className="eno-num">{num}</span>
                  <span className="eno-label">{item.label}</span>
                  <ChevronDown className="eno-chevron" aria-hidden />
                </button>
                <div
                  id={`eno-group-${item.id}`}
                  className="eno-sub"
                  hidden={!expanded}
                >
                  {item.links.map((link) => (
                    <Link
                      prefetch={false}
                      key={`${item.id}-${link.href}-${link.label}`}
                      href={link.href}
                      className="eno-sublink"
                      onClick={(event) => handleNavClick(event, link.href)}
                      tabIndex={open && expanded ? 0 : -1}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Menu chrome, not a page footer — the site has exactly one <footer>. */}
        <div className="eno-foot" data-eno-chrome>
          <p className="eno-copy">Hathor Dahabiya © 2026</p>
          <p className="eno-legal">
            <Link prefetch={false} href={localHref(copy.privacyHref)} tabIndex={open ? 0 : -1} onClick={onClose}>
              {copy.privacy}
            </Link>
            <span aria-hidden="true">·</span>
            <Link prefetch={false} href={localHref(copy.termsHref)} tabIndex={open ? 0 : -1} onClick={onClose}>
              {copy.terms}
            </Link>
          </p>
          <button
            type="button"
            className="eno-book eno-book--footer"
            onClick={handleBookNow}
            tabIndex={open ? 0 : -1}
          >
            {copy.bookNow}
          </button>
        </div>
      </aside>
    </div>
  );
}
