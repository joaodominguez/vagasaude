import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SocialLinks } from "./social-links";

// Mismo pie que los demás portales (vacantessalud.es, 04/12): 3 columnas con título
// (Empleo · Sobre <marca> · Legal) y, en la franja inferior, «También en» con los otros países.
const LINK = "inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary";

type FooterLink = { href: string; label: string };
const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Empleo",
    links: [
      { href: "/convocatorias", label: "Convocatorias" },
      { href: "/empresas", label: "Empresas" },
      { href: "/datos", label: "Datos" },
      { href: "/salarios", label: "Salarios" },
      { href: "/huelgas", label: "Paros y huelgas" },
      { href: "/alertas", label: "Crear alerta" },
    ],
  },
  {
    title: "Sobre Empleo Salud",
    links: [
      { href: "/quienes-somos", label: "Quiénes somos" },
      { href: "/como-funciona", label: "Cómo funciona" },
      { href: "/como-recopilamos-las-ofertas", label: "Cómo recopilamos las vacantes" },
      { href: "/noticias", label: "Noticias y guías" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacidad", label: "Aviso de privacidad" },
      { href: "/aviso-legal", label: "Términos y condiciones" },
      { href: "/cookies", label: "Cookies" },
    ],
  },
];

// Portales de salud de la red en otros países.
const OTHER_MARKETS: { href: string; label: string; hrefLang: string }[] = [
  { href: "https://vacantessalud.es/", label: "España", hrefLang: "es-ES" },
  { href: "https://vagasaude.pt/", label: "Portugal", hrefLang: "pt-PT" },
  { href: "https://vagasaude.com.br/", label: "Brasil", hrefLang: "pt-BR" },
  { href: "https://offertesanita.it/", label: "Italia", hrefLang: "it" },
  { href: "https://medjobs.ng/", label: "Nigeria", hrefLang: "en-NG" },
];

function Chevron() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ColumnLinks({ column }: { column: (typeof COLUMNS)[number] }) {
  return (
    <>
      {column.links.map((link) => (
        <li key={link.href}>
          <Link className={LINK} href={link.href}>
            {link.label}
          </Link>
        </li>
      ))}
      {column.title === "Legal" ? (
        <li>
          <CookieSettingsButton className={`${LINK} text-left`} />
        </li>
      ) : null}
    </>
  );
}

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-10 py-10 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:gap-16">
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas las vacantes de salud de México en un solo sitio.
            Sencillo, actualizado y fácil de usar.
          </p>
          <div className="mt-5 flex justify-center sm:justify-start">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* ≥ sm: 3 columnas con título siempre abiertas; móvil: acordeón cerrado (enlaces en el HTML). */}
        <nav aria-label="Pie de página" className="hidden gap-x-6 gap-y-8 text-sm sm:grid sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">{column.title}</p>
              <ul className="mt-3 space-y-0.5">
                <ColumnLinks column={column} />
              </ul>
            </div>
          ))}
        </nav>
        <nav aria-label="Pie de página" className="border-t border-border text-sm sm:hidden">
          {COLUMNS.map((column) => (
            <details key={column.title} className="group border-b border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
                <span>{column.title}</span>
                <Chevron />
              </summary>
              <ul className="space-y-0.5 pb-3 text-center">
                <ColumnLinks column={column} />
              </ul>
            </details>
          ))}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-col items-center gap-2 py-4 text-center text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:text-left">
          <p>
            © {new Date().getFullYear()} Empleo Salud. Las solicitudes se hacen
            en los sitios de las instituciones y empresas.
          </p>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            <span>También en</span>
            {OTHER_MARKETS.map((m) => (
              <a key={m.href} className="hover:text-primary" href={m.href} hrefLang={m.hrefLang}>
                {m.label}
              </a>
            ))}
          </p>
          <p className="flex basis-full flex-wrap justify-center gap-x-2 gap-y-1 sm:justify-start">
            <span>
              Un portal de{" "}
              <a className="hover:text-primary" href="https://quase.pt/">
                Quase
              </a>
              .
            </span>
            <span>Otros proyectos:</span>
            <span>
              Empleo en educación:{" "}
              <a className="hover:text-primary" href="https://empleoeducacion.com.mx/">
                Empleo Educación
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
