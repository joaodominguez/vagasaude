import Link from "next/link";
import { BRAND_NAME_A, BRAND_NAME_B, BRAND_SUFFIX, MARK_CROSS, MARK_VIEWBOX } from "./brand";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      prefetch={false}
      aria-label="MedJobs Nigeria, home page"
      className="inline-flex items-center gap-2"
    >
      <svg aria-hidden="true" viewBox={MARK_VIEWBOX} className="h-8 w-8 shrink-0 sm:h-9 sm:w-9">
        <rect width="40" height="40" rx="10" className="fill-[#0f766e] dark:fill-[#14b8a6]" />
        <path d={MARK_CROSS} className="fill-white dark:fill-[#07111a]" />
      </svg>
      {!compact && (
        <span className="text-[1.22rem] font-extrabold leading-none tracking-[-0.04em] text-[#10221d] dark:text-white sm:text-[1.32rem]">
          {BRAND_NAME_A}
          <span className="text-[#0f766e] dark:text-[#2dd4bf]">{BRAND_NAME_B}</span>
          <span className="font-bold text-muted">{BRAND_SUFFIX}</span>
        </span>
      )}
    </Link>
  );
}
