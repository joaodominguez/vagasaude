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
    <p className="mt-3 text-xs leading-5 text-muted">
      {sources.length > 1 ? "Fontes" : "Fonte"}:{" "}
      {sources.map((source, index) => (
        <span key={source.url}>
          {index > 0 && "; "}
          <a href={source.url} className="underline" rel="noopener" target="_blank">
            {source.label}
          </a>
          {source.date && ` (publicado em ${formatDateBR(source.date)})`}
        </span>
      ))}
      . Verificado em {formatDateBR(SALARY_CHECKED_AT)}.
    </p>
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
