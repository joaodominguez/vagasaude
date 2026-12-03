import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SocialLinks } from "./social-links";

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-8 py-10 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:items-end lg:gap-12">
        <div>
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Le offerte di lavoro nella sanità in Italia in un unico posto.
            Semplice, aggiornato e facile da usare.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:items-end">
          <SocialLinks links={socialLinks} />
          <nav className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted lg:justify-end">
            <Link className="hover:text-primary" href="/concorsi/in-scadenza">
              Concorsi in scadenza
            </Link>
            <Link className="hover:text-primary" href="/concorsi/calendario">
              Calendario concorsi
            </Link>
            <Link className="hover:text-primary" href="/strumenti/calcolo-punteggio-concorso">
              Calcolo punteggio
            </Link>
            <Link className="hover:text-primary" href="/concorsi-infermieri-2026">
              Concorsi infermieri
            </Link>
            <Link className="hover:text-primary" href="/concorsi-oss-2026">
              Concorsi OSS
            </Link>
            <Link className="hover:text-primary" href="/zone-carenti">
              Zone carenti
            </Link>
            <Link className="hover:text-primary" href="/stipendi">
              Stipendi
            </Link>
            <Link className="hover:text-primary" href="/chi-siamo">
              Chi siamo
            </Link>
            <Link className="hover:text-primary" href="/come-raccogliamo-le-offerte">
              Come raccogliamo le offerte
            </Link>
            <Link className="hover:text-primary" href="/contatti">
              Contatti
            </Link>
            <Link className="hover:text-primary" href="/privacy">
              Privacy
            </Link>
            <Link className="hover:text-primary" href="/note-legali">
              Note legali
            </Link>
            <Link className="hover:text-primary" href="/cookie">
              Cookie
            </Link>
            <CookieSettingsButton className="hover:text-primary" />
          </nav>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-xs text-muted">
          <p>
            © {new Date().getFullYear()} Offerte Sanità. Le candidature si
            inviano sui siti degli enti e delle aziende.
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span>Anche in</span>
            <a className="hover:text-primary" href="https://vagasaude.pt/" hrefLang="pt-PT">
              Portogallo
            </a>
            <a className="hover:text-primary" href="https://vagasaude.com.br/" hrefLang="pt-BR">
              Brasile
            </a>
            <a className="hover:text-primary" href="https://vacantessalud.es/" hrefLang="es">
              Spagna
            </a>
          </p>
          <p className="flex basis-full flex-wrap gap-x-2 gap-y-1">
            <span>
              Un portale di{" "}
              <a className="hover:text-primary" href="https://quase.pt/">
                Quase
              </a>
              .
            </span>
            <span>Altri progetti:</span>
            <span>
              Lavoro nella scuola:{" "}
              <a className="hover:text-primary" href="https://offertescuola.it/">
                OfferteScuola
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
