import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getPrivateSalaryData, SALARY_MIN_SAMPLE } from "@/lib/salary-observatory";
import { CAREERS, careerEntry, careerRange, formatMxnRound, SALARY_YEAR } from "@/lib/salary-tables";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const title = `Salarios en salud en México en ${SALARY_YEAR}: tabulador del IMSS`;
const description =
  "Cuánto ganan enfermeras y médicos en el IMSS: sueldos tabulares en MXN, sin prestaciones, con la actualización del 2,9 % de octubre de 2026, fuentes y fechas.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/salarios" },
  openGraph: { title, description, url: "/salarios", type: "website", siteName: SITE_NAME, locale: "es_MX" },
};

export default async function SalariesIndexPage() {
  const rows = await Promise.all(
    CAREERS.map(async (career) => ({
      career,
      entry: careerEntry(career),
      range: careerRange(career),
      privateData: await getPrivateSalaryData(career),
    })),
  );

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Salarios" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Salarios en salud en México en {SALARY_YEAR}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Tabulador del IMSS en pesos mexicanos (MXN) y los sueldos anunciados en las vacantes que agregamos. Son
              sueldos tabulares mensuales, sin prestaciones: la compensación total es mayor.
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <section className="content-card overflow-x-auto p-5">
            <h2 className="text-lg font-extrabold">Por profesión</h2>
            <table className="mt-4 w-full min-w-[34rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="pb-2 font-extrabold">Profesión</th>
                  <th className="pb-2 pl-3 text-right font-extrabold">Desde (tabular)</th>
                  <th className="whitespace-nowrap pb-2 pl-3 text-right font-extrabold">Tabulador IMSS</th>
                  <th className="pb-2 pl-3 text-right font-extrabold">Vacantes (mediana)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ career, entry, range, privateData }) => (
                  <tr key={career.slug} className="border-t border-border">
                    <td className="py-2.5 pr-3">
                      <Link href={`/salarios/${career.slug}`} className="font-semibold text-primary hover:underline">
                        {career.label.charAt(0).toUpperCase() + career.label.slice(1)}
                      </Link>
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold">{formatMxnRound(entry.monthlyEquivalent)}</td>
                    <td className="whitespace-nowrap py-2.5 pl-3 text-right text-muted">
                      {formatMxnRound(range.min)} – {formatMxnRound(range.max)}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-muted">
                      {privateData ? `${formatMxnRound(privateData.median)} (${privateData.count})` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <p className="text-sm leading-6 text-muted">
            Metodología: solo publicamos cifras con fuente (N+ 13/10/2026 y Expansión 14/10/2026) y marcamos como
            estimación lo que calculamos nosotros (tabulador anterior × 1,029). No incluimos prestaciones, ISR ni cuotas
            obreras porque no tenemos una tabla verificada. Los sueldos de las vacantes son importes mensuales anunciados
            en los últimos 6 meses, con al menos {SALARY_MIN_SAMPLE} vacantes por profesión; no incluimos importes por
            hora, rangos muy amplios ni prácticas. Pendiente: tabuladores de IMSS-Bienestar, ISSSTE y la SSA (sin fuente
            oficial localizada).
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
