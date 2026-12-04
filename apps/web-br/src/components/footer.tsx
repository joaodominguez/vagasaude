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
        <div>
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas as vagas de saúde no Brasil em um só site. Simples,
            atualizado e fácil de usar.
          </p>
          <div className="mt-5">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Rodapé em 3 colunas com título (04/12): Vagas · Sobre nós · Legal; 2 colunas no telemóvel. */}
        <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-6 gap-y-8 text-sm sm:grid-cols-3">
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
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Sobre nós</p>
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
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-col gap-2 py-4 text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6">
          <p>
            © {new Date().getFullYear()} VagaSaúde. As candidaturas são feitas
            nos sites das entidades.
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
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
          </p>
          <p className="flex basis-full flex-wrap gap-x-2 gap-y-1">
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
