import { createHash } from "node:crypto";
import { bookingQuery } from "@/lib/booking-database";
import { discoveryLabel } from "@/lib/discovery-source";

export const reportSql = `WITH leads AS (
 SELECT id AS ref, kind, attribution, "createdAt" AS created FROM "ContactTap"
 UNION ALL SELECT ref,kind,attribution,created FROM hathor_reporting.enquiry
), records AS (
 SELECT b.id, 'website' AS kind, b.attribution, b.country, b.currency, b.status::text AS status,
 b."totalPriceCents" AS price, coalesce(p.net,0) AS net, b."createdAt" AS created,
 b."adultCount" AS adults, b."childCount" AS children
 FROM "Booking" b LEFT JOIN LATERAL (
 SELECT sum(CASE WHEN kind='REFUND' THEN -"amountCents" ELSE "amountCents" END) AS net
 FROM "BookingPayment" WHERE "bookingId"=b.id AND currency=b.currency
 ) p ON true WHERE b."deletedAt" IS NULL AND b.status IN ('REQUESTED','CONFIRMED','CANCELLED')
 AND b."requestedAt" IS NOT NULL
 UNION ALL
 SELECT c."blockKey",'manual',coalesce(nullif(l.attribution,'null'::jsonb),jsonb_build_object('last',jsonb_build_object('utm_source',c.source))),c.country,'Unspecified','MANUAL',
 c."totalPriceCents",c."receivedCents",c."createdAt",c.adults,c.children
 FROM "ClosureBooking" c LEFT JOIN LATERAL (
 SELECT min(ref) AS ref FROM leads WHERE ref=substring(upper(c.notes) from 'HTH-[A-F0-9]{12}') HAVING count(*)=1
 ) link ON true LEFT JOIN leads l ON l.ref=link.ref
 WHERE EXISTS (SELECT 1 FROM "InventoryAllocation" a WHERE a."blockKey"=c."blockKey" AND a."bookingRoomId" IS NULL AND a.active)
 UNION ALL
 SELECT ref,kind,attribution,NULL,NULL,'LEAD',0,0,created,0,0 FROM leads
), tagged AS (
 SELECT *, coalesce(attribution->'campaign',
   CASE WHEN attribution->'last' ?| array['gclid','gbraid','wbraid','msclkid','fbclid','utm_campaign','utm_medium','utm_source','gad_campaignid'] THEN attribution->'last'
        WHEN attribution->'first' ?| array['gclid','gbraid','wbraid','msclkid','fbclid','utm_campaign','utm_medium','utm_source','gad_campaignid'] THEN attribution->'first'
        ELSE attribution->'last' END) AS t FROM records
 WHERE created >= (now() AT TIME ZONE 'UTC') - interval '60 days'
) SELECT kind, currency, country,
 CASE WHEN t ?| array['gclid','gbraid','wbraid'] THEN 'Google Ads'
 WHEN t ?| array['gad_campaignid','gad_source'] THEN 'Google advertising tag'
 WHEN t ? 'fbclid' THEN 'Meta click' WHEN t ? 'msclkid' THEN 'Microsoft click'
 ELSE coalesce(nullif(concat_ws(' / ', t->>'utm_source',t->>'utm_medium'),''),t->>'referrer','Unknown') END AS source,
 coalesce(t->>'utm_campaign',t->>'utm_id',t->>'gad_campaignid') AS campaign, t->>'utm_term' AS keyword, t->>'device' AS device,
 coalesce(attribution->'first'->>'utm_source',attribution->'first'->>'referrer') AS first,
 coalesce(attribution->'last'->>'utm_source',attribution->'last'->>'referrer') AS last,
 attribution->>'discovery' AS discovery, t->>'utm_content' AS creative, t->>'landing' AS landing,
 count(*)::int AS records, count(*) FILTER(WHERE status='CANCELLED')::int AS cancelled,
 count(*) FILTER(WHERE status IN ('CONFIRMED','MANUAL') AND net>0)::int AS paid,
 sum(CASE WHEN status IN ('CONFIRMED','MANUAL') THEN price ELSE 0 END)::float8 AS booked,
 sum(net)::float8 AS collected, sum(adults)::int AS adults, sum(children)::int AS children
 FROM tagged GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12 ORDER BY paid DESC, records DESC, source`;

export type Breakdown = {
 kind: string; currency: string | null; country: string | null; source: string;
 campaign: string | null; keyword: string | null; device: string | null;
 first: string | null; last: string | null;
 discovery: string | null; creative: string | null; landing: string | null;
 records: number; cancelled: number; paid: number; booked: number; collected: number;
 adults: number; children: number;
};

export async function attributionReport() {
 const rows = await bookingQuery<Breakdown>(reportSql);
 const [health] = await bookingQuery<{ failed: number }>(
   "SELECT count(*)::int AS failed FROM hathor_reporting.delivery WHERE sent IS NULL AND retry < now()");
 return { rows: rows.map(r => ({ ...r, discovery: discoveryLabel(r.discovery) })), failed: health.failed };
}

export const offlineSql = `SELECT b.id, b."customerEmail" AS email, b."customerPhone" AS phone, t.click, p."receivedAt" AS paid, p."amountCents" AS cents, p.currency
 FROM "Booking" b CROSS JOIN LATERAL (
 SELECT coalesce(b.attribution->'campaign',b.attribution->'last')->>'gclid' AS click
 ) t CROSS JOIN LATERAL (
 SELECT * FROM "BookingPayment" WHERE "bookingId"=b.id AND kind='RECEIPT' AND "amountCents">0
 ORDER BY "recordedAt",id LIMIT 1
 ) p WHERE b.status='CONFIRMED' AND b."deletedAt" IS NULL AND b.attribution->>'measurement'='paid-match-v1'
 AND b."paymentStatus" IN ('PAID','PARTIALLY_PAID') AND p.currency=b.currency
 AND p."receivedAt" BETWEEN (now() AT TIME ZONE 'UTC')-interval '60 days' AND now() AT TIME ZONE 'UTC'
 AND (t.click ~ '^[A-Za-z0-9_][A-Za-z0-9_-]{0,199}$' OR b."customerEmail" IS NOT NULL OR b."customerPhone" IS NOT NULL)
 AND p.currency ~ '^[A-Z]{3}$'
 AND b.id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,100}$' ORDER BY paid`;

type ExportRow = {id: string; click: string | null; email: string | null; phone: string | null; paid: Date; cents: number; currency: string};

export function exportRow(r: ExportRow) {
 const hash = (value: string) => value ? createHash("sha256").update(value).digest("hex") : "";
 const email = r.email?.trim().toLowerCase() ?? "";
 const normalized = email.replace(/^([^@]+)@(gmail|googlemail)\.com$/, (_, user: string, domain: string) =>
   user.replaceAll(".", "") + "@" + domain + ".com");
 const phone = r.phone?.trim() ?? "";
 const click = r.click && /^[A-Za-z0-9_][A-Za-z0-9_-]{0,199}$/.test(r.click) ? r.click : "";
 const em = hash(normalized.includes("@") ? normalized : "");
 const ph = hash(/^\+[1-9]\d{6,14}$/.test(phone) ? phone : "");
 if (!click && !em && !ph) return null;
 return [click,em,ph,"Hathor paid booking",r.paid.toISOString().slice(0,19).replace("T"," ") + "+0000",
    (r.cents/100).toFixed(2),r.currency,r.id].join(",");
}

export async function offlineCsv() {
 const rows = await bookingQuery<ExportRow>(offlineSql);
 return ["Google Click ID,Email,Phone Number,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Order ID",
   ...rows.map(exportRow).filter(Boolean)].join("\r\n");
}
