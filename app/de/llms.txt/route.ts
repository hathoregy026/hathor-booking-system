import { discoveryGuide } from "@/lib/seo/discovery-guide";

export const dynamic = "force-static";

export function GET() {
  return discoveryGuide("de");
}
