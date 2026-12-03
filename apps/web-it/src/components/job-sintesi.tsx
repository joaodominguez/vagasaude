import type { Job } from "@/lib/jobs";
import { buildJobSintesi, type SintesiContext } from "@/lib/job-sintesi";

/**
 * «In sintesi»: riassunto breve in prosa (chi pubblica, offerte simili nella stessa area e presso lo stesso
 * ente). Sta dopo la descrizione e «Come candidarti»: in cima alla scheda spingeva giù i dati dell'offerta
 * (03/12). Link e riferimento SSN sono già in «Altre offerte simili» e nel riquadro laterale.
 */
export function JobSintesi({ job, context }: { job: Job; context?: SintesiContext }) {
  const sintesi = buildJobSintesi(job, context);
  if (!sintesi) return null;
  return (
    <section className="job-sintesi" aria-labelledby="job-sintesi">
      <h2 id="job-sintesi">In sintesi</h2>
      {sintesi.paragraphs.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </section>
  );
}
