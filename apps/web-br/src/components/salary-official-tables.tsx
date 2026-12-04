import {
  formatBRL2,
  formatDateBR,
  SALARY_CHECKED_AT,
  type OfficialRow,
  type OfficialSource,
  type OfficialTable,
} from "@/lib/salary-tables";

/** L5 (04/12): fonte(s) oficial(is) da tabela com a data de publicação e a data da última verificação. */
function TableSources({ rows }: { rows: OfficialRow[] }) {
  const sources: OfficialSource[] = [...new Map(rows.map((row) => [row.source.url, row.source])).values()];
  return (
    <details className="group mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-primary">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          {sources.length > 1 ? "Fontes oficiais verificadas" : "Fonte oficial verificada"} em {formatDateBR(SALARY_CHECKED_AT)}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary underline-offset-2 group-hover:underline">
          Ver {sources.length > 1 ? `fontes (${sources.length})` : "fonte"}
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-primary transition-transform group-open:rotate-90">
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} className="underline" rel="noopener" target="_blank">
              {source.label}
            </a>
            {source.date && ` (publicado em ${formatDateBR(source.date)})`}
          </li>
        ))}
      </ul>
    </details>
  );
}

function SourceLink({ row }: { row: OfficialRow }) {
  return (
    <a href={row.source.url} className="underline" rel="noopener" target="_blank">
      {row.source.label}
    </a>
  );
}

/** Bloco "Tabelas e pisos oficiais": uma tabela por fonte, com URL e ano por linha. */
export function SalaryOfficialTables({ tables, heading = "Tabelas e pisos oficiais" }: { tables: OfficialTable[]; heading?: string }) {
  if (tables.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-extrabold">{heading}</h2>
      {tables.map((table) => (
        <div key={table.title} className="content-card overflow-x-auto p-5">
          <h3 className="font-extrabold">{table.title}</h3>
          <table className="mt-4 w-full min-w-[34rem] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="pb-2 font-extrabold">Cargo</th>
                <th className="pb-2 font-extrabold">Jornada</th>
                <th className="pb-2 text-right font-extrabold">Valor mensal</th>
                <th className="pb-2 pl-4 font-extrabold">Fonte</th>
                <th className="pb-2 pl-3 font-extrabold">Ano</th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.name + row.workload} className="border-t border-border align-top">
                  <td className="py-2.5 pr-3">{row.name}</td>
                  <td className="py-2.5 text-muted">{row.workload}</td>
                  <td className="py-2.5 text-right font-semibold">{formatBRL2(row.value)}</td>
                  <td className="py-2.5 pl-4 text-xs text-muted">
                    <SourceLink row={row} />
                  </td>
                  <td className="py-2.5 pl-3 text-muted">{row.year}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {table.note && <p className="mt-3 text-xs leading-5 text-muted">{table.note}</p>}
          <TableSources rows={table.rows} />
        </div>
      ))}
    </section>
  );
}
