import { NG_STATES } from "@/lib/nigeria-geo.generated";

/**
 * Professional areas of the product (Nigeria).
 *
 * - "Community Health" = CHEW / JCHEW / CHO (community health extension workers and officers).
 * - "Public Health & Programmes" = epidemiology, M&E, MEAL and programme officers in health NGOs.
 *
 * WARNING: these labels must match the ones returned by `guess_profession` in
 * scrapers-ng/common/normalize.py and the rules in src/lib/nigeria-geo.generated.ts (generated from it).
 * "Other" is the fallback (added in categories.ts).
 */
export const professions = [
  "Doctors",
  "Nursing & Midwifery",
  "Pharmacy",
  "Medical Laboratory",
  "Radiography & Imaging",
  "Physiotherapy & Rehabilitation",
  "Community Health",
  "Public Health & Programmes",
  "Dentistry",
  "Optometry",
  "Nutrition",
  "Mental Health & Psychology",
  "Health Administration & Management",
] as const;

/** Sectors (internal values in the ingest: public | private | ngo). */
export const sectors = ["Public", "Private", "NGO & International"] as const;

/**
 * The 36 states + the Federal Capital Territory. The internal field is still called `district`
 * (contract with the scrapers: `location_district`).
 */
export const districts = [...NG_STATES] as const;
