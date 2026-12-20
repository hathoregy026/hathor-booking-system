import { adminApiGuard } from "@/lib/admin-server-auth";
import { offlineCsv } from "@/lib/attribution-report";

export const dynamic = "force-dynamic";
export async function GET() {
  const denied = await adminApiGuard("administrator");
  if (denied) return denied;
  try {
    return new Response(await offlineCsv(), { headers: {
      "Content-Type": "text/csv", "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="hathor-paid.csv"',
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
