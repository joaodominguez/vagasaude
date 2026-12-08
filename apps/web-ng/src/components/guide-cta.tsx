import Link from "@/components/site-link";
import { getArticle, listNewsCategories, newsCategoryPath, newsPath } from "@/lib/news";

const GUIDES = {
  recruitment: {
    slug: "how-federal-health-recruitment-works-nigeria",
    label: "How federal health recruitment works (and how to avoid scams)",
  },
  registration: {
    slug: "how-to-register-mdcn-nmcn-pcn-mlscn",
    label: "How to register with MDCN, NMCN, PCN and MLSCN",
  },
  housemanship: {
    slug: "housemanship-and-nysc-for-health-graduates",
    label: "Housemanship and NYSC for health graduates",
  },
  ngo: {
    slug: "working-for-ngos-in-health-in-nigeria",
    label: "Working for NGOs in health in Nigeria",
  },
} as const;

type GuideKey = keyof typeof GUIDES;

/** Professions that need a professional council licence (MDCN, NMCN, PCN, MLSCN, ...). */
const REGULATED = new Set([
  "Doctors",
  "Nursing & Midwifery",
  "Pharmacy",
  "Medical Laboratory",
  "Radiography & Imaging",
  "Physiotherapy & Rehabilitation",
  "Dentistry",
  "Optometry",
  "Mental Health & Psychology",
]);

/**
 * Short CTA to the application guides. It only links to published guides: drafts
 * do not exist in production, so if none is visible nothing is rendered (avoids 404 links).
 */
export function GuideCta({
  variant = "aside",
  profession,
  sector,
}: {
  variant?: "aside" | "inline";
  profession?: string;
  sector?: string;
}) {
  const order: GuideKey[] =
    sector === "Public"
      ? ["recruitment", "registration", "housemanship", "ngo"]
      : sector === "NGO & International"
        ? ["ngo", "registration", "recruitment", "housemanship"]
        : profession && REGULATED.has(profession)
          ? ["registration", "housemanship", "recruitment", "ngo"]
          : ["recruitment", "registration", "ngo", "housemanship"];
  const primary = order.map((key) => GUIDES[key]).find((g) => getArticle(g.slug));
  if (!primary) return null;
  const hasGuidesCategory = listNewsCategories().includes("guides");
  const allHref = hasGuidesCategory ? newsCategoryPath("guides") : "/news";

  if (variant === "inline") {
    return (
      <p className="text-sm leading-6 text-muted">
        Before you apply:{" "}
        <Link href={newsPath(primary.slug)} className="font-bold text-primary hover:underline">
          {primary.label}
        </Link>
        {" · "}
        <Link href={allHref} className="font-semibold text-primary hover:underline">
          see all guides
        </Link>
      </p>
    );
  }

  return (
    <div className="content-card p-5">
      <h2 className="font-extrabold">Before you apply</h2>
      <p className="mt-1.5 text-sm leading-6 text-muted">
        Licensing, recruitment exercises, housemanship and NGO jobs: short guides
        to finding health work in Nigeria.
      </p>
      <ul className="mt-3 space-y-2 text-sm">
        <li>
          <Link href={newsPath(primary.slug)} className="font-semibold text-primary hover:underline">
            {primary.label}
          </Link>
        </li>
        <li>
          <Link href={allHref} className="font-semibold text-primary hover:underline">
            See all guides
          </Link>
        </li>
      </ul>
    </div>
  );
}

/** Alias for backwards compatibility with old imports. */
export const GuiasCta = GuideCta;
