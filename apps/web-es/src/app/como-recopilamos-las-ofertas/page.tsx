import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { sourceGroups, type SourceGroup } from "@/lib/methodology";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { JOB_SOURCES } from "@/lib/sources";

/**
 * L2 (04/12, OK do utilizador «avança com o L2»): «Cómo recopilamos las ofertas» — metodologia (fontes reais de hoje, frequência, o que
 * fazemos, correções). Sinal de confiança para o Google depois do core update de novembro. Texto do CMS (com
 * {{sources_list}} fornecido aqui); sem a página no CMS vale o JSX abaixo, com o mesmo conteúdo.
 */
const PATH = "/como-recopilamos-las-ofertas";
const UPDATED = "2026-12-04";
const DESCRIPTION = `De dónde vienen las ofertas de ${SITE_NAME}: los boletines oficiales, servicios de salud, colegios y empresas que consultamos cada día, cada cuánto actualizamos y cómo retiramos las ofertas cerradas o repetidas.`;

const FALLBACK_METADATA: Metadata = {
  title: "Cómo recopilamos las ofertas",
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: `Cómo recopilamos las ofertas | ${SITE_NAME}`, description: DESCRIPTION, url: PATH, type: "website" },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("como-recopilamos-las-ofertas", FALLBACK_METADATA);
}

// Números do dia: regenera de hora a hora.
export const revalidate = 3600;

const nf = new Intl.NumberFormat("es-ES");

function SourcesList({ groups }: { groups: SourceGroup[] }) {
  return (
    <>
      {groups.map((group) => (
        <section key={group.kind}>
          <h3>
            {group.label} ({nf.format(group.total)} {group.total === 1 ? "oferta" : "ofertas"})
          </h3>
          <ul className="list-disc space-y-1 pl-5">
            {group.items.map((item) => (
              <li key={item.id}>
                <a href={item.url} rel="nofollow">
                  {item.name}
                </a>
                : {nf.format(item.count)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export default async function MethodologyPage() {
  const legal = getLegal();
  const jobs = await getJobs();
  const groups = sourceGroups(jobs, JOB_SOURCES);
  const activeSources = groups.reduce((sum, g) => sum + g.items.length, 0);
  const list = <SourcesList groups={groups} />;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Cómo recopilamos las ofertas | ${SITE_NAME}`,
    url: `${SITE_URL}${PATH}`,
    inLanguage: "es-ES",
    description: DESCRIPTION,
    dateModified: UPDATED,
    about: { "@id": `${SITE_URL}/#organization` },
  };

  const cms = await renderCmsPage("como-recopilamos-las-ofertas", { jsonLd, components: { sources_list: list } });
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
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
          <p className="section-kicker">Metodología</p>
          <h1>Cómo recopilamos las ofertas</h1>
          <p>
            {SITE_NAME} no publica anuncios propios: reúne las ofertas de empleo sanitario que publican hospitales,
            clínicas, residencias, colegios profesionales y boletines oficiales, y las junta en un solo sitio, con
            filtros por profesión y provincia. Hoy hay <strong>{nf.format(jobs.length)}</strong> ofertas activas de{" "}
            <strong>{nf.format(activeSources)}</strong> fuentes.
          </p>

          <h2>De dónde vienen las ofertas</h2>
          <p>Las fuentes con al menos una oferta activa hoy, con el número de ofertas de cada una:</p>
          {list}

          <h2>Cada cuánto actualizamos</h2>
          <p>
            Consultamos todas las fuentes cuatro veces al día, cada seis horas. Las ofertas nuevas entran enseguida en
            los listados y en las alertas por email; las que la fuente retira o cuyo plazo termina salen de los
            listados.
          </p>

          <h2>Qué hacemos con los anuncios</h2>
          <ul>
            <li>
              <strong>Un anuncio, una página:</strong> cuando la misma oferta aparece en más de una fuente, mostramos
              una sola página.
            </li>
            <li>
              <strong>Plazos:</strong> cuando el plazo termina o la fuente retira el anuncio, la oferta sale de los
              listados. Siete días después, la página de la oferta cerrada responde «410» para que Google la retire de
              los resultados (sigue mostrando ofertas parecidas a quien llegue por un enlace antiguo).
            </li>
            <li>
              <strong>Sueldo solo si el anuncio lo indica:</strong> en las ofertas no estimamos ni inventamos sueldos;
              las tablas de <Link href="/salarios">salarios</Link> salen de las fuentes oficiales que citamos.
            </li>
            <li>
              <strong>Solo lo útil:</strong> no proponemos a los buscadores las páginas con muy pocas ofertas, para no
              repetir contenido que ya existe en otros sitios.
            </li>
          </ul>

          <h2>No somos el empleador</h2>
          <p>
            No seleccionamos candidatos ni recibimos currículos. La candidatura se hace siempre en la web de la empresa o
            del organismo, que es la referencia para requisitos y plazos. Más detalles en{" "}
            <Link href="/como-funciona">Cómo funciona</Link> y en <Link href="/quienes-somos">Quiénes somos</Link>.
          </p>

          <h2>Correcciones y retiradas</h2>
          <p>
            ¿Has encontrado un error en una oferta, o eres la entidad que la publicó y quieres que la retiremos?
            Escribe a <a href={`mailto:${legal.owner.email}`}>{legal.owner.email}</a> con el enlace de la página de la
            oferta.
          </p>
          <p className="text-sm text-muted">Última actualización: 4 de diciembre de 2026.</p>
        </article>
      </main>
      <Footer />
    </>
  );
}
