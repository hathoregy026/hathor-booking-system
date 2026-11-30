"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { InquiryForm } from "@/components/pages/InquiryForm";
import { useSelectionPanelOpen } from "@/components/selection/SelectionProvider";
import { readAttribution } from "@/lib/ad-attribution";
import { trackGaEvent } from "@/lib/ga-browser";
import { PUBLIC_CONTACT } from "@/lib/public-contact";
import "./MetaVisitorFirstStep.css";

/*
 * A small first step for visitors who arrive from a Facebook or Instagram ad.
 * Most of them see the sailings and prices and leave, so this offers two
 * lighter ways in: a WhatsApp message that is already written, or a short
 * "send me dates and prices" form that goes to the reservations inbox like
 * any contact form (same checks, same Lead event, same "Came from" line).
 *
 * Shown only on the English home page and cruises list, only to Meta
 * visitors, a few seconds after the page opens, and never again in the same
 * visit once closed. Nothing is stored about the visitor.
 */

const SHOW_ON = new Set(["/", "/cruises-list"]);
const SHOW_AFTER_MS = 4000;
const DISMISS_KEY = "hathor_first_step_closed_v1";
const META_SOURCES = new Set(["facebook", "fb", "instagram", "ig", "meta"]);

const WHATSAPP_TEXT = "Hello, I saw Hathor on Facebook. Which sailing dates are available?";
const FORM_MESSAGE = "Hello, please send me the available sailing dates and prices.\nTravel month: \nNumber of guests: ";

function isMetaVisitor(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    const source = params.get("utm_source")?.toLowerCase();
    if (params.has("fbclid") || (source && META_SOURCES.has(source))) return true;
    const last = readAttribution()?.last;
    if (!last) return false;
    if (last.fbclid) return true;
    const stored = last.utm_source?.toLowerCase();
    return Boolean(stored && META_SOURCES.has(stored));
  } catch {
    return false;
  }
}

function wasClosed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberClosed(): void {
  try {
    window.sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* storage blocked: the bar simply returns on the next page */
  }
}

export function MetaVisitorFirstStep() {
  const pathname = usePathname();
  const selectionOpen = useSelectionPanelOpen();
  /* The page the bar was cleared for; a new page waits its own few seconds. */
  const [eligiblePath, setEligiblePath] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const titleId = useId();
  const onPage = SHOW_ON.has(pathname ?? "");

  useEffect(() => {
    if (!onPage) return;
    const timer = window.setTimeout(() => {
      if (wasClosed() || !isMetaVisitor()) return;
      setEligiblePath(pathname);
      trackGaEvent("first_step_shown", { link_location: window.location.pathname.slice(0, 100) });
    }, SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [onPage, pathname]);

  useEffect(() => {
    if (!sheetOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  if (!onPage || eligiblePath !== pathname || closed) return null;

  const close = () => {
    rememberClosed();
    setClosed(true);
  };

  const openSheet = () => {
    setSent(false);
    setSheetOpen(true);
    trackGaEvent("dates_form_open", { link_location: window.location.pathname.slice(0, 100) });
  };

  const whatsappHref = `${PUBLIC_CONTACT.whatsappUrl}?text=${encodeURIComponent(WHATSAPP_TEXT)}`;

  const bar = (
    <aside
      className={`hfs-bar${selectionOpen || sheetOpen ? " hfs-bar--parked" : ""}`}
      aria-label="Ask about sailing dates"
      inert={selectionOpen || sheetOpen || undefined}
    >
      <p className="hfs-bar__text">Questions about dates or cabins?</p>
      <div className="hfs-bar__actions">
        <a
          className="hfs-btn hfs-btn--solid"
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp us
        </a>
        <button type="button" className="hfs-btn" onClick={openSheet}>
          Email me dates
        </button>
      </div>
      <button type="button" className="hfs-bar__close" aria-label="Close" onClick={close}>
        <span aria-hidden="true">×</span>
      </button>
    </aside>
  );

  const sheet = sheetOpen ? (
    <div
      className="hfs-sheet"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) setSheetOpen(false);
      }}
    >
      <div className="hfs-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button
          type="button"
          className="hfs-sheet__close"
          aria-label="Close"
          onClick={() => setSheetOpen(false)}
        >
          <span aria-hidden="true">×</span>
        </button>
        <span id={titleId} className="hfs-sheet__eyebrow">Sailing dates &amp; prices</span>
        {sent ? (
          <div className="hfs-sheet__thanks">
            <p className="hfs-sheet__thanks-title">Thank you — your request is with us.</p>
            <p className="hfs-sheet__thanks-body">
              Our reservations team will reply by email with the sailings that suit you.
            </p>
            <button type="button" className="hfs-btn hfs-btn--solid" onClick={close}>
              Done
            </button>
          </div>
        ) : (
          <InquiryForm
            type="contact"
            title="Which sailing suits you?"
            intro="Tell us when you would like to travel and how many guests. We will send the available dates and prices."
            submitLabel="Send me dates"
            defaultMessage={FORM_MESSAGE}
            className="hfs-sheet__form"
            onSent={() => setSent(true)}
          />
        )}
      </div>
    </div>
  ) : null;

  return createPortal(
    <>
      {bar}
      {sheet}
    </>,
    document.body,
  );
}
