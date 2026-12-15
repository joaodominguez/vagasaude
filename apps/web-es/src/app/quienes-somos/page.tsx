import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage, siteCounts } from "@/lib/cms-pages-render";
import { getPortals } from "@/lib/cms-pages";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/seo";
import { getSocialLinks } from "@/lib/site-social";

/**
 * Quiénes somos (plan L1, 03/12/2026): quién está detrás del sitio. Empleo Salud es un portal de Quase (quase.pt),
 * marca de Truecode, Lda. Cifras calculadas con los datos del día. Con CMS_PAGES=1 el texto viene del CMS (quienes-somos.md).
 */
const DESCRIPTION = `${SITE_NAME} es un portal de Quase: vacantes y convocatorias del sector salud en México, recogidas de fuentes oficiales y de las páginas de empleo de cada entidad. Quiénes somos, cómo trabajamos y cómo contactarnos.`;

const FALLBACK_METADATA: Metadata = {
  title: "Quiénes somos",
  description: DESCRIPTION,
  alternates: { canonical: "/quienes-somos" },
  robots: { index: true, follow: true },
  openGraph: {
    title: `Quiénes somos | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/quienes-somos",
    type: "website",
    siteName: SITE_NAME,
    locale: "es_MX",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("quienes-somos", FALLBACK_METADATA);
}

// Cifras del día: la página se regenera cada hora (el prerender del build no tiene los datos, ver package-web-es.sh).
export const revalidate = 3600;

export default async function AboutPage() {
  const legal = getLegal();
  const owner = legal.owner;
  const parent = legal.parentBrand;
  const portals = getPortals();
  const counts = await siteCounts();
  const social = await getSocialLinks();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `Quiénes somos | ${SITE_NAME}`,
    url: `${SITE_URL}/quienes-somos`,
    inLanguage: "es-MX",
    about: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: absoluteUrl("/icon.svg"),
      email: owner.email,
      sameAs: social.filter((s) => s.url).map((s) => s.url),
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: owner.email, availableLanguage: "es-MX" },
      parentOrganization: {
        "@type": "Organization",
        name: parent.name,
        url: parent.url,
        legalName: parent.legalName,
        taxID: parent.taxId,
        address: { "@type": "PostalAddress", ...parent.address },
      },
    },
  };

  const cms = await renderCmsPage("quienes-somos", { jsonLd });
  if (cms) {
    return (
      <>
        <Header />
        <main className="page-container py-14">{cms}</main>
        <Footer />
      </>
    );
  }
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page mx-auto max-w-3xl">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
          <p className="section-kicker">Quiénes somos</p>
          <h1>Un portal de Quase</h1>
          <p>
            {SITE_NAME} reúne las vacantes y las convocatorias del sector salud en México: hospitales, grupos privados,
            asociaciones civiles e instituciones públicas. Forma parte de <a href={parent.url}>Quase</a>, un proyecto
            que reúne portales de empleo sanitario y educativo en México, España, Portugal, Brasil, Italia y Nigeria.
          </p>

          <h2>Nuestra misión</h2>
          <p>
            Ahorrar tiempo a quien busca empleo en el sector sanitario: reunir en un solo sitio las vacantes que andan
            dispersas por muchas webs, con filtros que tienen sentido para el área (profesión, estado, sector) y
            siempre con el enlace a la fuente original.
          </p>

          <h2>Hoy en {SITE_NAME}</h2>
          <ul>
            <li>
              <strong>{counts.jobs}</strong>
              {" vacantes y convocatorias activas"}
            </li>
            <li>
              <strong>{counts.sources}</strong>
              {" fuentes consultadas"}
            </li>
            <li>
              <strong>{counts.regions}</strong>
              {" estados con al menos una vacante"}
            </li>
          </ul>

          <h2>Qué hacemos y qué no hacemos</h2>
          <p>
            Buscamos los anuncios en las fuentes oficiales y en las páginas de empleo de cada entidad, respetando sus condiciones de uso, los hacemos fáciles de comparar (profesión, estado,
            sector) y retiramos los que ya han caducado. No escribimos los anuncios, no seleccionamos candidatos ni
            recibimos currículums: la solicitud se hace siempre en la web de la entidad, que es la referencia para
            requisitos y plazos. Más detalles en <Link href="/como-funciona">Cómo funciona</Link> y en{" "}
            <Link href="/como-recopilamos-las-ofertas">Cómo recopilamos las vacantes</Link>.
          </p>

          <h2>Los portales de Quase</h2>
          <ul>
            {portals.map((portal) => (
              <li key={portal.url}>
                {portal.area}, {portal.country}:{" "}
                {portal.url === SITE_URL ? <strong>{portal.name}</strong> : <a href={portal.url}>{portal.name}</a>}
              </li>
            ))}
          </ul>

          <h2>Quién está detrás</h2>
          <p>
            Quase es una marca de {owner.name} (NIF portugués {parent.taxId}), con sede en {owner.address}.
          </p>

          <h2>Contacto</h2>
          <p>
            Para corregir una vacante o cualquier consulta: <a href={`mailto:${owner.email}`}>{owner.email}</a>. La
            información legal está en <Link href="/aviso-legal">Aviso legal</Link> y{" "}
            <Link href="/privacidad">Aviso de privacidad</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
