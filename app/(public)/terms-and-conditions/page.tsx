import type { Metadata } from "next";
import { TermsAndConditionsPageContent } from "@/components/pages/TermsAndConditionsPageContent";
import {
  TermsStructuredData,
  termsPageMetadata,
} from "@/components/seo/TermsStructuredData";
import { buildPageMetadata } from "@/lib/seo/metadata";
import "../../terms-and-conditions-editorial.css";
import "../../editorial-chrome.css";

export const metadata: Metadata = buildPageMetadata({
  title: termsPageMetadata.title,
  description: termsPageMetadata.description,
  path: termsPageMetadata.canonicalPath,
});

export default function TermsAndConditionsPage() {
  return (
    <>
      <TermsStructuredData />
      <TermsAndConditionsPageContent />
    </>
  );
}
