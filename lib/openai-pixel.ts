import { isPrivateMetaPage } from "@/lib/meta-pixel";

/*
 * ChatGPT ads Measurement Pixel (OpenAI Ads Manager, data source "Hathor
 * website"). It lets the ChatGPT campaigns see which visits turn into booking
 * requests and enquiries ("Hathor reservation enquiry" = lead_created).
 *
 * Same privacy rules as the Meta pixel: staff pages and any address that
 * carries a guest's booking access token (?token=) never load it or send
 * anything, and the browser never sends a name, email or phone number. Every
 * call is guarded: tracking must never break a page, a form or a booking.
 *
 * Paid bookings ("Hathor paid booking" = order_created) are not sent from the
 * browser: guests do not pay on the site, the team confirms requests by hand.
 */

export const OPENAI_PIXEL_ID = "38oaZvYGpXW114AE8tTFY1";

type OaiqFn = (...args: unknown[]) => void;

function getOaiq(): OaiqFn | null {
  if (typeof window === "undefined") return null;
  const oaiq = (window as Window & { oaiq?: OaiqFn }).oaiq;
  return typeof oaiq === "function" ? oaiq : null;
}

type OpenAiEventData =
  | { type: "contents"; amount?: number; currency?: string }
  | { type: "customer_action"; amount?: number; currency?: string }
  | { type: "custom" };

type OpenAiEventOptions = { event_id?: string; custom_event_name?: string };

/** Send one Measurement Pixel event if the pixel is on this page. Never throws. */
export function trackOpenAiEvent(
  name: "page_viewed" | "lead_created" | "custom",
  data: OpenAiEventData,
  options?: OpenAiEventOptions,
): void {
  if (typeof window === "undefined") return;
  try {
    if (isPrivateMetaPage()) return;
    const oaiq = getOaiq();
    if (!oaiq) return;
    if (options) oaiq("measure", name, data, options);
    else oaiq("measure", name, data);
  } catch {
    /* tracking must never break the page */
  }
}

/*
 * A booking request or enquiry form was sent. The event id is the booking id
 * or the form's shared event id, so a resend never counts twice. Value is in
 * cents (the pixel's minor unit), only when the request carried a price.
 */
export function trackOpenAiLead(eventId: string, valueCents?: number | null, currency = "USD"): void {
  const data: { type: "customer_action"; amount?: number; currency?: string } = { type: "customer_action" };
  if (typeof valueCents === "number" && valueCents > 0) {
    data.amount = Math.round(valueCents);
    data.currency = currency || "USD";
  }
  trackOpenAiEvent("lead_created", data, eventId ? { event_id: eventId } : undefined);
}

/* WhatsApp, phone and email taps: visible in Ads Manager, but not counted as enquiries. */
const TAP_EVENTS: Record<string, string> = {
  whatsapp_click: "whatsapp_tap",
  phone_click: "phone_tap",
  email_click: "email_tap",
};

export function forwardEventToOpenAi(name: string): void {
  const custom = TAP_EVENTS[name];
  if (!custom) return;
  trackOpenAiEvent("custom", { type: "custom" }, { custom_event_name: custom });
}

/*
 * Pixel boot script for the document head (OpenAI's install snippet). It skips
 * staff pages and token links entirely. Page views are sent per route by
 * LeadTracking through trackOpenAiEvent, which applies the same rule.
 */
export function getOpenAiPixelBootScript(): string {
  return `(function(){try{
if(location.pathname.indexOf('/admin')===0)return;
if(new URLSearchParams(location.search).has('token'))return;
(function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments);};q.q=[];w.oaiq=q;var js=d.createElement(s);js.async=true;js.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(js,f);})(window,document,'script','https://bzrcdn.openai.com/sdk/oaiq.min.js');
window.oaiq('init',{pixelId:'${OPENAI_PIXEL_ID}'});
}catch(e){}})();`;
}
