import { verifyCronSecret } from "@/lib/cron-auth";
import { gaPayment, publishPayments } from "@/lib/paid-conversions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!verifyCronSecret(request)) return new Response(null, { status: 401 });
  try {
    if (new URL(request.url).searchParams.get("validate") === "1") {
      const secret = process.env.GA_MEASUREMENT_PROTOCOL_API_SECRET?.trim();
      if (!secret) return new Response(null, {status:503});
      const url = new URL("https://www.google-analytics.com/debug/mp/collect");
      url.searchParams.set("measurement_id","G-XH35BQ76FN");
      url.searchParams.set("api_secret",secret);
      const event = gaPayment({id:"validation",bookingId:"validation",event:"purchase",amountCents:10000,
        receivedAt:new Date(),currency:"USD",client:"1234567.1234567",destination:"ga"});
      const check = await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
        body:JSON.stringify({...event, validation_behavior:"ENFORCE_RECOMMENDATIONS"})});
      const valid = check.ok && (await check.json()).validationMessages?.length === 0;
      return Response.json({valid}, {status:valid ? 200 : 503, headers:{"Cache-Control":"no-store"}});
    }
    const result = await publishPayments();
    return Response.json(result, { status: result.failed ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("[tracking] payment reporting unavailable");
    return new Response(null, { status: 503 });
  }
}
