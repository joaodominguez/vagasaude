import Link from "@/components/site-link";

type Variant = "aside" | "inline";

/**
 * CTA curto para guias de candidatura — sem cards decorativos no hero.
 */
export function ArticlesGuideCta({
  variant = "aside",
  profession,
  sector,
}: {
  variant?: Variant;
  profession?: string;
  sector?: string;
}) {
  const isPublic =
    sector?.toLowerCase().includes("público") ||
    sector?.toLowerCase().includes("publico");
  const isNursing =
    profession?.toLowerCase().includes("enferm") ||
    profession?.toLowerCase().includes("auxiliar") ||
    profession?.toLowerCase().includes("técnico") ||
    profession?.toLowerCase().includes("tecnico");

  const primaryHref = isPublic
    ? "/noticias/ler-edital-concurso-saude"
    : isNursing
      ? "/noticias/cv-enfermagem-saude"
      : "/noticias/categoria/guias";
  const primaryLabel = isPublic
    ? "Como ler um edital de concurso"
    : isNursing
      ? "Currículo para enfermagem e saúde"
      : "Guias de candidatura";

  if (variant === "inline") {
    return (
      <p className="text-sm leading-6 text-muted">
        Antes de se candidatar:{" "}
        <Link href={primaryHref} className="font-bold text-primary hover:underline">
          {primaryLabel}
        </Link>
        {" · "}
        <Link href="/noticias/categoria/guias" className="font-semibold text-primary hover:underline">
          ver todos os guias
        </Link>
      </p>
    );
  }

  return (
    <div className="content-card p-5">
      <h2 className="font-extrabold">Antes de se candidatar</h2>
      <p className="mt-1.5 text-sm leading-6 text-muted">
        Currículo, carta, editais e alertas — guias curtos para emprego em
        saúde no Brasil.
      </p>
      <ul className="mt-3 space-y-2 text-sm">
        <li>
          <Link
            href={primaryHref}
            className="font-semibold text-primary hover:underline"
          >
            {primaryLabel}
          </Link>
        </li>
        <li>
          <Link
            href="/noticias/categoria/guias"
            className="font-semibold text-primary hover:underline"
          >
            Ver todos os guias
          </Link>
        </li>
      </ul>
    </div>
  );
}
