import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/admin-server-auth";
import { canViewBookingOutcomes } from "@/lib/booking-outcomes-access";
import { bookingSourceSummary } from "@/lib/booking-attribution";
import { fetchAdminBookingById, fetchBookingDetailExtras } from "@/lib/admin-bookings-fetch";
import { paymentPlan } from "@/lib/booking-code";
import { BookingDetailView } from "@/components/admin/bookings/BookingDetailView";

export const dynamic = "force-dynamic";

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPage("bookings.view");
  const { id } = await params;

  const [booking, extras, source] = await Promise.all([
    fetchAdminBookingById(id), fetchBookingDetailExtras(id),
    canViewBookingOutcomes(admin) ? bookingSourceSummary(id) : null,
  ]);
  if (!booking || !extras) notFound();

  return (
    <BookingDetailView
      booking={booking}
      source={source}
      passengers={extras.passengers}
      payments={extras.payments}
      plan={paymentPlan(extras.schedule, booking.paidCents)}
      cancellationFeeCents={extras.cancellationFeeCents}
      marketingOptIn={extras.marketingOptIn}
    />
  );
}
