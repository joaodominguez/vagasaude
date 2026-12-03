import Link from "next/link";
import type { Job } from "@/lib/jobs";
import { buildJobSintesi, type SintesiContext } from "@/lib/job-sintesi";

type SintesiLink = { href: string; label: string };

/**
 * «In sintesi»: riassunto in prosa dei dati dell'offerta, prima del testo dell'annuncio.
 * I link (professione × regione, ente) arrivano già filtrati dalla pagina: solo landing esistenti.
 */
export function JobSintesi({ job, links, context }: { job: Job; links: SintesiLink[]; context?: SintesiContext }) {
  const sintesi = buildJobSintesi(job, Date.now(), context);
  if (!sintesi) return null;
  return (
    <section className="job-sintesi" aria-labelledby="job-sintesi">
      <h2 id="job-sintesi">In sintesi</h2>
      {sintesi.paragraphs.map((text) => (
        <p key={text}>{text}</p>
      ))}
      {sintesi.salaryNote && (
        <p>
          {sintesi.salaryNote.text}{" "}
          <Link prefetch={false} href={sintesi.salaryNote.href}>
            Vedi la tabella degli stipendi
          </Link>
        </p>
      )}
      {links.length > 0 && (
        <p className="job-sintesi-links">
          {links.map((link) => (
            <Link prefetch={false} key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}
