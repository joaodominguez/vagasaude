import {
  Apple,
  Brain,
  BriefcaseMedical,
  ClipboardList,
  FlaskConical,
  Glasses,
  HeartPulse,
  Megaphone,
  PersonStanding,
  Pill,
  ScanLine,
  Smile,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Icons for the profession labels in src/lib/taxonomies.ts (+ the "Other" fallback). */
const ICONS: Record<string, LucideIcon> = {
  Doctors: Stethoscope,
  "Nursing & Midwifery": HeartPulse,
  Pharmacy: Pill,
  "Medical Laboratory": FlaskConical,
  "Radiography & Imaging": ScanLine,
  "Physiotherapy & Rehabilitation": PersonStanding,
  "Community Health": Users,
  "Public Health & Programmes": Megaphone,
  Dentistry: Smile,
  Optometry: Glasses,
  Nutrition: Apple,
  "Mental Health & Psychology": Brain,
  "Health Administration & Management": ClipboardList,
  Other: BriefcaseMedical,
};

/** Profession icon (the same on the job card and at the top of the job page). */
export function JobIcon({
  profession,
  large = false,
}: {
  profession: string;
  large?: boolean;
}) {
  const Icon = ICONS[profession] ?? BriefcaseMedical;
  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-primary-soft text-primary ${
        large ? "h-12 w-12 rounded-2xl sm:h-14 sm:w-14" : "h-11 w-11 rounded-xl"
      }`}
    >
      <Icon size={large ? 26 : 22} strokeWidth={large ? 1.7 : 1.8} aria-hidden="true" />
    </span>
  );
}

export function professionIcon(profession: string): LucideIcon {
  return ICONS[profession] ?? BriefcaseMedical;
}
