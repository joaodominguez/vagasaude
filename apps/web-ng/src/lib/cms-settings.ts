import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

/**
 * Site settings read from the CMS.
 *
 * - Off by default: without CMS_URL and CMS_TENANT it returns null and the site uses the values in the code.
 * - The CMS is always read through localhost (CMS_URL=http://127.0.0.1:3030): the public CMS address is behind
 *   Apache basic auth and Cloudflare.
 * - node:http and not fetch: a no-store fetch would make static/ISR pages dynamic.
 * - In-memory cache for 5 min; if the CMS does not respond, the last good version is used (memory or disk copy in
 *   DATA_DIR/cms-settings-last.json) and, failing that, null → values in the code.
 * - Server side only (uses fs/http): do not import from client components.
 */
export type CmsSettings = {
  updatedAt?: string;
  brand?: { name?: string | null; contactEmail?: string | null; privacyEmail?: string | null } | null;
  social?: Partial<Record<"instagram" | "facebook" | "telegram" | "whatsapp" | "linkedin", string | null>> | null;
  /** Legal details (single source, replaces lib/legal.ts when CMS_PAGES=1). Empty fields come as null. */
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

// State in globalThis and not at module level: in Next the /api/revalidate route handler and the pages may
// have different copies of this module in the bundle, and a local `let cache` would not be cleared by revalidate
// (the new value only arrived after the 5 min TTL).
type Store = {
  cache: { at: number; ttl: number; value: CmsSettings | null } | null;
  inflight: Promise<CmsSettings | null> | null;
  /** Last good version seen (memory) for the synchronous read of the legal details. */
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
    // disk not writable: carry on with memory only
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

/** CMS value only if it is a valid https URL; otherwise null (the one in the code is used). */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    // returns the value as it is (not normalised) so the HTML does not change when it equals the code value
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function strOrEmpty(v: unknown): string | null {
  if (v == null) return "";
  return typeof v === "string" ? v.trim() : null;
}

/** Validates the `legal` block of the settings. Returns null if the shape is not the expected one (the site uses the fallback). */
export function parseCmsLegal(raw: unknown): CmsLegal | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  const o = (l.owner ?? null) as Record<string, unknown> | null;
  const p = (l.parentBrand ?? null) as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !p || typeof p !== "object") return null;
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
  const parent = { name: strOrEmpty(p.name), url: strOrEmpty(p.url), taxId: strOrEmpty(p.taxId) };
  const lastUpdated = strOrEmpty(l.lastUpdated);
  const logRetention = strOrEmpty(l.logRetention);
  const unconfirmedRetention = strOrEmpty(l.unconfirmedRetention);
  if (Object.values(owner).some((v) => v === null) || Object.values(parent).some((v) => v === null)) return null;
  if (lastUpdated === null || logRetention === null || unconfirmedRetention === null) return null;
  // without these the legal text makes no sense: reject and the site uses the fallback
  if (!owner.name || !owner.taxId || !owner.address || !owner.email || !parent.url || !lastUpdated) return null;
  if (!/^https:\/\//.test(parent.url)) return null;
  return {
    owner: owner as CmsLegal["owner"],
    lastUpdated,
    logRetention,
    unconfirmedRetention,
    parentBrand: parent as CmsLegal["parentBrand"],
  };
}

/**
 * Legal details from the CMS, SYNCHRONOUS read (only with CMS_PAGES=1): memory -> disk copy of the settings
 * (DATA_DIR/cms-settings-last.json) -> null. Starts a background refresh when the copy is old.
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
