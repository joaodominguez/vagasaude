import { LEGAL_PLACEHOLDERS_PENDING } from "@/lib/legal";
import { getLegal } from "@/lib/legal-data";

/** Blocco di identificazione del titolare (condiviso dalle pagine legali). Prima era in spagnolo (copiato dal sito ES). */
export function LegalOwnerList() {
  const LEGAL_OWNER = getLegal().owner;
  return (
    <>
      {process.env.NODE_ENV !== "production" && LEGAL_PLACEHOLDERS_PENDING ? (
        <p>
          <strong>
            [Avviso interno: completare src/lib/legal.ts prima del lancio]
          </strong>
        </p>
      ) : null}
      <ul>
        <li>Titolare: {LEGAL_OWNER.name}</li>
        <li>Codice fiscale: {LEGAL_OWNER.taxId}</li>
        <li>Sede: {LEGAL_OWNER.address}</li>
        <li>
          Email:{" "}
          <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>
        </li>
        {LEGAL_OWNER.phone ? <li>Telefono: {LEGAL_OWNER.phone}</li> : null}
        {LEGAL_OWNER.registry ? (
          <li>Dati di registro: {LEGAL_OWNER.registry}</li>
        ) : null}
      </ul>
    </>
  );
}
