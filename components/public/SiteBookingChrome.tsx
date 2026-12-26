"use client";

import type { ReactNode } from "react";
import { BookingModalProvider } from "@/components/booking/BookingModalProvider";
import { SiteFloatingActions } from "@/components/public/SiteFloatingActions";
import { MetaVisitorFirstStep } from "@/components/public/MetaVisitorFirstStep";
import { SelectionPanel } from "@/components/selection/FavoritesPanel";
import { CurrencyProvider } from "@/components/public/CurrencyProvider";

/**
 * Single site-wide booking modal host.
 * Page Book Now triggers and the floating FAB share one provider — never nest another.
 */
export function SiteBookingChrome({ children }: { children: ReactNode }) {
  return (
    <CurrencyProvider>
      <BookingModalProvider>
        {children}
        <SiteFloatingActions />
        {/* Meta ad visitors only: a WhatsApp / "email me dates" first step. */}
        <MetaVisitorFirstStep />
        {/* One host for the selection sheet — every route, public and standalone. */}
        <SelectionPanel />
      </BookingModalProvider>
    </CurrencyProvider>
  );
}
