import { getSocialLinks } from "@/lib/site-social";
import { HeaderClient } from "./header-client";

export async function Header() {
  return <HeaderClient socialLinks={await getSocialLinks()} />;
}
