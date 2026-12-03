import { LEGAL_BRAND, LEGAL_LAST_UPDATED, LEGAL_OWNER, LOG_RETENTION, UNCONFIRMED_RETENTION } from "@/lib/legal-owner";
import { cmsLegalSync } from "@/lib/cms-settings";

/**
 * Dados legais usados pelo site (páginas legais e emails). Só servidor.
 * Com CMS_PAGES=1: definições do CMS (`settings.legal`: memória -> cópia em disco); sem isso, ou se o bloco
 * for inválido, a reserva são os valores de lib/legal-owner.ts (idênticos aos do CMS). Desligado = comportamento antigo.
 * `parentBrand` null = não há marca-mãe (este site não tem).
 */
export type Legal = {
  owner: { name: string; taxId: string; address: string; brand: string; email: string; privacyEmail: string; registry: string; phone: string };
  lastUpdated: string;
  logRetention: string;
  unconfirmedRetention: string;
  parentBrand: { name: string; url: string; taxId: string } | null;
};

function fromCode(): Legal {
  return {
    owner: { ...LEGAL_OWNER, brand: LEGAL_BRAND, registry: "", phone: "" },
    lastUpdated: LEGAL_LAST_UPDATED,
    logRetention: LOG_RETENTION,
    unconfirmedRetention: UNCONFIRMED_RETENTION,
    parentBrand: null,
  };
}

export function getLegal(): Legal {
  const base = fromCode();
  const cms = cmsLegalSync();
  if (!cms) return base;
  return { ...cms, unconfirmedRetention: cms.unconfirmedRetention || base.unconfirmedRetention };
}
