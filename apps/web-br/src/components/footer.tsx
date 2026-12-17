import Link from "@/components/site-link";
import { CookieSettingsButton } from "./cookie-settings-button";
import { getSocialLinks } from "@/lib/site-social";
import { Logo } from "./logo";
import { SocialLinks } from "./social-links";

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-10 py-10 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:gap-16">
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas as vagas de saúde no Brasil em um só site. Simples,
            atualizado e fácil de usar.
          </p>
          <div className="mt-5 flex justify-center sm:justify-start">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Rodapé (04/12): ≥ sm 3 colunas com título sempre abertas; telemóvel acordeão fechado (links no HTML).
            Cada versão só é visível no seu tamanho (a outra fica display:none, fora da árvore de acessibilidade). */}
        <nav aria-label="Rodapé" className="hidden gap-x-6 gap-y-8 text-sm sm:grid sm:grid-cols-3">
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Vagas</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/empresas">
                  Empresas
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/dados/empresas-que-mais-contratam">
                  Quem mais contrata
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/dados">
                  Dados
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/greves">
                  Greves
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Sobre a VagaSaúde</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/sobre-nos">
                  Sobre nós
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/como-recolhemos-as-vagas">
                  Como recolhemos as vagas
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/contato">
                  Contato
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Legal</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/privacidade">
                  Privacidade
                </Link>
              </li>
              <li>
                <CookieSettingsButton className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary text-left" />
              </li>
            </ul>
          </div>
        </nav>
        <nav aria-label="Rodapé" className="border-t border-border text-sm sm:hidden">
          <details className="group border-b border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
              <span>Vagas</span>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className="space-y-0.5 pb-3 text-center">
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/empresas">
                    Empresas
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/dados/empresas-que-mais-contratam">
                    Quem mais contrata
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/dados">
                    Dados
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/greves">
                    Greves
                  </Link>
                </li>
            </ul>
          </details>
          <details className="group border-b border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
              <span>Sobre a VagaSaúde</span>
              <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className="space-y-0.5 pb-3 text-center">
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/sobre-nos">
                    Sobre nós
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/como-recolhemos-as-vagas">
                    Como recolhemos as vagas
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/contato">
                    Contato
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
                  <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/privacidade">
                    Privacidade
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
            © {new Date().getFullYear()} VagaSaúde. As candidaturas são feitas
            nos sites das entidades.
          </p>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            <span>Também em</span>
            <a className="hover:text-primary" href="https://vagasaude.pt/" hrefLang="pt-PT">
              Portugal
            </a>
            <a className="hover:text-primary" href="https://vacantessalud.es/" hrefLang="es">
              Espanha
            </a>
            <a className="hover:text-primary" href="https://offertesanita.it/" hrefLang="it">
              Itália
            </a>
            <a className="hover:text-primary" href="https://medjobs.ng/" hrefLang="en-NG">
              Nigéria
            </a>
          </p>
          <p className="flex basis-full flex-wrap justify-center gap-x-2 gap-y-1 sm:justify-start">
            <span>
              Um portal da{" "}
              <a className="hover:text-primary" href="https://quase.pt/">
                Quase
              </a>
              .
            </span>
            <span>Outros projetos:</span>
            <span>
              Vagas na educação:{" "}
              <a className="hover:text-primary" href="https://vagaeducacao.com.br/">
                VagaEducação
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
