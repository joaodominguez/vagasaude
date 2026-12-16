import { CookieSettingsButton } from "@/components/cookie-settings-button";
import Link from "@/components/site-link";
import { Logo } from "./logo";
import { getSocialLinks } from "@/lib/site-social";
import { SISTER_SITE } from "@/lib/seo";
import { SocialLinks } from "./social-links";

const LINK = "inline-flex min-h-8 items-center leading-5 text-foreground/80 hover:text-primary";

const COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: "Jobs",
    links: [
      { href: "/jobs", label: "All jobs" },
      { href: "/jobs/today", label: "New today" },
      { href: "/recruitment", label: "Recruitment exercises" },
      { href: "/salaries", label: "Salaries" },
      { href: "/strikes", label: "Strikes" },
      { href: "/news", label: "Guides" },
      { href: "/employers", label: "Employers" },
    ],
  },
  {
    title: "About MedJobs",
    links: [
      { href: "/about", label: "About us" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/how-we-collect-jobs", label: "How we collect jobs" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms of use" },
      { href: "/cookies", label: "Cookies" },
    ],
  },
];

const CHEVRON = (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180">
    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export async function Footer() {
  const socialLinks = await getSocialLinks();
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="page-container grid gap-10 py-10 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:gap-16">
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            Healthcare jobs in Nigeria: hospitals, clinics and NGOs, with recruitment exercises and salary tables, each with its source.
          </p>
          <div className="mt-5 flex justify-center sm:justify-start">
            <SocialLinks links={socialLinks} />
          </div>
        </div>
        {/* Footer: from sm up, 3 open columns with a title; on phones a closed accordion (links stay in the HTML).
            Each version is only visible at its own size (the other is display:none, out of the accessibility tree). */}
        <nav aria-label="Footer" className="hidden gap-x-6 gap-y-8 text-sm sm:grid sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-muted">{column.title}</p>
              <ul className="mt-3 space-y-0.5">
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
              </ul>
            </div>
          ))}
        </nav>
        <nav aria-label="Footer (mobile)" className="border-t border-border text-sm sm:hidden">
          {COLUMNS.map((column) => (
            <details key={column.title} className="group border-b border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 py-2 text-sm font-extrabold [&::-webkit-details-marker]:hidden">
                <span>{column.title}</span>
                {CHEVRON}
              </summary>
              <ul className="space-y-0.5 pb-3 text-center">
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
              </ul>
            </details>
          ))}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="page-container flex flex-col items-center gap-2 py-4 text-center text-xs text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6 sm:text-left">
          <p>
            © {new Date().getFullYear()}{" "}MedJobs Nigeria. Applications are made on the employers&apos; own websites or the job board that published the advert. We never charge job seekers.
          </p>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            <span>Also in</span>
            <a className="hover:text-primary" href="https://vagasaude.pt/" hrefLang="pt-PT">
              Portugal
            </a>
            <a className="hover:text-primary" href="https://vagasaude.com.br/" hrefLang="pt-BR">
              Brazil
            </a>
            <a className="hover:text-primary" href="https://vacantessalud.es/" hrefLang="es">
              Spain
            </a>
            <a className="hover:text-primary" href="https://offertesanita.it/" hrefLang="it">
              Italy
            </a>
          </p>
          <p className="flex basis-full flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-start">
            <span>
              A portal by{" "}
              <a className="hover:text-primary" href="https://quase.pt/">
                Quase
              </a>
              .
            </span>
            <span>
              Education jobs:{" "}
              <a className="hover:text-primary" href={SISTER_SITE.url}>
                {SISTER_SITE.name}
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
