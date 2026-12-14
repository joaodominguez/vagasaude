import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SocialLinks } from "./social-links";

const LINK = "inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary";

type FooterLink = { href: string; label: string; external?: boolean };
const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Buscar",
    links: [
      { href: "/empleo", label: "Vacantes" },
      { href: "/empleo/hoy", label: "Vacantes de hoy" },
      { href: "/convocatorias", label: "Convocatorias" },
      { href: "/salarios", label: "Salarios" },
      { href: "/empresas", label: "Empresas" },
      { href: "/alertas", label: "Crear alerta" },
    ],
  },
  {
    title: "Información",
    links: [
      { href: "/noticias", label: "Noticias y guías" },
      { href: "/datos", label: "Datos del mercado" },
      { href: "/como-funciona", label: "Cómo funciona" },
      { href: "/como-recopilamos-las-ofertas", label: "Cómo recopilamos las vacantes" },
      { href: "/quienes-somos", label: "Quiénes somos" },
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
  {
    title: "Otros portales",
    links: [
      { href: "https://empleoeducacion.com.mx/", label: "Empleo Educación (México)", external: true },
      { href: "https://vagasaude.pt/", label: "VagaSaúde Portugal", external: true },
      { href: "https://vagasaude.com.br/", label: "VagaSaúde Brasil", external: true },
      { href: "https://vacantessalud.es/", label: "Vacantes Salud España", external: true },
      { href: "https://offertesanita.it/", label: "Offerte Sanità Italia", external: true },
    ],
  },
];

function FooterItem({ link }: { link: FooterLink }) {
  if (link.external) {
    return (
      <a className={LINK} href={link.href} rel="noopener">
        {link.label}
      </a>
    );
  }
  return (
    <Link className={LINK} href={link.href}>
      {link.label}
    </Link>
  );
}

function Chevron() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-10 py-10 lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)] lg:gap-14">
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
        {/* Pie: desde sm, 4 columnas con título siempre abiertas; en móvil, acordeón cerrado (los enlaces siguen en el HTML). */}
        <nav aria-label="Pie de página" className="hidden gap-x-6 gap-y-8 text-sm sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">{column.title}</p>
              <ul className="mt-3 space-y-0.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <FooterItem link={link} />
                  </li>
                ))}
                {column.title === "Legal" ? (
                  <li>
                    <CookieSettingsButton className={`${LINK} text-left`} />
                  </li>
                ) : null}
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
                {column.links.map((link) => (
                  <li key={link.href}>
                    <FooterItem link={link} />
                  </li>
                ))}
                {column.title === "Legal" ? (
                  <li>
                    <CookieSettingsButton className={`${LINK} text-left`} />
                  </li>
                ) : null}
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
          <p>
            Un portal de{" "}
            <a className="hover:text-primary" href="https://quase.pt/">
              Quase
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
