import Link from "@/components/site-link";
import { SalaryOfficialTables } from "@/components/salary-official-tables";
import type { LocalRef } from "@/lib/local-landings";
import {
  buildFaqJsonLd,
  buildLocalFaq,
  faqAnswerText,
  localSalaryView,
  salarySentence,
  type LocalCopy,
} from "@/lib/local-copy";
import { OFFICIAL_TABLES } from "@/lib/salary-tables";
import { roleFromSlug } from "@/lib/salary-observatory";

/**
 * Bloco editorial das landings reforçadas (E14a): salário (mediana do observatório + referências
 * oficiais com fonte) e FAQ visível, com o JSON-LD FAQPage das mesmas respostas.
 */
export async function LocalEditorial({ local, copy }: { local: LocalRef; copy: LocalCopy }) {
  const salary = await localSalaryView(local, copy);
  const faq = buildLocalFaq(local, copy, salary);
  const tables = copy.roleSlug ? (OFFICIAL_TABLES[copy.roleSlug] ?? []) : [];
  const role = copy.roleSlug ? roleFromSlug(copy.roleSlug) : null;
  const heading = `Salário de ${role?.label ?? copy.label.toLowerCase()} ${copy.prep} ${local.city.name}`;

  return (
    <>
      {(salary || tables.length > 0) && (
        <section className="border-t border-border" aria-labelledby="e14a-salario">
          <div className="page-container space-y-4 py-10">
            <h2 id="e14a-salario" className="text-xl font-extrabold">
              {heading}
            </h2>
            {salary && (
              <div className="content-card max-w-3xl p-5">
                <p className="text-sm leading-7">{salarySentence(copy, salary)}</p>
                <p className="mt-3 text-sm">
                  <Link href={salary.path} prefetch={false} className="font-semibold text-primary hover:underline">
                    Ver a página de salário de {role?.label ?? copy.label.toLowerCase()}
                  </Link>
                </p>
                <p className="mt-2 text-xs text-muted">
                  Fonte: observatório de salários do VagaSaúde (remuneração anunciada pelos próprios empregadores).
                </p>
              </div>
            )}
            <SalaryOfficialTables tables={tables} heading="Referências oficiais" />
          </div>
        </section>
      )}

      {faq.length > 0 && (
        <section className="border-t border-border bg-surface" aria-labelledby="e14a-faq">
          <div className="page-container py-10">
            <h2 id="e14a-faq" className="text-xl font-extrabold">
              Perguntas frequentes
            </h2>
            <div className="mt-4 grid max-w-3xl gap-5">
              {faq.map((item) => (
                <div key={item.q}>
                  <h3 className="font-extrabold">{item.q}</h3>
                  <p className="mt-1.5 text-sm leading-7 text-muted">
                    {item.a}
                    {item.source && (
                      <>
                        {" Fonte: "}
                        <a href={item.source.url} className="underline" rel="noopener" target="_blank">
                          {item.source.label}
                        </a>
                        .
                      </>
                    )}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(buildFaqJsonLd(faq)) }}
          />
        </section>
      )}
    </>
  );
}

export { faqAnswerText };
