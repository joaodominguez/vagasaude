import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { LegalOwnerList, LegalReviewNotice } from "@/components/legal-owner";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME } from "@/lib/seo";

const DESCRIPTION = `Aviso de privacidad de ${SITE_NAME}: responsable, finalidades, transferencias, plazos de conservación y derechos ARCO (LFPDPPP).`;

const FALLBACK_METADATA: Metadata = {
  title: "Aviso de privacidad",
  description: DESCRIPTION,
  alternates: { canonical: "/privacidad" },
  openGraph: {
    title: `Aviso de privacidad | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/privacidad",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("privacidad", FALLBACK_METADATA);
}

export default async function PrivacyPage() {
  const cms = await renderCmsPage("privacidad");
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
  const LOG_RETENTION = legal.logRetention;
  const UNCONFIRMED_RETENTION = legal.unconfirmedRetention;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Transparencia</p>
          <h1>Aviso de privacidad</h1>
          <LegalReviewNotice />
          <p>
            Última actualización: {LEGAL_LAST_UPDATED}. Este aviso de privacidad integral se rige por la Ley Federal de
            Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) y su normativa de desarrollo.
          </p>

          <h2>1. Identidad y domicilio del responsable</h2>
          <LegalOwnerList />
          <p>
            {SITE_NAME} es una marca de Quase (
            <a href="https://quase.pt" target="_blank" rel="noopener noreferrer">
              quase.pt
            </a>
            ), propiedad de {LEGAL_OWNER.name}, que es la responsable del tratamiento de tus datos personales.
          </p>
          <p>
            Para cualquier cuestión sobre tus datos escribe a{" "}
            <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>.
          </p>

          <h2>2. Datos personales que tratamos y para qué</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Finalidad</th>
                  <th>Datos</th>
                  <th>Tipo de finalidad</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    Alertas de empleo por correo: confirmar la suscripción y enviarte vacantes que coincidan con tus
                    filtros.
                  </td>
                  <td>
                    Correo electrónico, filtros elegidos (estado, profesión, sector), fechas de alta, confirmación y
                    baja, token de gestión.
                  </td>
                  <td>
                    Necesaria para el servicio que solicitas, con doble confirmación (confirmas por correo antes de
                    recibir alertas).
                  </td>
                </tr>
                <tr>
                  <td>
                    Analítica web (Google Analytics 4) y mapas de clics y grabaciones anónimas de navegación (Microsoft
                    Clarity): medir el uso del Sitio y mejorarlo.
                  </td>
                  <td>
                    Identificadores en cookies, páginas visitadas, interacciones, dispositivo y navegador, ubicación
                    aproximada; en Clarity, clics, desplazamiento y movimientos en la página, con todo el texto oculto
                    (incluido lo que escribas en formularios).
                  </td>
                  <td>
                    Secundaria: solo si la aceptas con «Aceptar» en el banner de cookies. Hasta entonces, ni Google
                    Analytics ni Microsoft Clarity instalan cookies. Puedes retirarla en cualquier momento desde
                    «Configurar cookies».
                  </td>
                </tr>
                <tr>
                  <td>Seguridad y funcionamiento del servidor: registros de acceso, prevención de abusos y fraude.</td>
                  <td>Dirección IP, fecha y hora, URL solicitada, agente de usuario.</td>
                  <td>Necesaria para operar y proteger el servicio.</td>
                </tr>
                <tr>
                  <td>Atender tus consultas y el ejercicio de tus derechos ARCO.</td>
                  <td>Correo y contenido del mensaje.</td>
                  <td>Necesaria para atender tu solicitud.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <strong>Datos sensibles:</strong> no recabamos datos personales sensibles (salud, origen étnico, creencias,
            etc.). No pidas ni incluyas datos de salud en los mensajes que nos envíes.
          </p>
          <p>
            <strong>Estadísticas propias:</strong> además de lo anterior, recopilamos estadísticas de uso anónimas y
            agregadas, sin cookies y sin almacenar nada en tu dispositivo. No se guardan direcciones IP. Se usan
            únicamente para mejorar el servicio.
          </p>
          <p>
            <strong>Favoritos y tema:</strong> se guardan solo en el almacenamiento local de tu navegador y no se envían
            a nuestros servidores. <strong>Candidaturas:</strong> se realizan en las webs de las entidades empleadoras;{" "}
            {SITE_NAME} no recibe ni almacena currículums. Al salir hacia esas webs, se aplican sus propios avisos de
            privacidad.
          </p>
          <p>
            No tomamos decisiones automatizadas con efectos jurídicos sobre ti ni elaboramos perfiles distintos del
            filtrado de vacantes que tú configuras. El servicio no está dirigido a menores de edad.
          </p>

          <h2>3. Transferencias y encargados</h2>
          <p>
            No vendemos tus datos. Solo los comunicamos a proveedores que los tratan por cuenta nuestra (encargados) o
            a terceros necesarios para prestar el servicio, y a las autoridades cuando la ley lo exija. Algunos de estos
            proveedores están fuera de México:
          </p>
          <ul>
            <li>
              <strong>netcup GmbH (Alemania):</strong> alojamiento del servidor donde se almacenan los datos de alertas
              y registros.
            </li>
            <li>
              <strong>Cloudflare, Inc. (Estados Unidos):</strong> red de distribución de contenidos (CDN) y seguridad
              del Sitio; por ella pasan las conexiones, por lo que trata tu dirección IP.
            </li>
            <li>
              <strong>Proveedor de envío de correo electrónico (Emailit):</strong> envío de correos transaccionales y de
              alertas. Los correos pueden medir aperturas y clics para mejorar el servicio.
            </li>
            <li>
              <strong>Google LLC (Google Analytics 4 y Google Tag Manager):</strong> analítica web, únicamente si aceptas
              las cookies analíticas. No usamos Google para publicidad.
            </li>
            <li>
              <strong>Microsoft Corporation (Microsoft Clarity):</strong> mapas de clics y grabaciones anónimas de
              navegación, únicamente si aceptas las cookies analíticas.
            </li>
          </ul>
          <p>
            Al suscribirte a las alertas o aceptar las cookies analíticas, consientes estas transferencias necesarias
            para el servicio. Más detalle en la <Link href="/cookies">política de cookies</Link>.
          </p>

          <h2>4. Plazos de conservación</h2>
          <ul>
            <li>
              <strong>Alertas:</strong> mientras mantengas la suscripción. Si te das de baja, conservamos el mínimo
              necesario (bloqueado) para no volver a escribirte y atender posibles reclamaciones; después se suprime. Las
              suscripciones sin confirmar se eliminan a los {UNCONFIRMED_RETENTION}.
            </li>
            <li>
              <strong>Analítica (solo con tu consentimiento):</strong> las cookies duran hasta 2 años o hasta que retires
              el consentimiento; los datos en Google Analytics se conservan según la retención configurada en la
              propiedad. <strong>Estadísticas propias:</strong> solo recuentos agregados, sin datos personales.
            </li>
            <li>
              <strong>Registros del servidor (con IP):</strong> {LOG_RETENTION}.
            </li>
            <li>
              <strong>Consultas:</strong> el tiempo necesario para atenderlas.
            </li>
          </ul>

          <h2>5. Derechos ARCO y revocación del consentimiento</h2>
          <p>
            Tienes derecho a <strong>acceder</strong> a tus datos personales y conocer cómo los tratamos,{" "}
            <strong>rectificarlos</strong> si son inexactos, <strong>cancelarlos</strong> (suprimirlos) y{" "}
            <strong>oponerte</strong> a su tratamiento para fines específicos (derechos ARCO), así como a limitar su uso
            o divulgación y a revocar tu consentimiento en cualquier momento (sin efectos retroactivos).
          </p>
          <p>
            Para ejercerlos, envía una solicitud a <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a> con:
            tu nombre y un medio para responderte, copia de un documento que acredite tu identidad (o la de tu
            representante), la descripción clara de los datos y del derecho que ejerces, y cualquier documento que
            facilite localizarlos. Te responderemos en un plazo máximo de veinte días hábiles desde que recibamos la
            solicitud completa, y la hacemos efectiva en los quince días hábiles siguientes si procede.
          </p>
          <ul>
            <li>Para darte de baja de las alertas, usa el enlace de cada correo o la página de gestión de alertas.</li>
            <li>
              Para aceptar, rechazar o retirar tu consentimiento de cookies analíticas, usa «Configurar cookies» en el
              pie de página.
            </li>
          </ul>

          <h2>6. Autoridad</h2>
          <p>
            Si consideras que tus derechos han sido vulnerados, puedes acudir a la Secretaría Anticorrupción y Buen
            Gobierno, autoridad competente en materia de protección de datos personales en posesión de los
            particulares:{" "}
            <a href="https://www.gob.mx/buengobierno" target="_blank" rel="noopener noreferrer">
              gob.mx/buengobierno
            </a>
            .
          </p>

          <h2>7. Seguridad</h2>
          <p>
            Aplicamos medidas de seguridad administrativas, técnicas y físicas razonables: conexiones cifradas (HTTPS),
            acceso restringido a los datos y a la zona de administración, y tokens únicos para gestionar las alertas.
          </p>

          <h2>8. Cambios a este aviso</h2>
          <p>
            Podemos actualizar este aviso para reflejar cambios legales o del servicio. Publicaremos aquí la versión
            vigente con su fecha.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
