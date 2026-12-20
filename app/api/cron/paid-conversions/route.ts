import { verifyCronSecret } from "@/lib/cron-auth";
import { publishPayments } from "@/lib/paid-conversions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!verifyCronSecret(request)) return new Response(null, { status: 401 });
  try {
    const result = await publishPayments();
    return Response.json(result, { status: result.failed ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("[tracking] payment reporting unavailable");
    return new Response(null, { status: 503 });
  }
}
