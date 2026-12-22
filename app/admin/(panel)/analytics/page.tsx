import { BookingOutcomes } from "@/components/admin/BookingOutcomes";
import { requireAdminPage } from "@/lib/admin-server-auth";
import { canViewBookingOutcomes } from "@/lib/booking-outcomes-access";
import { AdminErrorBoundary } from "@/components/admin/AdminErrorBoundary";
import { AnalyticsDashboard } from "@/components/admin/AnalyticsDashboard";

export default async function AdminAnalyticsPage() {
  const admin = await requireAdminPage("analytics.view");
  return (
    <AdminErrorBoundary>
      {canViewBookingOutcomes(admin) && <BookingOutcomes />}
      <AnalyticsDashboard />
    </AdminErrorBoundary>
  );
}
