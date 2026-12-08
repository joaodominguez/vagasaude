import { LEGAL_PLACEHOLDERS_PENDING } from "@/lib/legal";
import { getLegal } from "@/lib/legal-data";

/** Owner identification block (shared by the legal pages). */
export function LegalOwnerList() {
  const LEGAL_OWNER = getLegal().owner;
  return (
    <>
      {process.env.NODE_ENV !== "production" && LEGAL_PLACEHOLDERS_PENDING ? (
        <p>
          <strong>
            [Internal notice: complete src/lib/legal.ts before launch]
          </strong>
        </p>
      ) : null}
      <ul>
        <li>Owner: {LEGAL_OWNER.name}</li>
        <li>Tax ID: {LEGAL_OWNER.taxId}</li>
        <li>Registered office: {LEGAL_OWNER.address}</li>
        <li>
          Email:{" "}
          <a href={`mailto:${LEGAL_OWNER.email}`}>{LEGAL_OWNER.email}</a>
        </li>
        {LEGAL_OWNER.phone ? <li>Phone: {LEGAL_OWNER.phone}</li> : null}
        {LEGAL_OWNER.registry ? (
          <li>Company registry: {LEGAL_OWNER.registry}</li>
        ) : null}
      </ul>
    </>
  );
}
