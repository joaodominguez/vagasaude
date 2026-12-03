import { getSocialLinks } from "@/lib/site-social";
import { HeaderClient } from "./header-client";

/** Componente de servidor: lê as redes sociais do CMS (se ligado) e passa-as ao menu. */
export async function Header() {
  return <HeaderClient socialLinks={await getSocialLinks()} />;
}
