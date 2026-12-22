import type { AdminIdentity } from "@/lib/admin-server-auth";

// Evaluate only on the server, after the normal session and area permission checks.
// An empty configuration must hide the panel and disable direct downloads.
export function canViewBookingOutcomes(admin: Pick<AdminIdentity, "isOwner" | "email"> | null) {
  const account = process.env.HATHOR_OUTCOMES_EMAIL?.trim().toLowerCase();
  return !!account && admin?.isOwner === true && admin.email.trim().toLowerCase() === account;
}
