import { z } from "zod";
import { bookingQuery } from "@/lib/booking-database";
import { discoveryLabel, type Discovery } from "@/lib/discovery-source";
import { asTouch, landingTouch, normalizeTouches, tagged, type AttributionTouch, type StoredAttribution } from "@/lib/attribution-touch";

/** Each field is independently allow-listed. Never accept consent or a GA id from this object. */
export const bookingAttributionSchema = z.unknown().transform(value => normalizeTouches(value));
export type BookingAttribution = StoredAttribution;

/** Only trust the shape of the checkout URL. No arbitrary referrer data is stored. */
export function withCheckoutSource(data: BookingAttribution | undefined, ref: string | null, origin: string) {
  if (!ref) return data;
  try {
    const url = new URL(ref);
    if (url.origin !== origin || !/^\/(?:(?:de|it|ru)\/)?booking\/?$/.test(url.pathname)) return data;
    const touch = landingTouch(url, Date.now());
    if (!touch || (data && (!tagged(touch) || data.campaign))) return data;
    return { first: data?.first ?? touch, last: touch, ...(tagged(touch) ? { campaign: touch } : {}) };
  } catch { return data; }
}

/** Never overwrite a record on retry. Only the original, authorised submission calls this. */
export async function recordBookingAttribution(bookingId: string, attribution: BookingAttribution | undefined,
  measurement = false, cookie?: string, discovery?: Discovery): Promise<"saved" | "retry" | "failed"> {
  const client = measurement ? cookie?.match(/^GA\d+\.\d+\.(\d{1,20}\.\d{1,20})$/)?.[1] : undefined;
  const consent = measurement ? { measurement: "paid-match-v1", gaClient: client } : {};
  const record = { ...attribution, discovery, ...consent, recordedAt: new Date().toISOString() };
  try {
    await bookingQuery(
      `UPDATE "Booking" SET attribution = $2::jsonb
       WHERE id = $1 AND attribution IS NULL AND "deletedAt" IS NULL AND "requestedAt" IS NOT NULL`,
      [bookingId, JSON.stringify(record)],
    );
    return "saved";
  } catch (error) {
    console.error("[booking] attribution not stored");
    const code = error instanceof Error && "code" in error ? String(error.code) : "";
    // Only retry a dropped connection or transaction conflict, never pool exhaustion.
    return ["ECONNRESET", "EPIPE", "08006", "40001", "40P01"].includes(code) ? "retry" : "failed";
  }
}

function describe(touch?: AttributionTouch) {
  if (!touch) return "No visit recorded";
  const parts: string[] = [];
  if (touch.gclid || touch.gbraid || touch.wbraid) parts.push("Google Ads click");
  else if (touch.gad_campaignid || touch.gad_source) parts.push("Google advertising tag");
  else if (touch.fbclid) parts.push("Facebook or Instagram click");
  else if (touch.msclkid) parts.push("Microsoft Ads click");
  const utm = [touch.utm_source, touch.utm_medium, touch.utm_campaign ?? touch.utm_id ?? touch.gad_campaignid].filter(Boolean).join(" / ");
  if (utm) parts.push(utm);
  if (touch.utm_term) parts.push("Keyword " + touch.utm_term);
  if (touch.utm_content) parts.push("Ad " + touch.utm_content);
  if (!parts.length) parts.push(touch.referrer ? "Link from " + touch.referrer : "Direct or unknown");
  if (touch.landing) parts.push(touch.landing);
  return parts.join(" · ");
}

export function describeAttributionSource(data: BookingAttribution | undefined): string {
  return describe(data?.campaign ?? data?.last);
}

/** Historical rows use their own recording date. Raw identifiers never enter client props. */
export function summarizeBookingSource(raw: unknown) {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const at = typeof data.recordedAt === "string" ? Date.parse(data.recordedAt) : NaN;
  const clock = Number.isFinite(at) ? at : Date.now();
  const first = asTouch(data.first, clock);
  const last = asTouch(data.last, clock);
  const campaign = [asTouch(data.campaign, clock), last, first].find(t => tagged(t));
  const measurement = data.measurement !== "paid-match-v1" ? "No opt-in recorded"
    : data.gaClient ? "Opted in · Analytics ID captured" : "Opted in · Analytics ID unavailable";
  return { observed: campaign ? describe(campaign) : "No campaign tag", reported: discoveryLabel(data.discovery),
    first: describe(first), last: describe(last), measurement };
}

export async function bookingSourceSummary(id: string) {
  try {
    const [row] = await bookingQuery<{ attribution: unknown }>(
      'SELECT attribution FROM "Booking" WHERE id = $1 AND "deletedAt" IS NULL', [id],
    );
    return row ? summarizeBookingSource(row.attribution) : null;
  } catch {
    console.warn("[booking] source lookup unavailable");
    return null;
  }
}
