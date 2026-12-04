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
            Le offerte di lavoro nella sanità in Italia in un unico posto.
            Semplice, aggiornato e facile da usare.
          </p>
          <div className="mt-5">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Rodapé em 3 colunas com título (04/12): Vagas · Sobre nós · Legal; 2 colunas no telemóvel. */}
        <nav aria-label="Piè di pagina" className="grid grid-cols-2 gap-x-6 gap-y-8 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Offerte</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/concorsi/in-scadenza">
                  Concorsi in scadenza
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/concorsi/calendario">
                  Calendario concorsi
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/strumenti/calcolo-punteggio-concorso">
                  Calcolo punteggio
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/concorsi-infermieri-2026">
                  Concorsi infermieri
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/concorsi-oss-2026">
                  Concorsi OSS
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/zone-carenti">
                  Zone carenti
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/stipendi">
                  Stipendi
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Chi siamo</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/chi-siamo">
                  Chi siamo
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/come-raccogliamo-le-offerte">
                  Come raccogliamo le offerte
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/contatti">
                  Contatti
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">Legale</p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/privacy">
                  Privacy
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/note-legali">
                  Note legali
                </Link>
              </li>
              <li>
                <Link className="inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary" href="/cookie">
                  Cookie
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
