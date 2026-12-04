import Link from "@/components/site-link";
import { CookieSettingsButton } from "./cookie-settings-button";
import { getSocialLinks } from "@/lib/site-social";
import { Logo } from "./logo";
import { SocialLinks } from "./social-links";

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-8 py-10 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Todas as vagas de saúde no Brasil em um só site. Simples,
            atualizado e fácil de usar.
          </p>
        </div>
        <div className="flex flex-col gap-4 sm:items-end">
          <SocialLinks links={socialLinks} />
          <nav className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted">
            <Link className="hover:text-primary" href="/empresas">
              Empresas
            </Link>
            <Link className="hover:text-primary" href="/dados/empresas-que-mais-contratam">
              Quem mais contrata
            </Link>
            <Link className="hover:text-primary" href="/dados">
              Dados
            </Link>
            <Link className="hover:text-primary" href="/sobre-nos">
              Sobre nós
            </Link>
            <Link className="hover:text-primary" href="/como-recolhemos-as-vagas">
              Como recolhemos as vagas
            </Link>
            <Link className="hover:text-primary" href="/contato">
              Contato
            </Link>
            <Link className="hover:text-primary" href="/privacidade">
              Privacidade
            </Link>
            <CookieSettingsButton className="hover:text-primary" />
          </nav>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-xs text-muted">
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
