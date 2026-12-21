import type { ReactNode } from "react";
import { SiteImagesProvider } from "@/components/public/SiteImagesProvider";
import { getSiteImageSlot } from "@/lib/site-image-slots";
import type { SiteImageMap } from "@/lib/resolve-site-images";

/** SiteImagesProvider resolves built-in slots locally. Preserve all page aliases,
 * even those that explicitly undo a shared photo replacement, and cleared slots. */
export function PublicSiteImages({ images, children }: { images: SiteImageMap; children: ReactNode }) {
  const overrides = Object.fromEntries(
    Object.entries(images).filter(([name, image]) => {
      const slot = getSiteImageSlot(name);
      return !slot || slot.sourceName || image.src !== slot.url || image.alt !== slot.altText;
    }),
  );
  return <SiteImagesProvider images={overrides}>{children}</SiteImagesProvider>;
}
