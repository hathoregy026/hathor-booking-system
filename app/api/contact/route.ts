import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { bookingQuery } from "@/lib/booking-database";
import { bookingAttributionSchema } from "@/lib/booking-attribution";
import { sendMetaServerEvent } from "@/lib/meta-capi";
import { sendInquiryEmail } from "@/lib/inquiry-email";
import { screenInquiry } from "@/lib/mail-screening";
import { quarantineInquiry } from "@/lib/inquiry-quarantine";
import { verifyInquiryTurnstile } from "@/lib/turnstile";
import {
  isKnownResidenceSlug,
  isKnownVoyageSlug,
} from "@/lib/selection-catalog";
import { SELECTION_ENQUIRY_LIMITS } from "@/lib/selection-enquiry";
import { CHARTER_PAGE } from "@/lib/page-content";
import {
  assertTrustedPublicJsonRequest,
  enforceKeyedRateLimit,
  enforcePublicRateLimit,
  PublicRequestError,
  RateLimitExceededError,
  readPublicJsonBody,
} from "@/lib/public-api-security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CHARTER_ROUTES = new Set<string>(CHARTER_PAGE.overview.routes);

const inquirySchema = z.object({
  type: z.enum(["contact", "charter"]),
  name: z
    .string()
    .trim()
    .min(2, "Name is required")
    .max(120, "Name is too long")
    .regex(
      /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .,'’\-]{1,119}$/u,
      "Name contains unsupported characters",
    )
    // Echoed into the receipt sent to the typed-in address: no link-like text.
    .refine((value) => !/(www\.|[\p{L}\p{N}-]\.\p{L}{2,})/iu.test(value), "Please enter a name without web addresses."),
  email: z.string().trim().email("Valid email is required").max(254),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+() .\-]*$/, "Phone contains unsupported characters")
    .optional(),
  message: z
    .string()
    .trim()
    .min(3, "Message is required")
    .max(4000, "Message is too long")
    .refine((value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value), {
      message: "Message contains unsupported characters",
    }),
  address: z.string().trim().max(300).optional(),
  checkIn: z.string().trim().max(30).optional(),
  adults: z.coerce.number().int().min(0).max(50).optional(),
  children: z.coerce.number().int().min(0).max(50).optional(),
  preferredRoute: z.preprocess(
    (value) => {
      if (value === undefined || value === null) return undefined;
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    z
      .string()
      .max(120)
      .optional()
      .refine(
        (value) => !value || CHARTER_ROUTES.has(value),
        "Invalid preferred route",
      ),
  ),
  /*
   * My Voyage selection. Deliberately narrow: stable catalog slugs and small
   * integers only. `.strict()` rejects unknown keys, so a client cannot smuggle
   * a price, a product name, a route or markup through this object. Every
   * human-readable string in the email is resolved server-side from
   * HATHOR_CRUISES / ROOM_SHOWCASES, never echoed from this payload.
   */
  selection: z
    .object({
      voyageSlug: z
        .string()
        .trim()
        .max(SELECTION_ENQUIRY_LIMITS.maxSlugLength)
        .refine(isKnownVoyageSlug, "Unknown voyage")
        .optional(),
      residenceSlug: z
        .string()
        .trim()
        .max(SELECTION_ENQUIRY_LIMITS.maxSlugLength)
        .refine(isKnownResidenceSlug, "Unknown accommodation")
        .optional(),
      roomType: z
        .enum(["luxury-rooms", "luxury-suites", "luxury-royal-suites"])
        .optional(),
      adults: z.coerce
        .number()
        .int()
        .min(0)
        .max(SELECTION_ENQUIRY_LIMITS.maxGuests)
        .optional(),
      children: z.coerce
        .number()
        .int()
        .min(0)
        .max(SELECTION_ENQUIRY_LIMITS.maxGuests)
        .optional(),
      charter: z.boolean().optional(),
      favorites: z
        .array(
          z
            .object({
              type: z.enum(["voyage", "residence", "charter", "cabin"]),
              slug: z
                .string()
                .trim()
                .max(SELECTION_ENQUIRY_LIMITS.maxSlugLength),
            })
            .strict(),
        )
        .max(SELECTION_ENQUIRY_LIMITS.maxFavorites)
        .optional(),
    })
    .strict()
    .optional(),

  // Hidden honeypot. Real visitors never fill this; simple form bots usually do.
  website: z.string().max(300).optional(),
  turnstileToken: z.string().max(2048).optional(),
  /* Where the visitor came from (ad click id, UTM tags). A bad value is dropped, never an error. */
  attribution: bookingAttributionSchema.optional().catch(undefined),
  /* Event id shared with the browser's Meta Lead event, so Meta counts it once. */
  metaEventId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional().catch(undefined),
});

async function limitInquiries(request: Request): Promise<void> {
  await enforcePublicRateLimit({
    request,
    scope: "contact-inquiry",
    limit: 5,
    windowMs: 10 * 60_000,
  });
}

export async function POST(request: Request) {
  try {
    assertTrustedPublicJsonRequest(request);
    await limitInquiries(request);

    const body = await readPublicJsonBody(request);
    const parsed = inquirySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please check your form and try again." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Verification credentials never enter stored mail or branded templates.
    const { turnstileToken, attribution, metaEventId, ...payload } = parsed.data;
    const screening = screenInquiry(payload);
    if (payload.website) {
      await quarantineInquiry(payload, screening);
      return NextResponse.json({ ok: true, receiptSent: false }, { headers: { "Cache-Control": "no-store" } });
    }
    await verifyInquiryTurnstile(request, turnstileToken, payload.type);
    if (screening.folder !== "inbox") {
      await quarantineInquiry(payload, screening);
      return NextResponse.json({ ok: true, receiptSent: false }, { headers: { "Cache-Control": "no-store" } });
    }

    // A receipt goes to the typed-in address: cap it per recipient, not just per IP,
    // so many IPs cannot email-bomb one victim through Hathor's sending domain.
    await enforceKeyedRateLimit({
      scope: "contact-recipient",
      keyValue: parsed.data.email.toLowerCase(),
      limit: 3,
      windowMs: 60 * 60_000,
    });
    const trackingRef = "HTH-" + randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const { receiptSent } = await sendInquiryEmail({ ...payload, attribution, trackingRef });
    after(async () => {
      try {
        await bookingQuery("INSERT INTO hathor_reporting.enquiry (ref,kind,attribution) VALUES ($1,$2,$3::jsonb)",
          [trackingRef, payload.type, JSON.stringify(attribution ?? null)]);
      } catch { console.warn("[tracking] enquiry source unavailable"); }
    });
    /* After the reply is sent, so the guest never waits on Meta. */
    after(() => {
      const [firstName, ...rest] = payload.name.trim().split(/\s+/);
      return sendMetaServerEvent({
        eventName: "Lead",
        eventId: metaEventId ?? randomUUID(),
        request,
        sourcePath: payload.type === "charter" ? "/charter" : "/contact",
        email: payload.email,
        phone: payload.phone,
        firstName,
        lastName: rest.join(" ") || undefined,
        fbclid: attribution?.last.fbclid ?? attribution?.first.fbclid,
        clickTs: attribution?.last.fbclid ? attribution.last.ts : attribution?.first.ts,
        contentName: payload.type,
      });
    });
    return NextResponse.json(
      { ok: true, receiptSent },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof RateLimitExceededError) {
      return NextResponse.json(
        { error: "Too many messages. Please wait and try again." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(error.retryAfterSeconds),
          },
        },
      );
    }

    if (error instanceof PublicRequestError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Do not log guest details or provider responses that may contain addresses.
    console.error(
      `[inquiry] send failed (${error instanceof Error ? error.name : "unknown"})`,
    );
    return NextResponse.json(
      { error: "Unable to send your message. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
