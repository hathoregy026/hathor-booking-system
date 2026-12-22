import { adminApiGuard } from "@/lib/admin-server-auth";
import { canViewBookingOutcomes } from "@/lib/booking-outcomes-access";
import { offlineCsv } from "@/lib/attribution-report";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const denied = await adminApiGuard("administrator", canViewBookingOutcomes);
    if (denied) return denied;
    return new Response(await offlineCsv(), { headers: {
      "Content-Type": "text/csv", "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="hathor-paid.csv"',
    } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
