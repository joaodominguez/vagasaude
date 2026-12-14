export type Job = {
  slug: string;
  title: string;
  company: string;
  district: string;
  city: string;
  sector: "Público" | "Privado" | "Concertado";
  contract: string;
  profession: string;
  publishedLabel: string;
  publishedAt: string;
  expiresAt?: string | null;
  /** Cuándo entró la vacante en el sitio (createdAt). */
  firstSeenAt?: string;
  /** Última vez que el scraper devolvió la vacante (base del validThrough). */
  lastSeenAt?: string | null;
  /** Fuente de origen. */
  source?: string;
  /** ID de la vacante en la fuente (identifier del JobPosting). */
  sourceId?: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  applicationUrl: string;
  /** Retribución anunciada en la fuente (si existe). */
  salary?: string | null;
  featured?: boolean;
};

/** Vacantes de demostración (solo desarrollo; en producción nunca se muestran). */
export const jobs: Job[] = [
  {
    slug: "enfermero-urgencias-hospital-ejemplo-cdmx",
    title: "Enfermero/a — Servicio de Urgencias",
    company: "Hospital de Ejemplo CDMX",
    district: "Ciudad de México",
    city: "Ciudad de México",
    sector: "Privado",
    contract: "Tiempo completo",
    profession: "Enfermería",
    publishedLabel: "Hoy",
    publishedAt: "2026-08-02",
    description:
      "Buscamos un/a enfermero/a para integrarse al equipo del Servicio de Urgencias, garantizando una atención de calidad y la seguridad de los pacientes.",
    requirements: [
      "Licenciatura en Enfermería con cédula profesional.",
      "Experiencia en urgencias (deseable).",
      "Capacidad de trabajo en equipo y buen manejo del estrés.",
      "Disponibilidad para turnos rotativos.",
    ],
    responsibilities: [
      "Brindar cuidados de enfermería de calidad.",
      "Valorar y monitorear el estado clínico de los pacientes.",
      "Administrar tratamientos y realizar técnicas de enfermería.",
      "Registrar las intervenciones en el expediente clínico.",
    ],
    applicationUrl: "https://example.com/",
    featured: true,
  },
  {
    slug: "medico-general-centro-salud-ejemplo-puebla",
    title: "Médico/a general",
    company: "Servicios de Salud (ejemplo)",
    district: "Puebla",
    city: "Puebla",
    sector: "Público",
    contract: "Eventual",
    profession: "Medicina",
    publishedLabel: "Hoy",
    publishedAt: "2026-08-02",
    description:
      "Contratación eventual de médico/a general para un centro de salud de primer nivel de atención, con foco en prevención y seguimiento continuo.",
    requirements: ["Título y cédula profesional de médico cirujano.", "Certificación vigente (deseable)."],
    responsibilities: ["Atender consulta programada y de urgencias.", "Coordinarse con enfermería y trabajo social."],
    applicationUrl: "https://example.com/",
  },
  {
    slug: "fisioterapeuta-clinica-rehabilitacion-monterrey",
    title: "Fisioterapeuta",
    company: "Clínica de Rehabilitación (ejemplo)",
    district: "Nuevo León",
    city: "Monterrey",
    sector: "Privado",
    contract: "Tiempo completo",
    profession: "Fisioterapia",
    publishedLabel: "Ayer",
    publishedAt: "2026-08-01",
    description:
      "Clínica de rehabilitación busca fisioterapeuta para la valoración y el tratamiento de pacientes con patología musculoesquelética y neurológica.",
    requirements: ["Licenciatura en Fisioterapia con cédula profesional."],
    responsibilities: ["Valorar y tratar a los pacientes.", "Elaborar planes de rehabilitación."],
    applicationUrl: "https://example.com/",
  },
];

export { districts, professions } from "@/lib/taxonomies";

export function getJob(slug: string) {
  return jobs.find((job) => job.slug === slug);
}
