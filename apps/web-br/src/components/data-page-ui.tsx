import Link from "@/components/site-link";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

export const int = (value: number) => value.toLocaleString("pt-BR");
export const pct = (value: number, total: number) => {
  if (!total) return "0%";
  const share = value / total;
  return share.toLocaleString("pt-BR", {
    style: "percent",
    minimumFractionDigits: share > 0 && share < 0.1 ? 1 : 0,
    maximumFractionDigits: share > 0 && share < 0.1 ? 1 : 0,
  });
};
export const dateBR = (date: Date) => date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="content-card p-4">
      <p className="text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">{label}</p>
    </div>
  );
}

export function NameLink({ href, children }: { href: string | null; children: ReactNode }) {
  return href ? (
    <Link prefetch={false} href={href} className="font-semibold text-primary hover:underline">
      {children}
    </Link>
  ) : (
    <span className="font-semibold">{children}</span>
  );
}

export type Column = { header: string; align?: "left" | "right" };

/** Tabela simples com barra de proporção na primeira coluna. */
export function DataTable({
  heading,
  id,
  caption,
  columns,
  rows,
  level = 2,
}: {
  heading: string;
  id?: string;
  caption?: ReactNode;
  columns: Column[];
  rows: Array<{ key: string; cells: ReactNode[]; bar?: number }>;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section id={id} className="content-card scroll-mt-4 overflow-x-auto p-5">
      <Heading className={level === 2 ? "text-lg font-extrabold" : "text-base font-extrabold"}>{heading}</Heading>
      {caption && <p className="mt-1 text-sm leading-6 text-muted">{caption}</p>}
      <table className="mt-4 w-full min-w-[20rem] text-left text-sm">
        <thead className="text-xs uppercase tracking-wider text-muted">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.header}
                className={`pb-2 font-extrabold ${column.align === "right" ? "text-right" : ""} ${index > 0 ? "pl-3" : ""}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-border align-middle">
              {row.cells.map((cell, index) => (
                <td
                  key={index}
                  className={`py-2.5 ${index > 0 ? "pl-3" : "pr-3"} ${columns[index]?.align === "right" ? "text-right tabular-nums" : ""} ${index > 0 ? "text-muted" : ""}`}
                >
                  {cell}
                  {index === 0 && row.bar !== undefined && (
                    <div className="mt-1.5 h-1.5 w-full max-w-xs rounded-full bg-primary-soft" aria-hidden="true">
                      <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(row.bar * 100, 1.5)}%` }} />
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Methodology({ children, updated }: { children: ReactNode; updated: string }) {
  return (
    <section id="metodologia" className="scroll-mt-4 text-sm leading-7 text-muted">
      <h2 className="text-base font-extrabold">Metodologia</h2>
      <p className="mt-2">
        Fonte: anúncios públicos de vagas reunidos pelo {SITE_NAME} em sites de carreira de hospitais, redes de
        saúde, laboratórios, farmácias e plataformas de recrutamento. Contamos as vagas ativas em{" "}
        <strong>{updated}</strong>. Cada vaga conta uma vez (republicações são agrupadas); vagas encerradas ou
        sem atualização há mais de 7 dias, duplicadas e concursos públicos ficam de fora. Só mostramos um número
        quando ele se baseia em pelo menos 5 vagas.
      </p>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

export function CrossLinks({ links }: { links: Array<{ href: string; label: string; text: string }> }) {
  return (
    <section className="content-card p-5">
      <h2 className="text-lg font-extrabold">Continue explorando</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              prefetch={false}
              href={link.href}
              className="block rounded-xl border border-border bg-surface px-4 py-3 hover:border-primary"
            >
              <span className="font-semibold text-primary">{link.label}</span>
              <span className="mt-0.5 block text-sm leading-5 text-muted">{link.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DataPageShell({
  title,
  h1,
  intro,
  updated,
  jsonLd,
  children,
}: {
  title: string;
  h1: string;
  intro: ReactNode;
  updated: string;
  jsonLd: Record<string, unknown>;
  children: ReactNode;
}) {
  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Início", href: "/" },
                { label: "Dados", href: "/dados" },
                { label: title },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">{h1}</h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {intro} Dados de <strong>{updated}</strong>.
            </p>
          </div>
        </section>
        <div className="page-container space-y-6 py-10">{children}</div>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}

export function datasetLd(input: {
  path: string;
  name: string;
  description: string;
  generatedAt: Date;
  measured: string[];
  keywords: string[];
  items?: Array<{ name: string; url: string }>;
}) {
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: input.name,
    url: absoluteUrl(input.path),
    description: input.description,
    creator: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    inLanguage: "pt-BR",
    spatialCoverage: { "@type": "Place", name: "Brasil" },
    temporalCoverage: input.generatedAt.toISOString().slice(0, 10),
    dateModified: input.generatedAt.toISOString(),
    variableMeasured: input.measured,
    keywords: input.keywords,
  };
  if (!input.items?.length) return dataset;
  return {
    "@context": "https://schema.org",
    "@graph": [
      dataset,
      {
        "@type": "ItemList",
        name: input.name,
        itemListElement: input.items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          url: absoluteUrl(item.url),
        })),
      },
    ],
  };
}
