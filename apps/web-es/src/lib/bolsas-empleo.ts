/**
 * C8 (04/12, OK del usuario «sim, avança com o C8 no Saúde ES»): directorio de las bolsas de empleo temporal de los
 * servicios de salud, para /bolsas-de-empleo. La guía «cómo funcionan» sigue en
 * /noticias/bolsas-empleo-sanidad-comunidades (las dos páginas se enlazan; esta es el directorio con datos vivos).
 *
 * Verificación del 4/12/2026: los 18 enlaces responden 200 y su título corresponde a la bolsa o a la selección de
 * personal temporal del servicio (16 desde el servidor; Aragón y Navarra desde el Mac porque al servidor no responden).
 * Madrid: la web del SERMAS no tiene una página única de la bolsa (hay una ficha por categoría en sede.comunidad.madrid);
 * se enlaza la consulta oficial de las bolsas que indica esa ficha (gestiona.madrid.org/bsan_consulta).
 * `region` = etiqueta de comunidad del catálogo (job.district) para contar las ofertas abiertas.
 */
export const BOLSAS_CHECKED_AT = "2026-12-04";
export const BOLSAS_PUBLISHED_AT = "2026-12-04";

export type BolsaService = {
  /** Comunidad(es) tal como aparecen en el catálogo (job.district). */
  regions: string[];
  /** Nombre que se muestra en la tabla. */
  label: string;
  service: string;
  acronym: string;
  url: string;
  /** Texto del enlace oficial. */
  linkLabel: string;
};

export const BOLSA_SERVICES: BolsaService[] = [
  { regions: ["Andalucía"], label: "Andalucía", service: "Servicio Andaluz de Salud", acronym: "SAS", url: "https://www.sspa.juntadeandalucia.es/servicioandaluzdesalud/profesionales/ofertas-de-empleo/bolsa-de-empleo", linkLabel: "Bolsa de empleo del SAS" },
  { regions: ["Aragón"], label: "Aragón", service: "Servicio Aragonés de Salud", acronym: "SALUD", url: "https://www.aragon.es/tramitador/-/tramite/seleccion-personal-estatutario-temporal", linkLabel: "Selección de personal estatutario temporal" },
  { regions: ["Asturias"], label: "Asturias", service: "Servicio de Salud del Principado de Asturias", acronym: "SESPA", url: "https://www.astursalud.es/categorias/-/categorias/profesionales/seleccion-de-personal-temporal", linkLabel: "Selección de personal temporal" },
  { regions: ["Islas Baleares"], label: "Islas Baleares", service: "Servicio de Salud de las Illes Balears", acronym: "IB-Salut", url: "https://www.ibsalut.es/es/profesionales/recursos-humanos/trabaja-con-nosotros/bolsa-unica", linkLabel: "Bolsa única" },
  { regions: ["Canarias"], label: "Canarias", service: "Servicio Canario de la Salud", acronym: "SCS", url: "https://sede.gobiernodecanarias.org/sede/tramites/6379", linkLabel: "Listas supletorias (sede electrónica)" },
  { regions: ["Cantabria"], label: "Cantabria", service: "Servicio Cántabro de Salud", acronym: "SCS", url: "https://procesos-seleccion.scsalud.es/bolsa-de-trabajo", linkLabel: "Bolsa de trabajo" },
  { regions: ["Castilla-La Mancha"], label: "Castilla-La Mancha", service: "Servicio de Salud de Castilla-La Mancha", acronym: "SESCAM", url: "https://sanidad.castillalamancha.es/profesionales/atencion-al-profesional/bolsas-constituidas", linkLabel: "Bolsas de empleo" },
  { regions: ["Castilla y León"], label: "Castilla y León", service: "Gerencia Regional de Salud", acronym: "Sacyl", url: "https://www.saludcastillayleon.es/profesionales/es/bolsa", linkLabel: "Bolsa de empleo abierta y permanente" },
  { regions: ["Cataluña"], label: "Cataluña", service: "Institut Català de la Salut", acronym: "ICS", url: "https://tramits.gencat.cat/es/tramits/tramits-temes/Borsa-de-treball-de-lICS", linkLabel: "Bolsa de trabajo del ICS" },
  { regions: ["Comunidad Valenciana"], label: "Comunidad Valenciana", service: "Conselleria de Sanidad", acronym: "GVA", url: "https://www.san.gva.es/va/web/recursos-humans/listas-empleo-temporal", linkLabel: "Listas de empleo temporal" },
  { regions: ["Extremadura"], label: "Extremadura", service: "Servicio Extremeño de Salud", acronym: "SES", url: "https://saludextremadura.ses.es/seleccionpersonal/", linkLabel: "Portal de selección de personal" },
  { regions: ["Galicia"], label: "Galicia", service: "Servizo Galego de Saúde", acronym: "SERGAS", url: "https://www.sergas.gal/Recursos-Humanos/Listaxes-de-contrataci%C3%B3n", linkLabel: "Listas de contratación" },
  { regions: ["La Rioja"], label: "La Rioja", service: "Servicio Riojano de Salud", acronym: "Rioja Salud", url: "https://www.riojasalud.es/profesionales/rrhh/gestion-de-listas-de-empleo-temporal", linkLabel: "Listas de empleo temporal" },
  { regions: ["Madrid"], label: "Madrid", service: "Servicio Madrileño de Salud", acronym: "SERMAS", url: "https://gestiona.madrid.org/bsan_consulta/", linkLabel: "Consulta de las bolsas únicas" },
  { regions: ["Murcia"], label: "Murcia", service: "Servicio Murciano de Salud", acronym: "SMS", url: "https://sms.carm.es/sms/bolsa", linkLabel: "Bolsa de trabajo" },
  { regions: ["Navarra"], label: "Navarra", service: "Servicio Navarro de Salud-Osasunbidea", acronym: "SNS-O", url: "https://empleosalud.navarra.es/es/contratacion", linkLabel: "Listas de contratación temporal" },
  { regions: ["País Vasco"], label: "País Vasco", service: "Osakidetza", acronym: "Osakidetza", url: "https://www.osakidetza.euskadi.eus/contratacion-temporal/webosk00-procon/es/", linkLabel: "Contratación temporal" },
  { regions: ["Ceuta", "Melilla"], label: "Ceuta y Melilla", service: "Instituto Nacional de Gestión Sanitaria", acronym: "INGESA", url: "https://ingesa.sanidad.gob.es/ingesa/RRHH-y-Empleo-INGESA/Bolsa-Electronica-Unica.html", linkLabel: "Bolsa electrónica única" },
];

/** Base legal común (selección de personal estatutario temporal). */
export const BOLSA_LEGAL_SOURCE = {
  label: "Ley 55/2003, del Estatuto Marco del personal estatutario de los servicios de salud (BOE-A-2003-23101)",
  url: "https://www.boe.es/buscar/act.php?id=BOE-A-2003-23101",
};

/** «2026-12-04» → «04/12/2026». */
export function formatDateES(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}
