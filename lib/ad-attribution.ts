import {
  landingTouch, normalizeTouches, safeHost, tagged, type StoredAttribution,
} from "@/lib/attribution-touch";
export type { AttributionTouch, StoredAttribution } from "@/lib/attribution-touch";

const STORAGE_KEY = "hathor_attribution_v1";
let volatileRecord: StoredAttribution | undefined;
let initialRead = false;
let priorAddress = "";
let priorReferral = "";

function readStored(): StoredAttribution | undefined {
  if (volatileRecord) return normalizeTouches(volatileRecord);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const valid = raw.length < 24000 ? normalizeTouches(JSON.parse(raw)) : undefined;
    if (!valid) window.localStorage.removeItem(STORAGE_KEY);
    return valid;
  } catch { return; }
}

function remember(url: URL, referrer?: string) {
  const touch = landingTouch(url, Date.now());
  if (!touch) return;
  const stored = readStored();
  // A route change in the same document is not a new referral.
  if (!tagged(touch) && stored && (!referrer || stored.last.referrer === referrer)) return;
  touch.device = window.innerWidth <= 640 ? "mobile" : window.innerWidth <= 1024 ? "tablet" : "desktop";
  const language = window.navigator.language;
  if (language && /^[A-Za-z-]{2,35}$/.test(language)) touch.language = language;
  if (referrer && safeHost.test(referrer)) touch.referrer = referrer;
  const next = { first: stored?.first ?? touch, last: touch, campaign: tagged(touch) ? touch : stored?.campaign };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    volatileRecord = undefined;
  } catch {
    // Only the open document keeps this context when the browser denies persistence.
    volatileRecord = next;
  }
}

export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  try {
    const location = window.location;
    const current = new URL(location.href ?? ("https://" + location.hostname + location.pathname + location.search));
    const inspected = landingTouch(current, 0);
    if (!inspected) return;
    let referrer: string | undefined;
    try {
      const host = document.referrer && new URL(document.referrer).hostname;
      if (host && host.replace(/^www\./, "") !== location.hostname.replace(/^www\./, "")) referrer = host;
    } catch { /* Missing or malformed referrer. */ }
    if (!initialRead) {
      initialRead = true;
      priorReferral = referrer ?? "";
      // Preserve landing parameters even if the router cleaned the URL before hydration.
      try {
        const name = window.performance?.getEntriesByType?.("navigation")[0]?.name;
        if (name) {
          const entry = new URL(name);
          if (entry.origin === location.origin && entry.href !== location.href) {
            remember(entry, referrer);
            referrer = undefined;
          }
        }
      } catch { /* Navigation timing is optional. */ }
    } else if (referrer === priorReferral) {
      // The referrer belongs to the initial document, not a later untagged route.
      referrer = undefined;
    }
    const key = JSON.stringify(inspected);
    if (key === priorAddress && !referrer && readStored()) return;
    if (referrer) priorReferral = referrer;
    priorAddress = key;
    remember(current, referrer);
  } catch { /* Analytics must never interrupt the checkout. */ }
}

export function readAttribution(): StoredAttribution | null {
  if (typeof window === "undefined") return null;
  captureAttribution();
  return readStored() ?? null;
}
