import { after, NextRequest, NextResponse } from "next/server";
import { sendMetaServerEvent } from "@/lib/meta-capi";
import { z } from "zod";
import { verifyTurnstile } from "@/lib/turnstile";
import { handleRouteError } from "@/lib/api";
import { submitBookingRequest } from "@/lib/booking-engine";
import { bookingRequestSchema } from "@/lib/booking-request-validation";
import { verifyBookingAccessToken } from "@/lib/booking-access-token";
import { assertTrustedPublicJsonRequest, enforceKeyedRateLimit, enforcePublicRateLimit, readPublicJsonBody, requireIdempotencyKey, PublicRequestError } from "@/lib/public-api-security";
import { sendRequestEmails } from "@/lib/booking-guest-mail";
import { bookingAttributionSchema, recordBookingAttribution, withCheckoutSource } from "@/lib/booking-attribution";
import { discoverySources } from "@/lib/discovery-source";
export const dynamic = "force-dynamic";
const protectedRequestSchema = bookingRequestSchema.extend({
  measurement: z.boolean().optional().catch(false),
  turnstileToken: z.string().max(2048).optional(),
  attribution: bookingAttributionSchema.optional().catch(undefined),
  discovery: z.enum(discoverySources).optional().catch(undefined),
});
/** Submit a request only. Acceptance and payments are staff operations. */
export async function POST(request: NextRequest) {
  try {
    assertTrustedPublicJsonRequest(request);
    await enforcePublicRateLimit({ request, scope: "booking-request", limit: 20, windowMs: 10 * 60_000 });
    const key = requireIdempotencyKey(request);
    const { turnstileToken, attribution, measurement, discovery, ...parsed } = protectedRequestSchema.parse(await readPublicJsonBody(request));
    if (!verifyBookingAccessToken(parsed.bookingId, parsed.accessToken)) throw new PublicRequestError("Invalid booking authorization", 401);
    await verifyTurnstile(request, turnstileToken, "booking_request");
    // The request receipt is emailed to the typed-in address: cap per recipient too.
    await enforceKeyedRateLimit({ scope: "booking-request-recipient", keyValue: parsed.email.toLowerCase(), limit: 5, windowMs: 60 * 60_000, bookingScoped: true });
    const { booking, replay } = await submitBookingRequest(parsed, key);
    if (!replay) {
      const source = withCheckoutSource(attribution, request.headers.get("referer"), request.nextUrl.origin);
      const cookie = measurement ? request.cookies.get("_ga")?.value : undefined;
      const save = () => recordBookingAttribution(booking.id, source, measurement === true, cookie, discovery);
      if (await save() === "retry") after(async () => { await save(); });
      /* Meta's server copy of the browser Purchase (same event id), sent after the reply. */
      after(() => sendMetaServerEvent({
        eventName: "Purchase",
        eventId: booking.id,
        request,
        sourcePath: "/booking",
        email: parsed.email,
        phone: parsed.phone,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        fbclid: attribution?.last.fbclid ?? attribution?.first.fbclid,
        clickTs: attribution?.last.fbclid ? attribution.last.ts : attribution?.first.ts,
        value: typeof booking.totalPriceCents === "number" ? booking.totalPriceCents / 100 : undefined,
        currency: booking.currency ?? "USD",
        contentName: "booking_request",
      }));
      try {
        await sendRequestEmails(booking.id, parsed.accessToken);
      } catch { console.error("[booking] request notification status unavailable"); }
    }
    return NextResponse.json({ bookingId: booking.id, accessToken: parsed.accessToken, status: booking.status,
      message: "Your booking request has been sent. Hathor reservations will contact you with the invoice and payment instructions." },
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return handleRouteError(error); }
}
