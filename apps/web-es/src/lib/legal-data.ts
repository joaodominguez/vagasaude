import * as code from "@/lib/legal";
import { cmsLegalSync } from "@/lib/cms-settings";

/**
 * Dados legais usados pelo site (páginas legais, JSON-LD Organization). Só servidor.
 * Com CMS_PAGES=1: definições do CMS (`settings.legal`: memória -> cópia em disco); sem isso, ou se o bloco
 * for inválido, a reserva são os valores de lib/legal.ts (idênticos aos do CMS). Desligado = comportamento antigo.
 */
export type Legal = {
  owner: { name: string; taxId: string; address: string; brand: string; email: string; privacyEmail: string; registry: string; phone: string };
  lastUpdated: string;
  logRetention: string;
  unconfirmedRetention: string;
  parentBrand: {
    name: string;
    url: string;
    legalName: string;
    taxId: string;
    address: { streetAddress: string; postalCode: string; addressLocality: string; addressCountry: string };
  };
};

function fromCode(): Legal {
  const owner = code.LEGAL_OWNER as unknown as Record<string, string | undefined>;
  const all = code as unknown as Record<string, unknown>;
  return {
    owner: {
      name: owner.name ?? "",
      taxId: owner.taxId ?? "",
      address: owner.address ?? "",
      brand: owner.brand ?? "",
      email: owner.email ?? "",
      privacyEmail: owner.privacyEmail ?? "",
      registry: owner.registry ?? "",
      phone: owner.phone ?? "",
    },
    lastUpdated: code.LEGAL_LAST_UPDATED,
    logRetention: code.LOG_RETENTION,
    unconfirmedRetention: typeof all.UNCONFIRMED_RETENTION === "string" ? all.UNCONFIRMED_RETENTION : "",
    parentBrand: {
      name: code.PARENT_BRAND.name,
      url: code.PARENT_BRAND.url,
      legalName: code.PARENT_BRAND.legalName,
      taxId: code.PARENT_BRAND.taxId,
      address: { ...code.PARENT_BRAND.address },
    },
  };
}

export function getLegal(): Legal {
  const base = fromCode();
  const cms = cmsLegalSync();
  if (!cms) return base;
  return {
    owner: cms.owner,
    lastUpdated: cms.lastUpdated,
    logRetention: cms.logRetention,
    unconfirmedRetention: cms.unconfirmedRetention,
    parentBrand: {
      name: cms.parentBrand.name || base.parentBrand.name,
      url: cms.parentBrand.url || base.parentBrand.url,
      legalName: cms.owner.name,
      taxId: cms.parentBrand.taxId || base.parentBrand.taxId,
      // a morada estruturada (JSON-LD PostalAddress) não faz parte do bloco `legal` do CMS: fica no código
      address: base.parentBrand.address,
    },
  };
}
