import { BarChart3, CircleHelp } from "lucide-react";
import type { AdvertPay } from "@/lib/advert-pay";
import { formatNaira } from "@/lib/format";

/**
 * Job page sidebar: pay stated in similar adverts on the site (same profession).
 * Never presented as the pay of this job, and never sent to the JobPosting structured data.
 */
export function AdvertPayCard({ pay, siteName }: { pay: AdvertPay; siteName: string }) {
  const band = pay.common
    ? pay.common.low === pay.common.high
      ? formatNaira(pay.common.low)
      : `${formatNaira(pay.common.low)} to ${formatNaira(pay.common.high)}`
    : null;
  return (
    <div className="salary-reference">
      <p className="salary-reference-kicker">Pay in similar adverts · not the pay of this job</p>
      <div className="mt-2 flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
          <BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold tracking-[-0.03em] text-foreground">
            {formatNaira(pay.median)}
            <span className="ml-1 text-sm font-semibold text-muted">a month, median</span>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {pay.profession} adverts with a stated salary: {pay.adverts}.
            {band && pay.common ? ` Most common band: ${band} (${pay.common.count} of ${pay.adverts}).` : null}
          </p>
        </div>
      </div>
      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-4 text-muted">
        <CircleHelp size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Calculated by {siteName} from the {pay.adverts} adverts open on the site today that state a monthly salary
          in naira. Employers set their own pay; check the advert before applying.
        </span>
      </p>
    </div>
  );
}
