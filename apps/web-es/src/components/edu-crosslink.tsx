/**
 * Ligação contextual para o site de educação do mesmo dono (Empleo Educación).
 * Só para landings de profissão (página 1) com categoria equivalente na
 * educação; destinos: de momento la home de Empleo Educación (las landings MX se verificarán tras el lanzamiento).
 */
const EDU_LINKS: Record<string, { before: string; anchor: string; href: string }> = {
  "Psicología": {
    before: "Los psicólogos también tienen vacantes en centros educativos: ",
    anchor: "empleo de orientación y psicopedagogía en Empleo Educación",
    href: "https://empleoeducacion.com.mx/",
  },
  "Trabajo social": {
    before: "Trabajadores y educadores sociales también encuentran vacantes en el ámbito educativo: ",
    anchor: "empleo de orientación y psicopedagogía en Empleo Educación",
    href: "https://empleoeducacion.com.mx/",
  },
  "Técnico sanitario": {
    before: "Logopedas y especialistas en audición y lenguaje también se buscan en centros educativos: ",
    anchor: "empleo en educación especial en Empleo Educación",
    href: "https://empleoeducacion.com.mx/",
  },
  "Formación": {
    before: "Los formadores también tienen vacantes en educación: ",
    anchor: "empleo de formador en Empleo Educación",
    href: "https://empleoeducacion.com.mx/",
  },
  "Administrativo": {
    before: "También hay vacantes administrativas en centros educativos: ",
    anchor: "empleo de dirección y administración educativa en Empleo Educación",
    href: "https://empleoeducacion.com.mx/",
  },
};

export function EduCrosslink({ profession }: { profession?: string | null }) {
  const entry = profession ? EDU_LINKS[profession] : undefined;
  if (!entry) return null;
  return (
    <p className="content-card p-5 text-sm leading-6 text-muted">
      {entry.before}
      <a href={entry.href} className="font-semibold text-primary hover:underline">
        {entry.anchor}
      </a>
      .
    </p>
  );
}
