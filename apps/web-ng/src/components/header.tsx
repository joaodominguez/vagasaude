import { listArticles } from "@/lib/news";
import { alertsEnabled } from "@/lib/feature-flags";
import { getSocialLinks } from "@/lib/site-social";
import { HeaderClient } from "./header-client";

/** Server component: shows the Guides link only with published articles, the alerts link only with ALERTS_ENABLED=1. */
export async function Header() {
  return (
    <HeaderClient
      showNews={listArticles().length > 0}
      showAlerts={alertsEnabled()}
      socialLinks={await getSocialLinks()}
    />
  );
}
