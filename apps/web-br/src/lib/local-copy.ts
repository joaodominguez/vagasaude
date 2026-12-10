import type { Metadata } from "next";
import type { Job } from "@/lib/jobs";
import { categoryPagePath, toCategorySlug } from "@/lib/categories";
import { knownContract } from "@/lib/job-display";
import { countTop, joinList } from "@/lib/landing-text";
import { formatBRL } from "@/lib/salary-benchmarks";
import { LOOKBACK_DAYS, getSalaryPage, roleFromSlug } from "@/lib/salary-observatory";
import type { LocalRef } from "@/lib/local-landings";
import { SITE_NAME } from "@/lib/seo";

/**
 * E14a — reforço editorial de 6 landings «cargo + local» de maior procura.
 * Só estas páginas (chave = caminho da landing) recebem título/H1/meta próprios, introdução,
 * bloco de salário, FAQ e ligações extra; todas as outras landings seguem o comportamento
 * genérico. Números (vagas, medianas, contagens) são calculados em runtime; os factos legais
 * citam a lei na própria resposta.
 */

type FaqKey =
  | "salario"
  | "registro"
  | "escala"
  | "regime"
  | "jornadaFisio"
  | "auxTecnico"
  | "junior"
  | "empregadores"
  | "apoioFarmacia";

export type LocalCopy = {
  /** Nome do cargo como é pesquisado, com capitalização de título. */
  label: string;
  /** Preposição + artigo do local: "em" / "no". */
  prep: "em" | "no";
  /** Função do observatório de salários (null: landing mista, sem mediana própria). */
  roleSlug: string | null;
  /** Texto a seguir ao número de vagas na meta description. */
  setting: string;
  /** Cargo na meta description, se diferente do título (landing mista). */
  metaCargo?: string;
  /** Introdução editorial (sem números: os números vêm no parágrafo dinâmico). */
  intro: string;
  /** Registo profissional (resposta da FAQ). */
  council: "coren" | "crefito" | "crf" | "crm" | null;
  /** Empresa de referência para ligação interna (só se tiver página). */
  employerSlug?: string;
  faq: FaqKey[];
  /** Se o título leva "(SP)"; senão só o nome da cidade. */
  titleWithUf: boolean;
};

export const LOCAL_COPY: Record<string, LocalCopy> = {
  "/vagas/sao-paulo/sao-paulo/tecnico-de-enfermagem": {
    label: "Técnico de Enfermagem",
    prep: "em",
    roleSlug: "tecnico-de-enfermagem",
    setting: "hospitais e outras entidades de saúde",
    intro:
      "Procurando vaga de técnico de enfermagem em São Paulo? Aqui estão as ofertas abertas em hospitais e outras entidades de saúde da capital, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. Para atuar é preciso ter o curso técnico e a inscrição ativa no Coren-SP. Use o alerta gratuito para receber as vagas novas assim que forem publicadas e candidate-se direto no site da entidade.",
    council: "coren",
    employerSlug: "rede-d-or",
    faq: ["salario", "registro", "escala", "regime"],
    titleWithUf: false,
  },
  "/vagas/rio-de-janeiro/rio-de-janeiro/tecnico-de-enfermagem": {
    label: "Técnico de Enfermagem",
    prep: "no",
    roleSlug: "tecnico-de-enfermagem",
    setting: "hospitais e outras entidades de saúde",
    intro:
      "Quer trabalhar como técnico de enfermagem no Rio de Janeiro? Reunimos as vagas abertas em hospitais e outras entidades de saúde da capital fluminense, retiradas dos sites de quem contrata e atualizadas todos os dias. Para se candidatar é preciso ter o curso técnico e a inscrição ativa no Coren-RJ. Crie um alerta gratuito para ser avisado das vagas novas e candidate-se direto no site da entidade.",
    council: "coren",
    employerSlug: "hospital-unimed-ferj",
    faq: ["salario", "registro", "escala", "regime"],
    titleWithUf: false,
  },
  "/vagas/sao-paulo/sao-paulo/enfermeiro": {
    label: "Enfermeiro",
    prep: "em",
    roleSlug: "enfermeiro",
    setting: "hospitais e outras entidades de saúde",
    intro:
      "Está atrás de uma vaga de enfermeiro em São Paulo? Esta página reúne ofertas abertas em hospitais e outras entidades de saúde, atualizadas todos os dias a partir dos sites de quem contrata. Há oportunidades assistenciais, como UTI adulto e pediátrica, e também de auditoria. Para atuar é necessário o diploma de enfermagem e a inscrição ativa no Coren-SP. Crie um alerta gratuito para receber as vagas novas e candidate-se direto no site da entidade.",
    council: "coren",
    employerSlug: "rede-d-or",
    faq: ["salario", "registro", "junior", "escala"],
    titleWithUf: true,
  },
  "/vagas/sao-paulo/sao-paulo/auxiliar-de-enfermagem": {
    label: "Auxiliar de Enfermagem",
    prep: "em",
    roleSlug: "auxiliar-de-enfermagem",
    setting: "hospitais e outras entidades de saúde",
    intro:
      "Se você é auxiliar de enfermagem e busca emprego em São Paulo, veja as vagas abertas em hospitais e outras entidades de saúde, atualizadas todos os dias a partir dos sites de quem contrata. Para trabalhar é preciso ter o curso de auxiliar e a inscrição ativa no Coren-SP. Ative o alerta gratuito para ser avisado das novas vagas e candidate-se direto no site da entidade.",
    council: "coren",
    employerSlug: "rede-d-or",
    faq: ["salario", "registro", "auxTecnico", "escala"],
    titleWithUf: false,
  },
  // Fisioterapeuta SP (/vagas/sao-paulo/sao-paulo/fisioterapia) fica fora por decisão do utilizador (02/12/2026):
  // só 11 vagas (mínimo da landing = 8) e parte delas não é de fisioterapeuta. Os textos e a FAQ «jornadaFisio»
  // continuam abaixo para quando houver volume; basta voltar a pôr a entrada.
  "/vagas/sao-paulo/sao-paulo/farmacia": {
    label: "Farmácia e Farmacêutico",
    metaCargo: "farmácia",
    prep: "em",
    roleSlug: "farmaceutico",
    setting: "farmacêutico, auxiliar e técnico de farmácia",
    intro:
      "Procurando vaga de farmacêutico ou de farmácia em São Paulo? Esta página reúne as ofertas da área em hospitais, redes de drogarias e outras entidades, incluindo cargos de apoio como auxiliar e técnico de farmácia, atualizadas todos os dias a partir dos sites de quem contrata. Para atuar como farmacêutico é preciso diploma e registro ativo no CRF-SP. Ative o alerta gratuito para receber as vagas novas e candidate-se direto no site da entidade.",
    council: "crf",
    employerSlug: "rede-d-or",
    faq: ["salario", "registro", "empregadores", "apoioFarmacia"],
    titleWithUf: false,
  },
};

/** Texto escrito à mão (E14a) ou, nas outras landings, o modelo da profissão (D5). */
export function getLocalCopy(ref: LocalRef): LocalCopy | null {
  return LOCAL_COPY[ref.path] ?? generatedLocalCopy(ref);
}

/** Preposição da cidade: «no Rio de Janeiro», «em Curitiba». */
function cityPrep(city: string): "em" | "no" {
  return city === "Rio de Janeiro" ? "no" : "em";
}

const STATE_DA = new Set(["Bahia", "Paraíba"]);
const STATE_DO = new Set([
  "Acre", "Amapá", "Amazonas", "Ceará", "Espírito Santo", "Maranhão", "Pará", "Paraná", "Piauí",
  "Rio de Janeiro", "Rio Grande do Norte", "Rio Grande do Sul", "Tocantins",
]);

/** «no estado de São Paulo», «no estado da Bahia», «no Distrito Federal». */
export function inState(state: string) {
  if (state === "Distrito Federal") return "no Distrito Federal";
  return `no estado ${STATE_DA.has(state) ? "da" : STATE_DO.has(state) ? "do" : "de"} ${state}`;
}

type Template = Omit<LocalCopy, "prep" | "intro" | "titleWithUf"> & {
  intro: (where: string, uf: string) => string;
};

const ALERT = "Crie um alerta gratuito para receber as vagas novas e candidate-se direto no site da entidade.";

/**
 * D5: um modelo por profissão; os números de cada cidade vêm no parágrafo dinâmico e na FAQ.
 * Sem Fisioterapia (decisão do utilizador 02/12/2026: a categoria mistura vagas que não são de
 * fisioterapeuta) nem as categorias mistas «Técnico de Saúde» e «Auxiliares».
 */
const TEMPLATES: Record<string, Template> = {
  "Técnico de Enfermagem": {
    label: "Técnico de Enfermagem",
    roleSlug: "tecnico-de-enfermagem",
    setting: "hospitais, clínicas e outras entidades de saúde",
    council: "coren",
    faq: ["salario", "registro", "escala", "regime"],
    intro: (where, uf) =>
      `Procurando vaga de técnico de enfermagem ${where}? Aqui estão as ofertas abertas em hospitais, clínicas e outras entidades de saúde, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. Para atuar é preciso ter o curso técnico e a inscrição ativa no Coren-${uf}. ${ALERT}`,
  },
  "Auxiliar de Enfermagem": {
    label: "Auxiliar de Enfermagem",
    roleSlug: "auxiliar-de-enfermagem",
    setting: "hospitais, clínicas e outras entidades de saúde",
    council: "coren",
    faq: ["salario", "registro", "auxTecnico", "escala"],
    intro: (where, uf) =>
      `Se você é auxiliar de enfermagem e busca emprego ${where}, veja as vagas abertas em hospitais, clínicas e outras entidades de saúde, atualizadas todos os dias a partir dos sites de quem contrata. Para trabalhar é preciso ter o curso de auxiliar e a inscrição ativa no Coren-${uf}. ${ALERT}`,
  },
  Enfermeiro: {
    label: "Enfermeiro",
    roleSlug: "enfermeiro",
    setting: "hospitais, clínicas e outras entidades de saúde",
    council: "coren",
    faq: ["salario", "registro", "junior", "escala"],
    intro: (where, uf) =>
      `Está atrás de uma vaga de enfermeiro ${where}? Esta página reúne as ofertas abertas em hospitais, clínicas e outras entidades de saúde, atualizadas todos os dias a partir dos sites de quem contrata. Para atuar é necessário o diploma de enfermagem e a inscrição ativa no Coren-${uf}. ${ALERT}`,
  },
  Enfermagem: {
    label: "Enfermagem",
    metaCargo: "enfermagem",
    roleSlug: null,
    setting: "enfermeiro, técnico e auxiliar de enfermagem",
    council: "coren",
    faq: ["registro", "auxTecnico", "escala", "regime"],
    intro: (where, uf) =>
      `Vagas de enfermagem ${where}: enfermeiro, técnico e auxiliar de enfermagem em hospitais, clínicas e outras entidades de saúde, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. Em todos os níveis é obrigatória a inscrição ativa no Coren-${uf}. ${ALERT}`,
  },
  Farmácia: {
    label: "Farmácia e Farmacêutico",
    metaCargo: "farmácia",
    roleSlug: "farmaceutico",
    setting: "farmacêutico, auxiliar e técnico de farmácia",
    council: "crf",
    faq: ["salario", "registro", "empregadores", "apoioFarmacia"],
    intro: (where, uf) =>
      `Procurando vaga de farmacêutico ou de farmácia ${where}? Esta página reúne as ofertas da área em hospitais, redes de drogarias e outras entidades, incluindo cargos de apoio como auxiliar e técnico de farmácia, atualizadas todos os dias a partir dos sites de quem contrata. Para atuar como farmacêutico é preciso diploma e registro ativo no CRF-${uf}. ${ALERT}`,
  },
  Medicina: {
    label: "Medicina",
    metaCargo: "medicina",
    roleSlug: null,
    setting: "médicos e outros cargos em hospitais e clínicas",
    council: "crm",
    faq: ["registro", "empregadores", "regime"],
    intro: (where, uf) =>
      `Vagas de medicina ${where}: médicos de clínica geral e de especialidades, além de outros cargos da área, em hospitais, clínicas e outras entidades de saúde, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. Para exercer como médico é preciso a inscrição no CRM-${uf}. ${ALERT}`,
  },
  Nutrição: {
    label: "Nutricionista",
    metaCargo: "nutrição",
    roleSlug: "nutricionista",
    setting: "hospitais, clínicas e serviços de alimentação",
    council: null,
    faq: ["salario", "empregadores", "regime"],
    intro: (where) =>
      `Vagas de nutrição ${where} em hospitais, clínicas e serviços de alimentação, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. ${ALERT}`,
  },
  Psicologia: {
    label: "Psicólogo",
    metaCargo: "psicologia",
    roleSlug: "psicologo",
    setting: "hospitais, clínicas e outras entidades de saúde",
    council: null,
    faq: ["salario", "empregadores", "regime"],
    intro: (where) =>
      `Vagas de psicologia ${where} em hospitais, clínicas e outras entidades de saúde, reunidas a partir dos sites de quem contrata e atualizadas todos os dias. ${ALERT}`,
  },
};

function generatedLocalCopy(ref: LocalRef): LocalCopy | null {
  const t = TEMPLATES[ref.profession];
  if (!t) return null;
  const prep = cityPrep(ref.city.name);
  return { ...t, prep, titleWithUf: true, intro: t.intro(`${prep} ${ref.city.name}`, ref.city.uf) };
}

const vagas = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "vaga" : "vagas"}`;

/** Título/H1/meta desta landing, com o número de vagas do momento. */
export function localHeadings(ref: LocalRef, copy: LocalCopy) {
  const n = ref.jobs.length;
  const where = `${copy.prep} ${ref.city.name}`;
  const title = `Vagas de ${copy.label} ${where}${copy.titleWithUf ? ` (${ref.city.uf})` : ""} — ${vagas(n)} hoje`;
  const h1 = `Vagas de ${copy.label} ${where} (${ref.city.uf}) — ${vagas(n)}`;
  const description = `${vagas(n)} de ${copy.metaCargo ?? copy.label.toLowerCase()} ${where} (${ref.city.uf}): ${copy.setting}. Candidate-se direto no site de quem contrata.`;
  return { title, h1, description };
}

export function buildLocalCopyMetadata(ref: LocalRef, copy: LocalCopy, page = 1): Metadata {
  const { title: base, description } = localHeadings(ref, copy);
  const title = page > 1 ? `${base} — página ${page}` : base;
  const url = categoryPagePath(ref.path, page);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "pt_BR" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export type FaqItem = { q: string; a: string; source?: { label: string; url: string } };

const norm = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

const SRC = {
  coren: { label: "Lei 7.498/1986, art. 2º", url: "https://www.planalto.gov.br/ccivil_03/leis/l7498.htm" },
  crefito: { label: "Lei 6.316/1975", url: "https://www.planalto.gov.br/ccivil_03/leis/1970-1979/l6316.htm" },
  crf: { label: "Lei 3.820/1960, arts. 13 e 22", url: "https://www.planalto.gov.br/ccivil_03/leis/l3820.htm" },
  clt59a: { label: "Lei 13.467/2017 (art. 59-A da CLT)", url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13467.htm" },
  fisio30: { label: "Lei 8.856/1994", url: "https://www.planalto.gov.br/ccivil_03/leis/l8856.htm" },
  crm: { label: "Lei 3.268/1957, art. 17", url: "https://www.planalto.gov.br/ccivil_03/leis/l3268.htm" },
  piso: { label: "Lei 14.434/2022 (piso)", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14434.htm" },
};

export type SalaryView = {
  place: string;
  count: number;
  median: number;
  p25: number;
  p75: number;
  updatedAt: string;
  path: string;
};

/** Mediana do observatório para o estado da landing (ou nacional, se o estado não tem amostra mínima). */
export async function localSalaryView(ref: LocalRef, copy: LocalCopy): Promise<SalaryView | null> {
  if (!copy.roleSlug) return null;
  const stateSlug = toCategorySlug(ref.city.district);
  const state = await getSalaryPage(copy.roleSlug, stateSlug);
  const page = state ?? (await getSalaryPage(copy.roleSlug));
  if (!page) return null;
  const base = `/salarios/${copy.roleSlug}`;
  return {
    place: state ? inState(ref.city.district) : "no Brasil",
    count: page.stats.count,
    median: page.stats.median,
    p25: page.stats.p25,
    p75: page.stats.p75,
    updatedAt: page.updatedAt,
    path: state ? `${base}/${stateSlug}` : base,
  };
}

export function formatDatePt(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function salarySentence(copy: LocalCopy, view: SalaryView) {
  const role = copy.roleSlug ? roleFromSlug(copy.roleSlug) : null;
  const date = formatDatePt(view.updatedAt);
  return `Mediana de ${formatBRL(Math.round(view.median))} brutos por mês (metade das vagas fica entre ${formatBRL(Math.round(view.p25))} e ${formatBRL(Math.round(view.p75))}), com base em ${vagas(view.count)} de ${role?.label ?? copy.label.toLowerCase()} ${view.place} com salário anunciado pelo empregador, ativas ou expiradas nos últimos ${LOOKBACK_DAYS} dias${date ? ` (dados até ${date})` : ""}.`;
}

function contractSentence(jobs: Job[]) {
  const known = countTop(jobs.map((job) => knownContract(job)), 4);
  const total = known.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) {
    return `Nenhuma das ${vagas(jobs.length)} desta página informa o regime no anúncio; consulte o site da entidade.`;
  }
  return `Das ${vagas(jobs.length)} desta página, ${total.toLocaleString("pt-BR")} informam o regime no anúncio: ${joinList(known.map(([name, count]) => `${count} ${name}`))}. Nas demais, o regime consta no site da entidade.`;
}

const SALARY_QUESTION: Record<string, string> = {
  "tecnico-de-enfermagem": "um técnico de enfermagem",
  "auxiliar-de-enfermagem": "um auxiliar de enfermagem",
  enfermeiro: "um enfermeiro",
  fisioterapeuta: "um fisioterapeuta",
  farmaceutico: "um farmacêutico",
  nutricionista: "um nutricionista",
  psicologo: "um psicólogo",
};

export function buildLocalFaq(ref: LocalRef, copy: LocalCopy, salary: SalaryView | null): FaqItem[] {
  const role = copy.roleSlug ? roleFromSlug(copy.roleSlug) : null;
  const uf = ref.city.uf;
  const items: FaqItem[] = [];
  for (const key of copy.faq) {
    switch (key) {
      case "salario": {
        if (!copy.roleSlug) break;
        const parts: string[] = [];
        if (role?.floor) {
          parts.push(
            `O piso nacional é ${formatBRL(role.floor.value)} para 44 horas semanais; o STF decidiu que o valor é proporcional à jornada e que, no setor privado, a implementação passa por negociação coletiva.`,
          );
        }
        if (salary) parts.push(`${salarySentence(copy, salary)} Cálculo do observatório de salários do VagaSaúde.`);
        else {
          parts.push(
            "Ainda não há vagas suficientes com salário anunciado para calcular uma mediana confiável; veja as referências oficiais no bloco de salário desta página.",
          );
        }
        items.push({
          q: `Quanto ganha ${SALARY_QUESTION[copy.roleSlug] ?? copy.label.toLowerCase()} ${copy.prep} ${ref.city.name}?`,
          a: parts.join(" "),
          source: role?.floor ? SRC.piso : undefined,
        });
        break;
      }
      case "registro":
        if (copy.council === "coren") {
          items.push({
            q: `Preciso de Coren ativo para trabalhar ${copy.prep} ${ref.city.name}?`,
            a: `Sim. A lei determina que a enfermagem e suas atividades auxiliares só podem ser exercidas por pessoas legalmente habilitadas e inscritas no Conselho Regional de Enfermagem; ${copy.prep} ${ref.city.name}, o Coren-${uf}.`,
            source: SRC.coren,
          });
        } else if (copy.council === "crefito") {
          items.push({
            q: "Preciso de Crefito ativo?",
            a: `Sim. A lei que criou os conselhos de fisioterapia vincula o exercício da profissão à carteira profissional emitida pelo conselho regional${uf === "SP" ? "; em São Paulo, o Crefito-3" : " (o Crefito da região onde vai trabalhar)"}.`,
            source: SRC.crefito,
          });
        } else if (copy.council === "crf") {
          items.push({
            q: "Preciso de registro no CRF?",
            a: `Para farmacêutico, sim: só os inscritos nos Conselhos Regionais de Farmácia podem exercer a profissão; ${copy.prep} ${ref.city.name}, o CRF-${uf}.`,
            source: SRC.crf,
          });
        } else if (copy.council === "crm") {
          items.push({
            q: `Preciso de CRM-${uf} para trabalhar ${copy.prep} ${ref.city.name}?`,
            a: `Sim. Os médicos só podem exercer legalmente a medicina depois do registro do diploma e da inscrição no Conselho Regional de Medicina com jurisdição no local de atividade; ${copy.prep} ${ref.city.name}, o CRM-${uf}.`,
            source: SRC.crm,
          });
        }
        break;
      case "escala":
        items.push({
          q: "O que é a escala 12x36?",
          a: "É a jornada de 12 horas seguidas de trabalho por 36 horas ininterruptas de descanso. A CLT permite estabelecê-la por acordo individual escrito, convenção coletiva ou acordo coletivo de trabalho.",
          source: SRC.clt59a,
        });
        break;
      case "regime":
        items.push({ q: "Qual o regime de contratação destas vagas?", a: contractSentence(ref.jobs) });
        break;
      case "jornadaFisio":
        items.push({
          q: "Qual a jornada máxima de um fisioterapeuta?",
          a: "A lei fixa em 30 horas semanais a prestação máxima de trabalho dos fisioterapeutas e terapeutas ocupacionais.",
          source: SRC.fisio30,
        });
        break;
      case "auxTecnico": {
        const aux = roleFromSlug("auxiliar-de-enfermagem")?.floor?.value;
        const tec = roleFromSlug("tecnico-de-enfermagem")?.floor?.value;
        if (aux && tec) {
          items.push({
            q: "Qual a diferença de piso entre auxiliar e técnico de enfermagem?",
            a: `Pelo piso nacional (44 horas semanais), o auxiliar recebe ${formatBRL(aux)} (50% do piso do enfermeiro) e o técnico ${formatBRL(tec)} (70%).`,
            source: SRC.piso,
          });
        }
        break;
      }
      case "junior": {
        const jr = ref.jobs.filter((job) => /\b(jr|junior)\b/.test(norm(job.title))).length;
        if (jr > 0) {
          items.push({
            q: "Enfermeiro recém-formado consegue vaga?",
            a: `Algumas vagas são de nível júnior: neste momento, ${vagas(jr)} desta página trazem «Jr» ou «júnior» no título. Confira os requisitos de cada anúncio.`,
          });
        }
        break;
      }
      case "empregadores": {
        const top = countTop(ref.jobs.map((job) => job.company), 3);
        if (top.length > 0) {
          items.push({
            q: `Quem mais publica vagas de ${copy.metaCargo ?? copy.label.toLowerCase()} ${copy.prep} ${ref.city.name}?`,
            a: `Neste momento, as entidades com mais vagas nesta página são ${joinList(top.map(([name, count]) => `${name} (${count})`))}.`,
          });
        }
        break;
      }
      case "apoioFarmacia": {
        const titles = ref.jobs.map((job) => norm(job.title));
        const farm = titles.filter((t) => /farmaceutic/.test(t)).length;
        const aux = titles.filter((t) => /auxiliar.{0,15}farm|atendente/.test(t)).length;
        const tec = titles.filter((t) => /tecnic.{0,12}farm/.test(t)).length;
        items.push({
          q: "Esta página tem só vagas de farmacêutico?",
          a: `Não. Das ${vagas(ref.jobs.length)} desta página, ${farm.toLocaleString("pt-BR")} têm «farmacêutico» no título, ${aux.toLocaleString("pt-BR")} são de auxiliar ou atendente e ${tec.toLocaleString("pt-BR")} de técnico de farmácia; as restantes são de outros cargos do setor.`,
        });
        break;
      }
    }
  }
  return items;
}

export function faqAnswerText(item: FaqItem) {
  return item.source ? `${item.a} Fonte: ${item.source.label}.` : item.a;
}

export function buildFaqJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: faqAnswerText(item) },
    })),
  };
}
