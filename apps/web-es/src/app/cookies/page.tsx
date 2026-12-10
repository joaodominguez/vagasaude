import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Política de cookies de ${SITE_NAME}: qué cookies y almacenamiento local usamos, para qué, cuánto duran y cómo cambiar tu consentimiento.`;

const FALLBACK_METADATA: Metadata = {
  title: "Política de cookies",
  description: DESCRIPTION,
  alternates: { canonical: "/cookies" },
  openGraph: {
    title: `Política de cookies | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/cookies",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("cookies", FALLBACK_METADATA);
}

export default async function CookiesPage() {
  const cms = await renderCmsPage("cookies");
  if (cms) {
    return (
      <>
        <Header />
        <main className="page-container py-14">{cms}</main>
        <Footer />
      </>
    );
  }
  const legal = getLegal();
  const LEGAL_LAST_UPDATED = legal.lastUpdated;
  const LEGAL_OWNER = legal.owner;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Transparencia</p>
          <h1>Política de cookies</h1>
          <p>Última actualización: {LEGAL_LAST_UPDATED}.</p>

          <h2>1. ¿Qué son las cookies?</h2>
          <p>
            Las cookies son pequeños archivos que un sitio web guarda en tu
            dispositivo. Esta política también cubre tecnologías equivalentes,
            como el almacenamiento local del navegador (localStorage). Solo
            instalamos cookies analíticas si las aceptas (consentimiento previo,
            opt-in), y puedes cambiar tu elección en cualquier momento desde
            «Configurar cookies» en el pie de página. No usamos cookies de
            publicidad.
          </p>

          <h2>2. Responsable</h2>
          <p>
            {LEGAL_OWNER.name} (NIF {LEGAL_OWNER.taxId}), marca {SITE_NAME}, de Quase (quase.pt), contacto{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
            Consulta el <Link href="/aviso-legal">aviso legal</Link> y la{" "}
            <Link href="/privacidad">política de privacidad</Link>.
          </p>

          <h2>3. Cookies técnicas necesarias (sin consentimiento)</h2>
          <p>
            Imprescindibles para el funcionamiento del Sitio o para recordar tus
            preferencias. No se usan para publicidad ni analítica.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Tipo</th>
                  <th>Finalidad</th>
                  <th>Duración</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>vs_consent</td>
                  <td>Cookie propia</td>
                  <td>
                    Guarda tu elección sobre cookies (aceptar o rechazar,
                    versión y fecha) para no volver a preguntarte.
                  </td>
                  <td>13 meses (395 días)</td>
                </tr>
                <tr>
                  <td>vacantessalud-theme</td>
                  <td>localStorage propio</td>
                  <td>Recuerda el tema claro/oscuro elegido.</td>
                  <td>Hasta que lo borres</td>
                </tr>
                <tr>
                  <td>Favoritos</td>
                  <td>localStorage propio</td>
                  <td>
                    Guarda en tu navegador las ofertas que marcas como favoritas.
                    No se envían a nuestros servidores.
                  </td>
                  <td>Hasta que lo borres</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            El área de administración (solo para el titular) usa autenticación
            HTTP básica del navegador y no instala cookies de sesión para los
            visitantes.
          </p>

          <p>
            Además, medimos el uso del Sitio con estadísticas propias anónimas y
            agregadas que no usan cookies ni almacenan nada en tu dispositivo.
            No se guardan direcciones IP y los datos se usan únicamente para
            mejorar el servicio, por lo que no requieren consentimiento.
          </p>

          <h2>4. Cookies analíticas (solo con tu consentimiento)</h2>
          <p>
            Nos permiten medir el uso del Sitio y mejorarlo. Solo se instalan
            si pulsas «Aceptar» en el banner de cookies. Si pulsas «Rechazar»
            (o no eliges nada), ni Google Analytics ni Microsoft Clarity
            instalan ninguna cookie en tu dispositivo. No usamos cookies publicitarias.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Proveedor</th>
                  <th>Finalidad</th>
                  <th>Duración</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>_ga</td>
                  <td>Google Analytics 4 (Google Ireland Ltd.)</td>
                  <td>Distingue usuarios de forma pseudónima para estadísticas.</td>
                  <td>2 años</td>
                </tr>
                <tr>
                  <td>_ga_&lt;ID&gt;</td>
                  <td>Google Analytics 4</td>
                  <td>Mantiene el estado de la sesión.</td>
                  <td>2 años</td>
                </tr>
                <tr>
                  <td>_clck</td>
                  <td>Microsoft Clarity (Microsoft Ireland Operations Limited)</td>
                  <td>Distingue usuarios de forma pseudónima entre visitas.</td>
                  <td>1 año</td>
                </tr>
                <tr>
                  <td>_clsk</td>
                  <td>Microsoft Clarity (Microsoft Ireland Operations Limited)</td>
                  <td>Agrupa las páginas vistas en la misma sesión.</td>
                  <td>1 día</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Usamos también Microsoft Clarity para ver de forma anónima cómo se
            usan las páginas (clics, desplazamiento y movimientos) y mejorar el
            Sitio; todo el texto se oculta antes del envío. Como Google
            Analytics, solo se carga si pulsas «Aceptar»; si retiras el
            consentimiento, deja de cargarse y eliminamos sus cookies.
          </p>
          <p>
            Las duraciones son las indicadas por el proveedor y pueden cambiar.
            No hay ninguna cookie de publicidad ni de personalización de
            anuncios: ad_storage, ad_user_data y ad_personalization quedan
            siempre denegados.
          </p>
          <p>
            <strong>Google Consent Mode v2.</strong> El Sitio declara
            todos los permisos denegados por defecto (analytics_storage,
            ad_storage, ad_user_data y ad_personalization), pero no carga
            ningún script de Google antes de que aceptes (ni si rechazas): tu
            navegador no contacta con Google y este no recibe tu dirección IP
            ni otros datos técnicos. Solo al pulsar «Aceptar» se carga la
            etiqueta, se concede analytics_storage y se instalan las cookies
            de la tabla. Si lo retiras, se vuelve a denegar y la etiqueta no se
            carga en las páginas siguientes.
          </p>

          <h2>5. Terceros y transferencias internacionales</h2>
          <p>
            Google Ireland Ltd. y Google LLC (Google Analytics y Google Tag
            Manager) pueden tratar datos en Estados Unidos u otros países fuera
            del Espacio Económico Europeo. Dichas transferencias se amparan en
            la decisión de adecuación del Marco de Privacidad de Datos UE-EE.
            UU. (si el proveedor está certificado) y/o en cláusulas
            contractuales tipo de la Comisión Europea. Solo se producen con
            datos de analítica si aceptas las cookies analíticas. Más
            información en la política de privacidad de{" "}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google
            </a>
            {" "}y de{" "}
            <a
              href="https://privacy.microsoft.com/privacystatement"
              target="_blank"
              rel="noopener noreferrer"
            >
              Microsoft
            </a>{" "}
            (Microsoft Ireland Operations Limited y Microsoft Corporation, para
            Microsoft Clarity, con las mismas garantías). Otros terceros que
            tratan datos técnicos (Cloudflare como CDN y netcup como
            alojamiento) se describen en la{" "}
            <Link href="/privacidad">política de privacidad</Link>; no instalan
            cookies de seguimiento en tu dispositivo.
          </p>

          <h2>6. Cómo aceptar, rechazar o retirar el consentimiento</h2>
          <p>
            Puedes cambiar de idea en cualquier momento:{" "}
            <CookieSettingsButton className="link-button" /> (también en el pie
            de cada página). Si rechazas o retiras el consentimiento, dejamos
            de enviar eventos a Google Analytics y Microsoft Clarity y eliminamos sus cookies; tu
            elección se guarda durante 13 meses y después volveremos a
            preguntarte.
          </p>
          <p>
            Además, puedes bloquear o eliminar cookies desde la configuración de
            tu navegador (Chrome, Firefox, Safari, Edge), teniendo en cuenta que
            algunas funciones del Sitio podrían dejar de funcionar.
          </p>

          <h2>7. Más información</h2>
          <p>
            Guía de la AEPD sobre cookies:{" "}
            <a
              href="https://www.aepd.es/guias/guia-cookies.pdf"
              target="_blank"
              rel="noopener noreferrer"
            >
              aepd.es
            </a>
            . Si tienes dudas, escríbenos a{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
