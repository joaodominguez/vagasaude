import { LEGAL_PLACEHOLDERS_PENDING, LEGAL_REVIEW_NOTICE, LEGAL_REVIEW_PENDING } from "@/lib/legal";
import { getLegal } from "@/lib/legal-data";

/** Aviso visible en las páginas legales de México mientras no las revise un jurista (ver LEGAL_REVIEW_PENDING). */
export function LegalReviewNotice() {
  if (!LEGAL_REVIEW_PENDING) return null;
  return (
    <p
      role="note"
      className="rounded-lg border border-amber-500 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
    >
      {LEGAL_REVIEW_NOTICE}. Este documento es un borrador y puede cambiar.
    </p>
  );
}

/** Bloque de identificación del titular (compartido por las páginas legales). */
export function LegalOwnerList() {
  const LEGAL_OWNER = getLegal().owner;
  return (
    <>
      {process.env.NODE_ENV !== "production" && LEGAL_PLACEHOLDERS_PENDING ? (
        <p>
          <strong>
            [Aviso interno: completar src/lib/legal.ts antes del lanzamiento]
          </strong>
        </p>
      ) : null}
      <ul>
        <li>Responsable / titular: {LEGAL_OWNER.name}</li>
        <li>Identificación fiscal: {LEGAL_OWNER.taxId}</li>
        <li>Domicilio: {LEGAL_OWNER.address}</li>
        <li>
          Correo electrónico:{" "}
          <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>
        </li>
        {LEGAL_OWNER.phone ? <li>Teléfono: {LEGAL_OWNER.phone}</li> : null}
        {LEGAL_OWNER.registry ? (
          <li>Datos registrales: {LEGAL_OWNER.registry}</li>
        ) : null}
      </ul>
    </>
  );
}
