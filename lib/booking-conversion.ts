import { trackGaEvent } from "@/lib/ga-browser";
import { trackMetaEvent } from "@/lib/meta-pixel";
import { trackOpenAiLead } from "@/lib/openai-pixel";

/*
 * The journey emits only after a validated request. The success page is a
 * fallback if the Google tag was unavailable before navigation. Never turn
 * an email revisit, lookup, pending hold or reload into a new request.
 */

const PENDING_KEY = "hathor_pending_booking_conversion";
const SENT_KEY = "hathor_sent_booking_conversions";
const PENDING_MAX_AGE_MS = 6 * 60 * 60 * 1000;

type Pending = { bookingId: string; valueCents: number | null; currency: string; ts: number };
let inMemory: Pending | undefined;
const queued = new Set<string>();

/** Called by the journey right before it opens the success page for a new request. */
export function rememberBookingConversion(bookingId: string, valueCents: number | null, currency = "USD"): void {
  if (!bookingId || queued.has(bookingId) || alreadySent(bookingId)) return;
  inMemory = { bookingId, valueCents, currency, ts: Date.now() };
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(inMemory));
  } catch {
    /* storage blocked: the request still goes through */
  }
  /*
   * Meta hears about the request here, on the journey page, because the
   * success page address carries the guest's access token. The booking id is
   * the event id the server copy also uses, so Meta counts it once.
   */
  const params: Record<string, string | number> = { currency: currency || "USD", content_name: "booking_request" };
  if (typeof valueCents === "number" && valueCents > 0) params.value = Math.round(valueCents) / 100;
  trackMetaEvent("Purchase", params, bookingId);
  /* ChatGPT ads count the request as a reservation enquiry, once per booking id. */
  trackOpenAiLead(bookingId, valueCents, currency || "USD");
  reportBookingConversion(bookingId);
}

function alreadySent(bookingId: string): boolean {
  try {
    const list = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]") as string[];
    return Array.isArray(list) && list.includes(bookingId);
  } catch {
    return false;
  }
}

function markSent(bookingId: string): void {
  try {
    const list = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "[]") as string[];
    const next = [...(Array.isArray(list) ? list : []), bookingId].slice(-20);
    window.localStorage.setItem(SENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

/** Only consume the marker once the Google tag accepted the request. */
export function reportBookingConversion(bookingId: string): void {
  try {
    if (queued.has(bookingId) || alreadySent(bookingId)) return;
    const pending = inMemory ?? JSON.parse(window.sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
    if (!pending || pending.bookingId !== bookingId) return;
    if (!Number.isFinite(pending.ts) || pending.ts > Date.now() || Date.now() - pending.ts > PENDING_MAX_AGE_MS) return;
    if (!trackGaEvent("booking_request", {
      transaction_id: bookingId,
      page_location: window.location.origin + window.location.pathname,
      page_referrer: document.referrer ? new URL(document.referrer).origin : "",
    })) return;
    queued.add(bookingId);
    markSent(bookingId);
    inMemory = undefined;
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* tracking must never break the success page */
  }
}
