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
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas las ofertas de empleo sanitario de España en un solo sitio.
            Sencillo, actualizado y fácil de usar.
          </p>
          <div className="mt-5 flex justify-center sm:justify-start">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Rodapé (04/12): ≥ sm 3 colunas com título sempre abertas; telemóvel acordeão fechado (links no HTML).
            Cada versão só é visível no seu tamanho (a outra fica display:none, fora da árvore de acessibilidade). */}
        <nav aria-label="Pie de página" className="hidden gap-x-6 gap-y-8 text-sm sm:grid sm:grid-cols-3">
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
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/huelgas">
                  Huelgas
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
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Sobre VacantesSalud</p>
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
        <nav aria-label="Pie de página" className="border-t border-border text-sm sm:hidden">
          <details className="group border-b border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
              <span>Empleo</span>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className="space-y-0.5 pb-3 text-center">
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
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/huelgas">
                    Huelgas
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/bolsas-de-empleo">
                    Bolsas de empleo
                  </Link>
                </li>
            </ul>
          </details>
          <details className="group border-b border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
              <span>Sobre VacantesSalud</span>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className="space-y-0.5 pb-3 text-center">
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
          </details>
          <details className="group border-b border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
              <span>Legal</span>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className="space-y-0.5 pb-3 text-center">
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
          </details>
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-col items-center gap-2 py-4 text-center text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:text-left">
          <p>
            © {new Date().getFullYear()} VacantesSalud. Las solicitudes se hacen
            en las webs de las entidades.
          </p>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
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
            <a className="hover:text-primary" href="https://medjobs.ng/" hrefLang="en-NG">
              Nigeria
            </a>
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
