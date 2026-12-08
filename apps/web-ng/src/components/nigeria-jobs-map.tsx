import Link from "@/components/site-link";
import { ArrowUpRight, MapPinned } from "lucide-react";
import { categoryPath } from "@/lib/categories";
import { stateShort } from "@/lib/locative";
import {
  NIGERIA_MAP_VIEWBOX,
  NIGERIA_STATE_PATHS,
  NIGERIA_STATES_MAP,
} from "@/lib/nigeria-map";

type NigeriaJobsMapProps = {
  counts: Record<string, number>;
  total: number;
};

function intensityClass(count: number, max: number) {
  if (count <= 0) return "map-marker-empty";
  const ratio = count / max;
  if (ratio > 0.66) return "map-marker-hot";
  if (ratio > 0.33) return "map-marker-mid";
  return "map-marker-low";
}

function stateHref(name: string, count: number) {
  if (count >= 3) return categoryPath(null, name);
  return `/jobs?state=${encodeURIComponent(name)}`;
}

export function NigeriaJobsMap({ counts, total }: NigeriaJobsMapProps) {
  const ranked = NIGERIA_STATES_MAP.map((state) => ({
    ...state,
    count: counts[state.name] || 0,
  })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en"));

  const max = Math.max(1, ...ranked.map((item) => item.count));
  const withJobs = ranked.filter((item) => item.count > 0);

  return (
    <div className="ng-map-panel">
      <div className="ng-map-visual">
        <svg
          viewBox={NIGERIA_MAP_VIEWBOX}
          className="ng-map-svg"
          role="img"
          aria-label="Map of Nigeria with healthcare jobs by state"
        >
          {Object.entries(NIGERIA_STATE_PATHS).map(([name, d]) => (
            <path key={name} d={d} className="ng-land" />
          ))}

          {ranked.map((state) => {
            const active = state.count > 0;
            const radius = active ? Math.min(12, 6 + (state.count / max) * 6) : 3.2;
            const marker = (
              <>
                <circle cx={state.x} cy={state.y} r={radius} className={intensityClass(state.count, max)} />
                {active && (
                  <text
                    x={state.x}
                    y={state.y + 1}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="map-marker-label"
                  >
                    {state.count}
                  </text>
                )}
              </>
            );

            if (!active) {
              return (
                <g key={state.name} opacity={0.35}>
                  {marker}
                </g>
              );
            }

            return (
              <a
                key={state.name}
                href={stateHref(state.name, state.count)}
                aria-label={`${state.count} ${state.count === 1 ? "job" : "jobs"} in ${stateShort(state.name)}`}
                className="map-marker-group"
              >
                {marker}
              </a>
            );
          })}
        </svg>
      </div>

      <div className="ng-map-list">
        <div className="flex items-start gap-3">
          <span className="feature-icon h-11 w-11">
            <MapPinned size={20} />
          </span>
          <div>
            <h3 className="text-lg font-extrabold tracking-[-0.03em]">{total} healthcare jobs in Nigeria</h3>
            <p className="mt-1 text-sm leading-6 text-muted">Select a state to see the jobs there.</p>
          </div>
        </div>

        <ul className="mt-6 space-y-1.5">
          {withJobs.slice(0, 8).map((state) => (
            <li key={state.name}>
              <Link href={stateHref(state.name, state.count)} className="district-row">
                <span>{stateShort(state.name)}</span>
                <span className="district-row-count">
                  {state.count}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {withJobs.length > 8 && (
          <Link href="/jobs" className="mt-5 inline-flex text-sm font-bold text-primary hover:underline">
            See all states
          </Link>
        )}
      </div>
    </div>
  );
}
