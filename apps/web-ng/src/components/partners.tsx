import type { CSSProperties } from "react";
import { JOB_SOURCES, type JobSourceMeta } from "@/lib/sources";

type StripSource = Pick<JobSourceMeta, "id" | "name" | "shortName" | "url" | "logo" | "status">;
import styles from "./partners.module.css";

/** Few sources fit one row; from here on, two rows moving in opposite directions. */
const TWO_ROWS_FROM = 24;
/** Seconds per logo: the same speed whatever the length of the list. */
const SECONDS_PER_LOGO = 3;

function LogoCard({ source, hidden }: { source: StripSource; hidden?: boolean }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.card}
      title={source.name}
      tabIndex={hidden ? -1 : undefined}
    >
      {source.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={source.logo}
          alt={hidden ? "" : source.shortName}
          // Not lazy: inside the animated track (hidden overflow) lazy loading does not fire reliably and the
          // card stayed empty (IT, 07/12). The files are small WebP/SVG.
          loading="eager"
          fetchPriority="low"
          decoding="async"
        />
      ) : (
        <span className={styles.name}>{source.shortName}</span>
      )}
    </a>
  );
}

function MarqueeRow({ items, reverse }: { items: StripSource[]; reverse?: boolean }) {
  const style = { "--duration": `${Math.max(30, items.length * SECONDS_PER_LOGO)}s` } as CSSProperties;
  return (
    <div className={styles.row}>
      <ul className={`${styles.track} ${reverse ? styles.reverse : ""}`} style={style}>
        {items.map((source) => (
          <li key={source.id}>
            <LogoCard source={source} />
          </li>
        ))}
        {/* Copy for the endless loop: hidden from screen readers. */}
        {items.map((source) => (
          <li key={`${source.id}-dup`} className={styles.duplicate} aria-hidden="true">
            <LogoCard source={source} hidden />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Where our jobs come from": the sources that have published jobs right now (a source at zero leaves the strip
 * by itself). Logos only where they raise no brand question: hospitals, universities, schools and public bodies,
 * taken from their own websites. International organisations and job boards show their name (no logo licence).
 */
export function Partners({
  activeSourceIds,
  intro,
  extraSources = [],
}: {
  activeSourceIds: Iterable<string>;
  intro: string;
  /** Sources kept outside JOB_SOURCES (medjobs.ng: the FCC recruitment notices). */
  extraSources?: StripSource[];
}) {
  const active = new Set(activeSourceIds);
  const shown = [...JOB_SOURCES, ...extraSources].filter((source) => active.has(source.id) && source.status !== "paused");
  if (shown.length === 0) return null;
  const sources = [...shown.filter((s) => s.logo), ...shown.filter((s) => !s.logo)];

  const twoRows = sources.length >= TWO_ROWS_FROM;
  const rowA = twoRows ? sources.filter((_, i) => i % 2 === 0) : sources;
  const rowB = twoRows ? sources.filter((_, i) => i % 2 === 1) : [];

  return (
    <section className="border-t border-border" aria-labelledby="partners-title">
      <div className="page-container py-14 sm:py-18">
        <div className="max-w-2xl">
          <span className="section-kicker">Sources</span>
          <h2 id="partners-title" className="section-title">
            Where our jobs come from
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted sm:text-base">
            {intro.replace("{n}", String(sources.length))} You always apply on the original site.
          </p>
        </div>

        <div className={styles.marquee}>
          <MarqueeRow items={rowA} />
          {rowB.length > 0 && <MarqueeRow items={rowB} reverse />}
        </div>
      </div>
    </section>
  );
}
