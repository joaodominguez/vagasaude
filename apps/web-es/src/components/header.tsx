import { listArticles } from "@/lib/news";
import { getSocialLinks } from "@/lib/site-social";
import { HeaderClient } from "./header-client";

/** Componente de servidor: decide si el menú enlaza a Noticias (solo con artículos publicados). */
export async function Header() {
  return <HeaderClient showNews={listArticles().length > 0} socialLinks={await getSocialLinks()} />;
}
