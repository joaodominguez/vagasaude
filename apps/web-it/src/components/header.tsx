import { listArticles } from "@/lib/news";
import { getSocialLinks } from "@/lib/site-social";
import { HeaderClient } from "./header-client";

/** Componente server: decide se il menu rimanda a Notizie (solo con articoli pubblicati) e passa i social (CMS o codice). */
export async function Header() {
  return <HeaderClient showNews={listArticles().length > 0} socialLinks={await getSocialLinks()} />;
}
