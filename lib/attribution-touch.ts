/** A small, public campaign vocabulary. Never keep raw URLs, queries or guest fields. */
export const clickKeys = ["gclid", "gbraid", "wbraid", "fbclid", "msclkid"] as const;
export const utmKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"] as const;
export const tagKeys = [...clickKeys, ...utmKeys, "gad_campaignid", "gad_source"] as const;
type TagKey = typeof tagKeys[number];
export type AttributionTouch = Partial<Record<TagKey, string>> & {
  landing?: string;
  referrer?: string;
  device?: "mobile" | "desktop" | "tablet";
  language?: string;
  ts: number;
};
export type StoredAttribution = { first: AttributionTouch; last: AttributionTouch; campaign?: AttributionTouch };
export const maxAge = 90 * 86_400_000;
export const safeLabel = /^[\p{L}\p{N} _.\-+:|/()&%,!']{1,200}$/u;
export const safePath = /^\/[a-zA-Z0-9_/-]{0,199}$/;
export const safeHost = /^(?=.{1,200}$)[a-z0-9-]+(?:\.[a-z0-9-]+)*$/i;
export const clickPattern = /^[a-zA-Z0-9_-]{1,200}$/;
export const numberPattern = /^\d{1,24}$/;

export function tagValue(key: TagKey, value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const text = value.trim();
  const pattern = key === "gad_source" || key === "gad_campaignid" ? numberPattern :
    key.startsWith("utm_") ? safeLabel : clickPattern;
  return pattern.test(text) ? text : undefined;
}

export function tagged(t?: AttributionTouch): boolean {
  return !!t && tagKeys.some(k => !!t[k]);
}

export function landingTouch(url: URL, now: number): AttributionTouch | undefined {
  if (!safePath.test(url.pathname) || /^\/(?:(?:de|it|ru)\/)?(?:api|admin|booking-status|booking\/success|preview|email|login)(?:$|[/-])/i.test(url.pathname)
    || url.searchParams.has("token") || url.searchParams.has("bookingId")) return;
  const t: AttributionTouch = { ts: now, landing: url.pathname };
  for (const key of tagKeys) {
    const value = tagValue(key, url.searchParams.get(key));
    if (value) t[key] = value;
  }
  return t;
}

export function asTouch(value: unknown, now: number): AttributionTouch | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const raw = value as Record<string, unknown>;
  if (typeof raw.ts !== "number" || !Number.isSafeInteger(raw.ts) ||
      raw.ts < now - maxAge || raw.ts > now + 300_000) return;
  const t: AttributionTouch = { ts: raw.ts };
  for (const key of tagKeys) {
    const v = tagValue(key, raw[key]);
    if (v) t[key] = v;
  }
  if (typeof raw.referrer === "string" && safeHost.test(raw.referrer)) t.referrer = raw.referrer;
  if (typeof raw.landing === "string" && safePath.test(raw.landing)) t.landing = raw.landing;
  if (typeof raw.language === "string" && /^[a-zA-Z-]{2,35}$/.test(raw.language)) t.language = raw.language;
  if (raw.device === "mobile" || raw.device === "desktop" || raw.device === "tablet") t.device = raw.device;
  if (t.landing || t.referrer || tagged(t)) return t;
}

export function normalizeTouches(value: unknown, now = Date.now()): StoredAttribution | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const raw = value as Record<string, unknown>;
  const first = asTouch(raw.first, now);
  const last = asTouch(raw.last, now);
  const campaign = [asTouch(raw.campaign, now), last, first]
    .filter((t): t is AttributionTouch => !!t && tagged(t)).sort((a, b) => b.ts - a.ts)[0];
  const entry = first ?? last ?? campaign;
  if (entry) return { first: entry, last: last ?? entry, ...(campaign ? { campaign } : {}) };
}
