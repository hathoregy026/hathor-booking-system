import { randomUUID } from "node:crypto";
import { bookingQuery } from "@/lib/booking-database";
import { isCustomDomainLive } from "@/lib/public-url";

// The first recorded receipt owns the conversion forever. Later instalments
// and refunds have their own ledger IDs and never create another sale.
export const claimPayments = `WITH eligible AS (
 SELECT p.id, p."bookingId", p.kind, p."amountCents", p.currency, p."receivedAt",
 b.attribution->>'gaClient' AS client,
 CASE WHEN p.kind='REFUND' THEN 'refund'
 WHEN EXISTS (SELECT 1 FROM "BookingPayment" prev WHERE prev."bookingId"=p."bookingId"
   AND prev.kind='RECEIPT' AND prev."amountCents">0
   AND (prev."recordedAt",prev.id)<(p."recordedAt",p.id))
 THEN 'balance_payment' ELSE 'purchase' END AS event
 FROM "BookingPayment" p JOIN "Booking" b ON b.id=p."bookingId"
 WHERE b."deletedAt" IS NULL AND b.attribution->>'measurement'='paid-match-v1'
 AND p."receivedAt" BETWEEN (now() AT TIME ZONE 'UTC') - interval '71 hours' AND now() AT TIME ZONE 'UTC'
 AND p."amountCents">0 AND p.currency=b.currency AND p.currency ~ '^[A-Z]{3}$'
 AND ((p.kind='RECEIPT' AND b.status='CONFIRMED' AND b."paymentStatus" IN ('PARTIALLY_PAID','PAID','PARTIALLY_REFUNDED'))
 OR (p.kind='REFUND' AND b.status IN ('CONFIRMED','CANCELLED')))
), jobs AS (
 SELECT e.*, d.destination FROM eligible e CROSS JOIN unnest($1::text[]) AS d(destination)
 LEFT JOIN hathor_reporting.delivery l ON l.payment=e.id AND l.destination=d.destination
 WHERE (l.payment IS NULL OR (l.sent IS NULL AND l.retry<=now() AND l.attempt<8))
 AND (e.event='purchase' OR EXISTS (
 SELECT 1 FROM "BookingPayment" first_p JOIN hathor_reporting.delivery prior ON prior.payment=first_p.id
 WHERE first_p."bookingId"=e."bookingId" AND first_p.kind='RECEIPT' AND prior.sent IS NOT NULL AND prior.destination='ga'))
 AND d.destination='ga' AND e.client IS NOT NULL
 ORDER BY e."receivedAt", e.id, d.destination LIMIT 8
), claimed AS (
 INSERT INTO hathor_reporting.delivery AS dl (payment, destination, lease)
 SELECT id,destination,$2 FROM jobs
 ON CONFLICT (payment,destination) DO UPDATE SET lease=$2, attempt=dl.attempt+1, retry=now()+interval '5 minutes'
 WHERE dl.sent IS NULL AND dl.retry<=now() AND dl.attempt<8
 RETURNING payment,destination
) SELECT j.* FROM jobs j JOIN claimed c ON j.id=c.payment AND j.destination=c.destination`;

export type PaymentEvent = {
  id: string; bookingId: string; amountCents: number; currency: string; receivedAt: Date;
  client: string;
  event: "purchase" | "refund" | "balance_payment"; destination: "ga";
};

export function gaPayment(p: PaymentEvent) {
  return {
    client_id: p.client, timestamp_micros: p.receivedAt.getTime() * 1000,
    events: [{ name: p.event, params: {
      transaction_id: p.bookingId, event_id: p.id, value: p.amountCents / 100, currency: p.currency,
      items: [{ item_id: "cruise", price: p.amountCents / 100, quantity: 1 }],
    } }],
  };
}

async function deliver(p: PaymentEvent) {
  const url = new URL("https://www.google-analytics.com/mp/collect");
  url.searchParams.set("measurement_id", "G-XH35BQ76FN");
  url.searchParams.set("api_secret", process.env.GA_MEASUREMENT_PROTOCOL_API_SECRET!.trim());
  const body = gaPayment(p);
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(6000), redirect: "error", cache: "no-store" });
  return response.ok;
}

export async function publishPayments() {
  const destinations = [];
  if (process.env.GA_MEASUREMENT_PROTOCOL_API_SECRET?.trim()) destinations.push("ga");
  if (!isCustomDomainLive() || process.env.VERCEL_ENV !== "production" ||
    process.env.PAID_TRACKING_ENABLED !== "true" || !destinations.length) return { disabled: true };
  const lease = randomUUID();
  const jobs = await bookingQuery<PaymentEvent>(claimPayments, [destinations, lease]);
  const outcomes = await Promise.all(jobs.map(async job => {
    const ok = await deliver(job).catch(() => false);
    await bookingQuery(`UPDATE hathor_reporting.delivery SET sent=CASE WHEN $4 THEN now() END,
      retry=now()+interval '30 minutes' WHERE payment=$1 AND destination=$2 AND lease=$3`,
      [job.id, job.destination, lease, ok]);
    return ok;
  }));
  return { attempted: jobs.length, failed: outcomes.filter(ok => !ok).length };
}
