import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Impostazioni del sito lette dal CMS (cms.quase.pt), fase 2 del roteiro CMS (02/12/2026).
 *
 * - Spento di default: senza CMS_URL e CMS_TENANT restituisce null e il sito usa i valori del codice.
 * - Il CMS si legge sempre via localhost (CMS_URL=http://127.0.0.1:3030): https://cms.quase.pt ha
 *   password Apache e Cloudflare davanti.
 * - node:http e non fetch: un fetch no-store renderebbe dinamiche le pagine statiche/ISR.
 * - Cache in memoria 5 min; se il CMS non risponde si usa l'ultima versione buona (memoria o copia su
 *   disco in DATA_DIR/cms-settings-last.json) e, in mancanza, null → valori del codice.
 * - Solo lato server (usa fs/http): non importare da componenti client.
 */
export type CmsSettings = {
  updatedAt?: string;
  brand?: { name?: string | null; contactEmail?: string | null; privacyEmail?: string | null } | null;
  social?: Partial<Record<"instagram" | "facebook" | "telegram" | "whatsapp" | "linkedin", string | null>> | null;
  /** Dados legais (fonte única, substitui lib/legal.ts quando CMS_PAGES=1). Os campos vazios vêm a null. */
  legal?: unknown;
};

export type CmsLegal = {
  owner: {
    name: string;
    taxId: string;
    address: string;
    brand: string;
    email: string;
    privacyEmail: string;
    registry: string;
    phone: string;
  };
  lastUpdated: string;
  logRetention: string;
  unconfirmedRetention: string;
  parentBrand: { name: string; url: string; taxId: string };
};

const TTL_MS = 5 * 60_000;
const RETRY_AFTER_FAIL_MS = 30_000;
const TIMEOUT_MS = 2_500;
const MAX_BYTES = 200_000;

// Stato in globalThis e non a livello di modulo: in Next il route handler /api/revalidate e le pagine possono
// avere copie diverse di questo modulo nel bundle, e un `let cache` locale non verrebbe svuotato dal revalidate
// (02/12/2026: il valore nuovo arrivava solo dopo i 5 min di TTL).
type Store = {
  cache: { at: number; ttl: number; value: CmsSettings | null } | null;
  inflight: Promise<CmsSettings | null> | null;
  /** Última versão boa vista (memória) para a leitura síncrona dos dados legais. */
  lastValue?: CmsSettings | null;
  diskTried?: boolean;
};
const store: Store = ((globalThis as { __cmsSettingsStore?: Store }).__cmsSettingsStore ??= {
  cache: null,
  inflight: null,
});

function diskFile(): string | null {
  const dir = process.env.DATA_DIR;
  return dir ? path.join(dir, "cms-settings-last.json") : null;
}

function readDisk(): CmsSettings | null {
  const file = diskFile();
  if (!file) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as CmsSettings;
  } catch {
    return null;
  }
}

function writeDisk(value: CmsSettings) {
  const file = diskFile();
  if (!file) return;
  try {
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(value));
    fs.renameSync(tmp, file);
  } catch {
    // disco non scrivibile: si continua solo con la memoria
  }
}

function getJson(url: string): Promise<CmsSettings | null> {
  return new Promise((resolve) => {
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.get(url, { timeout: TIMEOUT_MS, headers: { accept: "application/json" } }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(null);
        return;
      }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        body += chunk;
        if (body.length > MAX_BYTES) req.destroy();
      });
      res.on("end", () => {
        try {
          const parsed = JSON.parse(body) as unknown;
          resolve(parsed && typeof parsed === "object" ? (parsed as CmsSettings) : null);
        } catch {
          resolve(null);
        }
      });
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

export async function getCmsSettings(): Promise<CmsSettings | null> {
  const base = process.env.CMS_URL?.replace(/\/$/, "");
  const tenant = process.env.CMS_TENANT;
  if (!base || !tenant) return null;
  const cached = store.cache;
  if (cached && Date.now() - cached.at < cached.ttl) return cached.value;
  if (!store.inflight) {
    store.inflight = getJson(`${base}/api/site-config/settings?tenant=${encodeURIComponent(tenant)}`).then((fresh) => {
      store.inflight = null;
      if (fresh) {
        store.cache = { at: Date.now(), ttl: TTL_MS, value: fresh };
        store.lastValue = fresh;
        writeDisk(fresh);
        return fresh;
      }
      const stale = store.cache?.value ?? readDisk();
      store.cache = { at: Date.now(), ttl: RETRY_AFTER_FAIL_MS, value: stale };
      return stale;
    });
  }
  return store.inflight;
}

export function resetCmsSettingsCache() {
  store.cache = null;
}

/** Valore del CMS solo se è un URL https valido; altrimenti null (si usa quello del codice). */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    // devolve il valore tale e quale (non normalizzato) per non cambiare l'HTML quando è uguale al codice
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function strOrEmpty(v: unknown): string | null {
  if (v == null) return "";
  return typeof v === "string" ? v.trim() : null;
}

/** Valida o bloco `legal` das definições. Devolve null se a forma não for a esperada (o site usa a reserva). */
export function parseCmsLegal(raw: unknown): CmsLegal | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  const o = (l.owner ?? null) as Record<string, unknown> | null;
  const p = (l.parentBrand ?? null) as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  // parentBrand é opcional no ES (falta -> o código fornece-o em legal-data.ts)
  if (l.parentBrand != null && (!p || typeof p !== "object")) return null;
  const owner = {
    name: strOrEmpty(o.name),
    taxId: strOrEmpty(o.taxId),
    address: strOrEmpty(o.address),
    brand: strOrEmpty(o.brand),
    email: strOrEmpty(o.email),
    privacyEmail: strOrEmpty(o.privacyEmail),
    registry: strOrEmpty(o.registry),
    phone: strOrEmpty(o.phone),
  };
  const parent = { name: strOrEmpty(p?.name), url: strOrEmpty(p?.url), taxId: strOrEmpty(p?.taxId) };
  const lastUpdated = strOrEmpty(l.lastUpdated);
  const logRetention = strOrEmpty(l.logRetention);
  const unconfirmedRetention = strOrEmpty(l.unconfirmedRetention);
  if (Object.values(owner).some((v) => v === null) || Object.values(parent).some((v) => v === null)) return null;
  if (lastUpdated === null || logRetention === null || unconfirmedRetention === null) return null;
  // sem estes o texto legal não faz sentido: recusa e o site usa a reserva
  if (!owner.name || !owner.taxId || !owner.address || !owner.email || !lastUpdated) return null;
  if (parent.url && !/^https:\/\//.test(parent.url)) return null;
  return {
    owner: owner as CmsLegal["owner"],
    lastUpdated,
    logRetention,
    unconfirmedRetention,
    parentBrand: parent as CmsLegal["parentBrand"],
  };
}

/**
 * Dados legais do CMS, leitura SÍNCRONA (só com CMS_PAGES=1): memória -> cópia em disco das definições
 * (DATA_DIR/cms-settings-last.json) -> null. Lança refresh em segundo plano quando a cópia é velha.
 */
export function cmsLegalSync(): CmsLegal | null {
  if (process.env.CMS_PAGES !== "1" || !process.env.CMS_URL || !process.env.CMS_TENANT) return null;
  if (!store.lastValue && !store.diskTried) {
    store.diskTried = true;
    store.lastValue = readDisk();
  }
  const fresh = store.cache && Date.now() - store.cache.at < store.cache.ttl;
  if (!fresh && !store.inflight && process.env.NEXT_PHASE !== "phase-production-build") void getCmsSettings();
  return parseCmsLegal(store.lastValue?.legal);
}
