import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SocialLinks } from "./social-links";

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-10 py-10 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:gap-16">
        <div>
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas las ofertas de empleo sanitario de España en un solo sitio.
            Sencillo, actualizado y fácil de usar.
          </p>
          <div className="mt-5">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Rodapé em 3 colunas com título (04/12): Vagas · Sobre nós · Legal; 2 colunas no telemóvel. */}
        <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-6 gap-y-8 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Empleo</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/empresas">
                  Empresas
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/datos">
                  Datos
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/salarios">
                  Salarios
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/bolsas-de-empleo">
                  Bolsas de empleo
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Quiénes somos</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/quienes-somos">
                  Quiénes somos
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/como-recopilamos-las-ofertas">
                  Cómo recopilamos las ofertas
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Legal</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/privacidad">
                  Privacidad
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/aviso-legal">
                  Aviso legal
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/cookies">
                  Cookies
                </Link>
              </li>
              <li>
                <CookieSettingsButton className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary text-left" />
              </li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-col gap-2 py-4 text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6">
          <p>
            © {new Date().getFullYear()} VacantesSalud. Las solicitudes se hacen
            en las webs de las entidades.
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span>También en</span>
            <a className="hover:text-primary" href="https://vagasaude.pt/">
              Portugal
            </a>
            <a className="hover:text-primary" href="https://vagasaude.com.br/">
              Brasil
            </a>
            <a className="hover:text-primary" href="https://offertesanita.it/" hrefLang="it">
              Italia
            </a>
          </p>
          <p className="flex basis-full flex-wrap gap-x-2 gap-y-1">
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
              <a className="hover:text-primary" href="https://vacanteseducacion.es/">
                VacantesEducación
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
