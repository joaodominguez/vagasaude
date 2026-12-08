/**
 * Storage of job listings.
 *
 * The job-store always works on the full list in memory; this module only knows how to
 * read and write that list. Implementations:
 *  - JSON   (data/jobs.json)  — the historic format; remains the default.
 *  - SQLite (data/jobs.db)    — one row per job (full JSON record + indexed columns),
 *    in the same position as in the list; each write saves only the rows that
 *    changed, in a single transaction.
 *
 * JOB_STORE chooses the combination (no variable = "json", the behaviour as always):
 *   json        reads/writes jobs.json only
 *   dual        reads jobs.json; writes jobs.json and replicates to jobs.db (an error in the replica
 *               does not affect the site, it is only logged)
 *   sqlite-dual reads jobs.db; writes jobs.db and keeps jobs.json (Python tools)
 *   sqlite      reads/writes jobs.db only
 *
 * It stays self-contained (Node modules only) so that command-line
 * tools can import it directly with Node 24.
 */
import {
  chmod,
  chown,
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { existsSync, statSync, chmodSync, chownSync } from "node:fs";
import path from "node:path";

export type JobsFile<J = unknown> = {
  updatedAt: string;
  jobs: J[];
};

export interface JobRepository<J = unknown> {
  readonly kind: string;
  /** Marker that changes on every write. Throws an error with code "ENOENT" if there is no data yet. */
  version(): Promise<number>;
  /** Reads everything (list order is preserved). */
  load(): Promise<JobsFile<J>>;
  /** Writes the full list (atomic). */
  save(file: JobsFile<J>): Promise<void>;
}

// ---------------------------------------------------------------- read-only (J6)

/**
 * SITE_JOBS_READONLY=1 (J6): the CMS is the only writer of jobs and generates DATA_DIR/jobs.json itself (read-only
 * mirror). The site must not write ANYTHING to the job files (jobs.json, jobs.db, temporary files, daily copies).
 * Single guard: assertJobsWritable() is called at the start of ALL write functions in this module (save of each
 * repository, daily copies, database creation) and of writeJobsFile() in the job-store. Off by default.
 * In read-only mode createJobRepository() always returns the JSON one (jobs.db is no longer updated).
 */
export function siteJobsReadonly() {
  return process.env.SITE_JOBS_READONLY === "1";
}

export class JobsReadOnlyError extends Error {
  readonly code = "JOBS_READONLY";
  constructor(operation: string) {
    super(`read-only (J6): job writes blocked (${operation})`);
  }
}

/** Throws JobsReadOnlyError if SITE_JOBS_READONLY=1; logs at most once a minute. */
export function assertJobsWritable(operation: string) {
  if (!siteJobsReadonly()) return;
  const store = globalThis as { __jobsReadonlyLastLog?: number };
  const now = Date.now();
  if (now - (store.__jobsReadonlyLastLog ?? 0) >= 60_000) {
    store.__jobsReadonlyLastLog = now;
    console.warn(`[jobs-readonly] SITE_JOBS_READONLY=1: job writes blocked (${operation})`);
  }
  throw new JobsReadOnlyError(operation);
}

export function dataDir() {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

function notFound(what: string) {
  const error = new Error(`${what} does not exist`) as NodeJS.ErrnoException;
  error.code = "ENOENT";
  return error;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Daily copies (the most recent ones): safety net against data loss. */
const DAILY_BACKUPS_KEPT = 7;

async function pruneDailyBackups(filePath: string) {
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}.bak-daily-`;
  const old = (await readdir(dir))
    .filter((name) => name.startsWith(prefix))
    .sort()
    .slice(0, -DAILY_BACKUPS_KEPT);
  await Promise.all(
    old.map((name) => unlink(path.join(dir, name)).catch(() => undefined)),
  );
}

// ---------------------------------------------------------------- JSON

export class JsonJobRepository<J = unknown> implements JobRepository<J> {
  readonly kind = "json";
  private readonly filePath: string;
  constructor(filePath = path.join(dataDir(), "jobs.json")) {
    this.filePath = filePath;
  }

  async version() {
    return (await stat(this.filePath)).mtimeMs;
  }

  async load() {
    const raw = await readFile(this.filePath, "utf8");
    return JSON.parse(raw) as JobsFile<J>;
  }

  private async backupDaily() {
    assertJobsWritable("json:backup-daily");
    const backup = `${this.filePath}.bak-daily-${today()}`;
    if (await stat(backup).then(() => true, () => false)) return;
    try {
      await copyFile(this.filePath, backup);
    } catch {
      return; // jobs.json does not exist yet (first write)
    }
    await pruneDailyBackups(this.filePath);
  }

  async save(file: JobsFile<J>) {
    assertJobsWritable("json:save");
    const filePath = this.filePath;
    await mkdir(path.dirname(filePath), { recursive: true });
    await this.backupDaily();
    // Atomic write (temporary file + rename): no read ever finds a half-written file.
    // Keeps the owner and permissions of the previous file (the app runs as root).
    const before = await stat(filePath).catch(() => null);
    const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
    await writeFile(tmpPath, JSON.stringify(file, null, 2), { mode: 0o600 });
    if (before) {
      await chmod(tmpPath, before.mode & 0o777);
      await chown(tmpPath, before.uid, before.gid).catch(() => undefined);
    }
    await rename(tmpPath, filePath);
  }
}

// ---------------------------------------------------------------- SQLite

/** The minimum of the node:sqlite API (Node ≥ 22.13) used here. */
type SqliteStatement = {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
};
type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
};
type SqliteModule = {
  DatabaseSync: new (file: string, options?: Record<string, unknown>) => SqliteDatabase;
};

function loadSqlite(): SqliteModule {
  // getBuiltinModule instead of import: the build (Node 20 on Mac) never tries to resolve
  // node:sqlite; it is loaded only at runtime when JOB_STORE requires it.
  const get = (process as unknown as { getBuiltinModule?: (id: string) => unknown })
    .getBuiltinModule;
  const mod = get?.call(process, "node:sqlite") as SqliteModule | undefined;
  if (!mod) throw new Error(`node:sqlite not available in this Node (${process.version})`);
  return mod;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs (
  pos INTEGER PRIMARY KEY,
  id TEXT,
  slug TEXT,
  source TEXT,
  source_id TEXT,
  status TEXT,
  dedupe_hash TEXT,
  published_at TEXT,
  expires_at TEXT,
  last_seen_at TEXT,
  created_at TEXT,
  updated_at TEXT,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS jobs_slug ON jobs(slug);
CREATE INDEX IF NOT EXISTS jobs_source ON jobs(source, source_id);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS jobs_id ON jobs(id);
`;

function col(job: unknown, key: string): string | null {
  const value = (job as Record<string, unknown> | null)?.[key];
  return value === undefined || value === null ? null : String(value);
}

export class SqliteJobRepository<J = unknown> implements JobRepository<J> {
  readonly kind = "sqlite";
  private readonly filePath: string;
  private db: SqliteDatabase | null = null;
  /** Body (JSON) of each position in the last version read/written: to write only what has changed. */
  private bodies: string[] | null = null;
  private bodiesVersion = -1;

  constructor(filePath = path.join(dataDir(), "jobs.db")) {
    this.filePath = filePath;
  }

  private open(create: boolean): SqliteDatabase {
    if (this.db) return this.db;
    const existed = existsSync(this.filePath);
    if (!existed && !create) throw notFound(this.filePath);
    if (!existed) assertJobsWritable("sqlite:create");
    const { DatabaseSync } = loadSqlite();
    // Read-only (J6): opens the database readOnly and does not run the SCHEMA (CREATE IF NOT EXISTS is a write).
    const readonly = siteJobsReadonly();
    // (no second argument when off: node:sqlite throws with `undefined`; the call is the same as always)
    const db = readonly ? new DatabaseSync(this.filePath, { readOnly: true }) : new DatabaseSync(this.filePath);
    db.exec("PRAGMA busy_timeout = 5000;");
    if (!readonly) db.exec(SCHEMA);
    if (!existed) this.matchOwner();
    this.db = db;
    return db;
  }

  /** New database: same owner/permissions as the jobs.json next to it (the app runs as root). */
  private matchOwner() {
    try {
      const ref = statSync(path.join(path.dirname(this.filePath), "jobs.json"));
      chmodSync(this.filePath, ref.mode & 0o777);
      chownSync(this.filePath, ref.uid, ref.gid);
    } catch {
      // no reference: stays as it was created
    }
  }

  private readVersion(db: SqliteDatabase): number | null {
    const row = db.prepare("SELECT value FROM meta WHERE key = 'version'").get();
    return row ? Number(row.value) : null;
  }

  async version() {
    const v = this.readVersion(this.open(false));
    if (v === null) throw notFound(`${this.filePath} (vuoto)`);
    return v;
  }

  async load() {
    const db = this.open(false);
    db.exec("BEGIN");
    try {
      const version = this.readVersion(db);
      if (version === null) throw notFound(`${this.filePath} (vuoto)`);
      const updatedAt = String(
        db.prepare("SELECT value FROM meta WHERE key = 'updatedAt'").get()?.value ?? "",
      );
      const rows = db.prepare("SELECT body FROM jobs ORDER BY pos").all();
      const bodies = rows.map((row) => String(row.body));
      this.bodies = bodies;
      this.bodiesVersion = version;
      return { updatedAt, jobs: bodies.map((body) => JSON.parse(body) as J) };
    } finally {
      db.exec("COMMIT");
    }
  }

  async save(file: JobsFile<J>) {
    assertJobsWritable("sqlite:save");
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await this.backupDaily();
    const db = this.open(true);
    const next = file.jobs.map((job) => JSON.stringify(job));
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.readVersion(db) ?? 0;
      let previous = this.bodies;
      if (!previous || this.bodiesVersion !== current) {
        previous = [];
        for (const row of db.prepare("SELECT pos, body FROM jobs ORDER BY pos").all()) {
          previous[Number(row.pos)] = String(row.body);
        }
      }
      const upsert = db.prepare(
        `INSERT OR REPLACE INTO jobs
          (pos, id, slug, source, source_id, status, dedupe_hash, published_at,
           expires_at, last_seen_at, created_at, updated_at, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (let pos = 0; pos < next.length; pos += 1) {
        if (previous[pos] === next[pos]) continue;
        const job = file.jobs[pos];
        upsert.run(
          pos,
          col(job, "id"),
          col(job, "slug"),
          col(job, "source"),
          col(job, "sourceId"),
          col(job, "status"),
          col(job, "dedupeHash"),
          col(job, "publishedAt"),
          col(job, "expiresAt"),
          col(job, "lastSeenAt"),
          col(job, "createdAt"),
          col(job, "updatedAt"),
          next[pos],
        );
      }
      if (previous.length > next.length) {
        db.prepare("DELETE FROM jobs WHERE pos >= ?").run(next.length);
      }
      const setMeta = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)");
      setMeta.run("updatedAt", file.updatedAt ?? "");
      setMeta.run("version", String(current + 1));
      db.exec("COMMIT");
      this.bodies = next;
      this.bodiesVersion = current + 1;
    } catch (error) {
      db.exec("ROLLBACK");
      this.bodies = null;
      throw error;
    }
  }

  /** Consistent copy of the day (VACUUM INTO), before the first write of each day. */
  private async backupDaily() {
    assertJobsWritable("sqlite:backup-daily");
    if (!existsSync(this.filePath)) return;
    const backup = `${this.filePath}.bak-daily-${today()}`;
    if (existsSync(backup)) return;
    const db = this.open(false);
    db.prepare("VACUUM INTO ?").run(backup);
    try {
      const ref = statSync(this.filePath);
      chmodSync(backup, ref.mode & 0o777);
      chownSync(backup, ref.uid, ref.gid);
    } catch {
      // stays as it was created
    }
    await pruneDailyBackups(this.filePath);
  }
}

// ---------------------------------------------------------------- combinations

/** Reads from the primary; writes to the primary and then to the secondary. */
class MirroredJobRepository<J> implements JobRepository<J> {
  readonly kind: string;
  private readonly primary: JobRepository<J>;
  private readonly secondary: JobRepository<J>;
  private readonly secondaryIsCritical: boolean;

  constructor(primary: JobRepository<J>, secondary: JobRepository<J>, secondaryIsCritical: boolean) {
    this.primary = primary;
    this.secondary = secondary;
    this.secondaryIsCritical = secondaryIsCritical;
    this.kind = `${primary.kind}+${secondary.kind}`;
  }

  version() {
    return this.primary.version();
  }

  load() {
    return this.primary.load();
  }

  async save(file: JobsFile<J>) {
    assertJobsWritable("mirrored:save");
    await this.primary.save(file);
    try {
      await this.secondary.save(file);
    } catch (cause) {
      if (this.secondaryIsCritical) throw cause;
      console.warn(
        `[job-store] WARNING: copy to ${this.secondary.kind} not written: ${(cause as Error).message}`,
      );
    }
  }
}

export function createJobRepository<J = unknown>(
  mode = process.env.JOB_STORE || "json",
): JobRepository<J> {
  // Read-only (J6): the fallback source is jobs.json (CMS mirror), never jobs.db (it is no longer updated).
  if (siteJobsReadonly()) return new JsonJobRepository<J>();
  switch (mode) {
    case "json":
      return new JsonJobRepository<J>();
    case "dual":
      return new MirroredJobRepository<J>(
        new JsonJobRepository<J>(),
        new SqliteJobRepository<J>(),
        false,
      );
    case "sqlite-dual":
      // The Python tools still read jobs.json: if this copy fails, report it clearly.
      return new MirroredJobRepository<J>(
        new SqliteJobRepository<J>(),
        new JsonJobRepository<J>(),
        true,
      );
    case "sqlite":
      return new SqliteJobRepository<J>();
    default:
      throw new Error(`unknown JOB_STORE: ${mode}`);
  }
}
