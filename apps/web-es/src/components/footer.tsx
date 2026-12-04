import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SocialLinks } from "./social-links";

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-8 py-10 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas las ofertas de empleo sanitario de España en un solo sitio.
            Sencillo, actualizado y fácil de usar.
          </p>
        </div>
        <div className="flex flex-col gap-4 sm:items-end">
          <SocialLinks links={socialLinks} />
          <nav className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted">
            <Link className="hover:text-primary" href="/empresas">
              Empresas
            </Link>
            <Link className="hover:text-primary" href="/datos">
              Datos
            </Link>
            <Link className="hover:text-primary" href="/salarios">
              Salarios
            </Link>
            <Link className="hover:text-primary" href="/bolsas-de-empleo">
              Bolsas de empleo
            </Link>
            <Link className="hover:text-primary" href="/quienes-somos">
              Quiénes somos
            </Link>
            <Link className="hover:text-primary" href="/como-recopilamos-las-ofertas">
              Cómo recopilamos las ofertas
            </Link>
            <Link className="hover:text-primary" href="/privacidad">
              Privacidad
            </Link>
            <Link className="hover:text-primary" href="/aviso-legal">
              Aviso legal
            </Link>
            <Link className="hover:text-primary" href="/cookies">
              Cookies
            </Link>
            <CookieSettingsButton className="hover:text-primary" />
          </nav>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-xs text-muted">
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
