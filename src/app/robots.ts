import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/**
 * Says where the sitemap is, and allows what was already allowed. Cloudflare adds the zone's own bot rules above this
 * at its edge, so those stay as the owner set them. This keeps nothing private: the Worker guards the admin pages.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
