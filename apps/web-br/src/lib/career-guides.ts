/**
 * E14b (03/12): guias de carreira («como ser …») para as 5 profissões de saúde com mais procura no Brasil.
 * Intenção diferente das páginas existentes: /vagas/<profissão> (lista de vagas) e /salarios/<função> (salários) —
 * o guia explica o que faz, a formação, o registro no conselho e resume o salário com link para o observatório.
 * Os números das vagas vêm do catálogo do dia (computeGuideStats, função pura); os factos legais têm fonte oficial.
 */
import { SOURCES as SALARY_SOURCES, type OfficialSource } from "@/lib/salary-tables";

export const GUIDES_PATH = "/guias";
/** Última revisão do texto (atualizar quando o conteúdo mudar). */
export const GUIDES_UPDATED = "2026-12-03";

export const GUIDE_SOURCES = {
  lei7498: { label: "Lei 7.498/1986 (exercício da enfermagem)", url: "https://www.planalto.gov.br/ccivil_03/leis/l7498.htm" },
  lei14434: SALARY_SOURCES.lei14434,
  stf: SALARY_SOURCES.stf,
  cartilhaPiso: {
    label: "Ministério da Saúde — Cartilha do Piso da Enfermagem (2026)",
    url: "https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/cartilhas/2026/cartilha-piso-da-enfermagem.pdf",
  },
  cnct: {
    label: "Parecer CNE/CEB nº 2/2016 (Catálogo Nacional de Cursos Técnicos: Técnico em Enfermagem, 1.200 h)",
    url: "https://www.gov.br/mec/pt-br/cne/pdf/pareceres-do-cne/ceb/2016/cne_ceb_parecer_n02_2016.pdf",
  },
  cnes4: {
    label: "Resolução CNE/CES nº 4/2009 (carga horária mínima: Enfermagem, Farmácia e Fisioterapia, 4.000 h)",
    url: "https://abmes.org.br/public/arquivos/legislacoes/Resolucao-cne-ces-004-2009-04-06.pdf",
  },
  lei3820: { label: "Lei 3.820/1960 (Conselhos Federal e Regionais de Farmácia)", url: "https://www.planalto.gov.br/ccivil_03/leis/l3820.htm" },
  del938: {
    label: "Decreto-Lei 938/1969 (profissão de fisioterapeuta)",
    url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/1965-1988/del0938.htm",
  },
  lei6316: { label: "Lei 6.316/1975 (COFFITO e CREFITOs)", url: "https://www.planalto.gov.br/ccivil_03/leis/1970-1979/l6316.htm" },
  coffito627: {
    label: "Resolução COFFITO nº 627/2025 (especialidades da Fisioterapia e Registro de Qualificação de Especialista)",
    url: "https://www.coffito.gov.br/nsite/?p=35510",
  },
  ebserh: SALARY_SOURCES.ebserhAssistencial,
} satisfies Record<string, OfficialSource>;

type Src = keyof typeof GUIDE_SOURCES;

export type GuideContext = {
  count: number;
  states: Array<{ label: string; count: number; href: string | null }>;
  cities: Array<{ label: string; count: number }>;
  employers: Array<{ label: string; count: number }>;
  jobsHref: string;
  salaryHref: string | null;
  salary: { count: number; median: number; p25: number; p75: number } | null;
  /** Só no guia do auxiliar: vagas abertas de técnico, para comparar. */
  technicianCount?: number;
};

export type GuideSection = { h2: string; paragraphs: string[]; sources: Src[] };
export type CareerGuide = {
  slug: string;
  /** Slug da função no observatório (/salarios/<slug>) e no SALARY_ROLES. */
  roleSlug: string;
  /** Profissão da taxonomia de categorias (landing /vagas/<…>). */
  profession: string;
  label: string;
  title: string;
  h1: string;
  description: string;
  sections: (ctx: GuideContext) => GuideSection[];
  faq: (ctx: GuideContext) => Array<{ q: string; a: string }>;
};

const brl = (n: number) => `R$ ${Math.round(n).toLocaleString("pt-BR")}`;
const int = (n: number) => n.toLocaleString("pt-BR");
function list(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/** Frases com os números das nossas vagas (iguais em todos os guias). */
function jobsParagraphs(ctx: GuideContext, label: string): string[] {
  if (ctx.count === 0) return [`Hoje não há vagas abertas de ${label} no VagaSaúde. Crie um alerta para receber as próximas.`];
  const out = [`Hoje há ${int(ctx.count)} ${ctx.count === 1 ? "vaga aberta" : "vagas abertas"} de ${label} no VagaSaúde.`];
  if (ctx.states.length) out.push(`Os estados com mais vagas são ${list(ctx.states.slice(0, 5).map((s) => `${s.label} (${int(s.count)})`))}.`);
  if (ctx.cities.length) out.push(`Entre as cidades, destacam-se ${list(ctx.cities.slice(0, 5).map((c) => `${c.label} (${int(c.count)})`))}.`);
  if (ctx.employers.length) out.push(`Quem mais contrata agora: ${list(ctx.employers.slice(0, 3).map((e) => `${e.label} (${int(e.count)})`))}.`);
  return out;
}

function salaryAnnounced(ctx: GuideContext, label: string): string[] {
  if (!ctx.salary) return [];
  return [
    `Nos anúncios de ${label} com salário reunidos pelo VagaSaúde nos últimos 180 dias (${int(ctx.salary.count)} anúncios), o valor mediano é ${brl(ctx.salary.median)} por mês; metade fica entre ${brl(ctx.salary.p25)} e ${brl(ctx.salary.p75)}. Veja o detalhe por estado e por empregador no observatório de salários.`,
  ];
}

const PISO_STATUS =
  "O STF decidiu em 2023 que, no setor privado, o piso passa por negociação coletiva (sem acordo, vale a lei) e que, nos estados e municípios, depende dos repasses federais; o julgamento definitivo da ação (ADI 7.222) voltou ao Plenário em outubro de 2026. Em jornadas menores que 44 horas semanais, o valor é proporcional.";


/** Conselhos práticos (sem números nem afirmações legais) para quem está começando. */
function firstSteps(label: string, extra: string[], sources: Src[] = []): GuideSection {
  return {
    h2: `Primeiros passos como ${label}`,
    paragraphs: [
      `Com o registro no conselho em dia, o currículo de ${label} deve mostrar logo no topo a formação, o número de inscrição e os setores onde já trabalhou ou estagiou. Recrutadores de saúde olham primeiro para experiência em setores específicos e para a disponibilidade de horários (escalas, plantões, fins de semana).`,
      ...extra,
      "Para não perder oportunidades, vale criar alertas de vagas por profissão e estado e acompanhar os editais de concursos e processos seletivos da sua região: no setor público, as inscrições têm prazo curto e exigem a documentação completa.",
    ],
    sources,
  };
}

export const CAREER_GUIDES: CareerGuide[] = [
  {
    slug: "como-ser-tecnico-de-enfermagem",
    roleSlug: "tecnico-de-enfermagem",
    profession: "Técnico de Enfermagem",
    label: "técnico de enfermagem",
    title: "Como ser técnico de enfermagem: curso, COREN, salário e vagas",
    h1: "Como ser técnico de enfermagem",
    description:
      "O que faz o técnico de enfermagem, quanto tempo dura o curso, como se inscrever no COREN, o piso salarial e onde há vagas abertas hoje no Brasil.",
    sections: (ctx) => [
      {
        h2: "O que faz um técnico de enfermagem",
        paragraphs: [
          "O técnico de enfermagem exerce uma atividade de nível médio: acompanha e executa o trabalho de enfermagem em grau auxiliar, participa do planejamento da assistência e trabalha sob a supervisão do enfermeiro, como define a Lei 7.498/1986.",
          "No dia a dia, isso significa cuidar diretamente do paciente: sinais vitais, administração de medicação prescrita, curativos, higiene e conforto, preparação para exames e registro do que foi feito. Os locais de trabalho mais comuns são hospitais, pronto-atendimentos e UPAs, clínicas de hemodiálise, atendimento domiciliar (home care) e instituições de longa permanência para idosos.",
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Formação: o curso técnico em enfermagem",
        paragraphs: [
          "Para ser técnico é preciso concluir um curso técnico em enfermagem reconhecido. O Catálogo Nacional de Cursos Técnicos do MEC fixa uma carga horária mínima de 1.200 horas para a habilitação, à qual se soma o estágio supervisionado. A duração total depende da escola e do formato (durante ou depois do ensino médio).",
          "Antes de se matricular, confirme que a escola e o curso são autorizados pelo sistema de ensino do seu estado: sem isso, o diploma não serve para a inscrição no COREN.",
        ],
        sources: ["cnct"],
      },
      {
        h2: "Inscrição no COREN",
        paragraphs: [
          "A enfermagem só pode ser exercida por quem está legalmente habilitado e inscrito no Conselho Regional de Enfermagem (COREN) da região onde trabalha (Lei 7.498/1986, art. 2º). Com o diploma em mãos, a inscrição é feita no COREN do seu estado, que lista os documentos e taxas no próprio site.",
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Salário de técnico de enfermagem",
        paragraphs: [
          `O piso nacional do técnico de enfermagem é 70% do piso do enfermeiro: ${brl(3325)} por mês para 44 horas semanais (Lei 14.434/2022). ${PISO_STATUS}`,
          `Como referência no setor público federal, o último concurso nacional da Ebserh (hospitais universitários) prevê ${brl(4060.72)} iniciais para técnico em enfermagem com 36 horas semanais.`,
          ...salaryAnnounced(ctx, "técnico de enfermagem"),
        ],
        sources: ["lei14434", "stf", "cartilhaPiso", "ebserh"],
      },
      { h2: "Onde há vagas de técnico de enfermagem", paragraphs: jobsParagraphs(ctx, "técnico de enfermagem"), sources: [] },
      firstSteps("técnico de enfermagem", ["No começo, setores como clínica médica, internação e atendimento domiciliar costumam aceitar profissionais com menos experiência; UTI, centro cirúrgico e hemodiálise pedem, em geral, experiência ou curso específico. Cursos livres de atualização (por exemplo, em urgência e emergência) ajudam a abrir portas nesses setores."]),
    ],
    faq: (ctx) => [
      { q: "Quanto tempo dura o curso de técnico de enfermagem?", a: "O MEC fixa um mínimo de 1.200 horas de curso, mais o estágio supervisionado. A duração total varia conforme a escola e o formato do curso." },
      { q: "Técnico de enfermagem precisa de COREN?", a: "Sim. Para trabalhar é obrigatório estar inscrito no COREN do estado onde você atua (Lei 7.498/1986)." },
      { q: "Qual é o piso salarial do técnico de enfermagem?", a: `${brl(3325)} por mês para 44 horas semanais, 70% do piso do enfermeiro (Lei 14.434/2022), com as regras de aplicação definidas pelo STF.` },
      {
        q: "Tem vaga de técnico de enfermagem hoje?",
        a: ctx.count > 0 ? `Sim: ${int(ctx.count)} vagas abertas no VagaSaúde hoje${ctx.states[0] ? `, a maioria em ${ctx.states[0].label}` : ""}.` : "Hoje não há vagas abertas; crie um alerta gratuito para receber as próximas.",
      },
    ],
  },
  {
    slug: "como-ser-enfermeiro",
    roleSlug: "enfermeiro",
    profession: "Enfermagem",
    label: "enfermeiro",
    title: "Como ser enfermeiro: graduação, COREN, salário e vagas",
    h1: "Como ser enfermeiro",
    description:
      "O que faz o enfermeiro, a graduação em Enfermagem, a inscrição no COREN, o piso salarial de R$ 4.750 e onde há vagas de enfermeiro abertas hoje no Brasil.",
    sections: (ctx) => [
      {
        h2: "O que faz um enfermeiro",
        paragraphs: [
          "O enfermeiro é o profissional de nível superior da equipe de enfermagem. Pela Lei 7.498/1986, cabem-lhe, entre outras atividades, a direção e a chefia do serviço de enfermagem, o planejamento e a avaliação da assistência, a consulta de enfermagem, a prescrição da assistência de enfermagem e os cuidados de maior complexidade técnica.",
          "Trabalha em hospitais (internação, UTI, centro cirúrgico, pronto-socorro), na atenção primária (UBS e Estratégia Saúde da Família), em clínicas, home care, auditoria, gestão e ensino.",
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Formação: graduação em Enfermagem",
        paragraphs: [
          "É preciso concluir o bacharelado em Enfermagem. As regras do Conselho Nacional de Educação fixam uma carga horária mínima de 4.000 horas para o curso presencial. Depois da graduação, muitos enfermeiros fazem residência ou especialização (UTI, obstetrícia, saúde da família, entre outras).",
        ],
        sources: ["cnes4"],
      },
      {
        h2: "Inscrição no COREN",
        paragraphs: [
          "Como toda a equipe de enfermagem, o enfermeiro só pode exercer a profissão inscrito no COREN da região onde trabalha (Lei 7.498/1986, art. 2º). O pedido é feito no COREN do seu estado com o diploma e os documentos que o conselho indica.",
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Salário de enfermeiro",
        paragraphs: [
          `O piso nacional do enfermeiro é ${brl(4750)} por mês para 44 horas semanais (Lei 14.434/2022). ${PISO_STATUS}`,
          `No setor público federal, o último concurso nacional da Ebserh prevê ${brl(8345.74)} iniciais para enfermeiro com 36 horas semanais.`,
          ...salaryAnnounced(ctx, "enfermeiro"),
        ],
        sources: ["lei14434", "stf", "cartilhaPiso", "ebserh"],
      },
      { h2: "Onde há vagas de enfermeiro", paragraphs: jobsParagraphs(ctx, "enfermeiro"), sources: [] },
      firstSteps("enfermeiro", ["Muitas vagas de enfermeiro pedem experiência em um setor específico ou especialização; a residência em enfermagem e os programas de trainee de grandes grupos hospitalares são caminhos comuns para quem acabou de se formar. Na atenção primária, os processos seletivos municipais são uma porta de entrada frequente."]),
    ],
    faq: (ctx) => [
      { q: "Quanto tempo leva para ser enfermeiro?", a: "É preciso concluir o bacharelado em Enfermagem, com carga horária mínima de 4.000 horas, e depois se inscrever no COREN." },
      { q: "Qual é o piso salarial do enfermeiro?", a: `${brl(4750)} por mês para 44 horas semanais (Lei 14.434/2022), com as regras de aplicação definidas pelo STF.` },
      { q: "Qual a diferença entre enfermeiro e técnico de enfermagem?", a: "O enfermeiro tem curso superior e responde pelo planejamento e pela supervisão da assistência; o técnico tem formação de nível médio e atua sob a supervisão do enfermeiro." },
      {
        q: "Tem vaga de enfermeiro hoje?",
        a: ctx.count > 0 ? `Sim: ${int(ctx.count)} vagas abertas no VagaSaúde hoje${ctx.states[0] ? `, a maioria em ${ctx.states[0].label}` : ""}.` : "Hoje não há vagas abertas; crie um alerta gratuito para receber as próximas.",
      },
    ],
  },
  {
    slug: "como-ser-auxiliar-de-enfermagem",
    roleSlug: "auxiliar-de-enfermagem",
    profession: "Auxiliar de Enfermagem",
    label: "auxiliar de enfermagem",
    title: "Como ser auxiliar de enfermagem: curso, COREN, salário e vagas",
    h1: "Como ser auxiliar de enfermagem",
    description:
      "O que faz o auxiliar de enfermagem, a formação, a inscrição no COREN, o piso salarial e onde há vagas de auxiliar de enfermagem abertas hoje no Brasil.",
    sections: (ctx) => [
      {
        h2: "O que faz um auxiliar de enfermagem",
        paragraphs: [
          "O auxiliar de enfermagem exerce atividades de nível médio, de natureza repetitiva, nos serviços auxiliares de enfermagem e sob a supervisão do enfermeiro, como define a Lei 7.498/1986: cuidados de higiene e conforto, observação e registro de sinais e sintomas, administração de medicação prescrita e apoio à equipe.",
          "Trabalha sobretudo em hospitais, clínicas, instituições de longa permanência para idosos e atendimento domiciliar.",
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Formação e inscrição no COREN",
        paragraphs: [
          "É preciso concluir um curso de auxiliar de enfermagem reconhecido pelo sistema de ensino e se inscrever no COREN do estado onde vai trabalhar: sem a inscrição, não é permitido exercer (Lei 7.498/1986, art. 2º). Antes de se matricular, confirme com o COREN do seu estado que o curso é aceito para a inscrição.",
          ...(ctx.technicianCount != null && ctx.count >= 0
            ? [`Vale olhar o mercado antes de escolher: hoje há ${int(ctx.count)} vagas de auxiliar e ${int(ctx.technicianCount)} de técnico de enfermagem no VagaSaúde. Quem já é auxiliar pode completar a formação de técnico.`]
            : []),
        ],
        sources: ["lei7498"],
      },
      {
        h2: "Salário de auxiliar de enfermagem",
        paragraphs: [
          `O piso nacional do auxiliar de enfermagem é 50% do piso do enfermeiro: ${brl(2375)} por mês para 44 horas semanais (Lei 14.434/2022). ${PISO_STATUS}`,
          ...salaryAnnounced(ctx, "auxiliar de enfermagem"),
        ],
        sources: ["lei14434", "stf", "cartilhaPiso"],
      },
      { h2: "Onde há vagas de auxiliar de enfermagem", paragraphs: jobsParagraphs(ctx, "auxiliar de enfermagem"), sources: [] },
      firstSteps("auxiliar de enfermagem", ["Instituições de longa permanência para idosos, clínicas e atendimento domiciliar são áreas onde o auxiliar costuma encontrar mais oportunidades. Se o objetivo é trabalhar em hospital, completar a formação de técnico amplia bastante as vagas disponíveis."]),
    ],
    faq: (ctx) => [
      { q: "Auxiliar de enfermagem precisa de COREN?", a: "Sim. Só pode trabalhar quem está inscrito no COREN do estado onde atua (Lei 7.498/1986)." },
      { q: "Qual é o piso salarial do auxiliar de enfermagem?", a: `${brl(2375)} por mês para 44 horas semanais, 50% do piso do enfermeiro (Lei 14.434/2022).` },
      { q: "Qual a diferença entre auxiliar e técnico de enfermagem?", a: "Os dois são de nível médio e trabalham sob supervisão do enfermeiro; o técnico tem formação mais longa (curso técnico de 1.200 horas no mínimo) e participa também do planejamento da assistência." },
      {
        q: "Tem vaga de auxiliar de enfermagem hoje?",
        a: ctx.count > 0 ? `Sim: ${int(ctx.count)} vagas abertas no VagaSaúde hoje.` : "Hoje não há vagas abertas; crie um alerta gratuito para receber as próximas.",
      },
    ],
  },
  {
    slug: "como-ser-farmaceutico",
    roleSlug: "farmaceutico",
    profession: "Farmácia",
    label: "farmacêutico",
    title: "Como ser farmacêutico: graduação, CRF, salário e vagas",
    h1: "Como ser farmacêutico",
    description:
      "O que faz o farmacêutico, a graduação em Farmácia, a inscrição no CRF, referências de salário e onde há vagas de farmacêutico abertas hoje no Brasil.",
    sections: (ctx) => [
      {
        h2: "O que faz um farmacêutico",
        paragraphs: [
          "O farmacêutico é o profissional de nível superior responsável pelo medicamento: dispensação e orientação ao paciente em farmácias e drogarias, farmácia hospitalar (controle de estoque, fracionamento, farmácia clínica), análises clínicas, indústria, vigilância sanitária e assuntos regulatórios.",
          "Nas farmácias e drogarias, o farmacêutico costuma ser o responsável técnico do estabelecimento, e é por isso que as grandes redes estão entre os maiores empregadores.",
        ],
        sources: [],
      },
      {
        h2: "Formação e inscrição no CRF",
        paragraphs: [
          "É preciso concluir o bacharelado em Farmácia, com carga horária mínima de 4.000 horas definida pelo Conselho Nacional de Educação.",
          "Para exercer, o farmacêutico se inscreve no Conselho Regional de Farmácia (CRF) do seu estado. Os conselhos federal e regionais foram criados pela Lei 3.820/1960 para zelar pela ética e fiscalizar o exercício profissional.",
        ],
        sources: ["cnes4", "lei3820"],
      },
      {
        h2: "Salário de farmacêutico",
        paragraphs: [
          "Não existe um piso nacional fixado em lei para o farmacêutico: os pisos são definidos em convenções coletivas, por estado e por setor (comércio, hospitais, indústria). Confira a convenção do sindicato da sua região.",
          `Como referência no setor público federal, o último concurso nacional da Ebserh prevê ${brl(7859.09)} iniciais para farmacêutico com 40 horas semanais.`,
          ...salaryAnnounced(ctx, "farmacêutico"),
        ],
        sources: ["ebserh"],
      },
      { h2: "Onde há vagas de farmacêutico", paragraphs: jobsParagraphs(ctx, "farmacêutico"), sources: [] },
      firstSteps("farmacêutico", ["Drogarias e redes de farmácias são a porta de entrada mais comum, inclusive com programas de trainee; farmácia hospitalar, análises clínicas e indústria pedem, em geral, estágio ou especialização na área. Conhecer o sistema de gestão da farmácia e as rotinas de medicamentos controlados é um diferencial no currículo.", "Também vale acompanhar as áreas em crescimento: farmácia clínica (acompanhamento de pacientes), serviços farmacêuticos nas drogarias e cuidado de pacientes crônicos."]),
    ],
    faq: (ctx) => [
      { q: "Farmacêutico precisa de registro no CRF?", a: "Sim. Para exercer, é preciso estar inscrito no Conselho Regional de Farmácia do seu estado (sistema criado pela Lei 3.820/1960)." },
      { q: "Existe piso nacional para farmacêutico?", a: "Não há piso nacional em lei; os valores são definidos em convenções coletivas por estado e setor." },
      { q: "Quanto tempo dura a faculdade de Farmácia?", a: "O bacharelado em Farmácia tem carga horária mínima de 4.000 horas." },
      {
        q: "Tem vaga de farmacêutico hoje?",
        a: ctx.count > 0 ? `Sim: ${int(ctx.count)} vagas abertas no VagaSaúde hoje${ctx.employers[0] ? `; quem mais contrata agora é ${ctx.employers[0].label}` : ""}.` : "Hoje não há vagas abertas; crie um alerta gratuito para receber as próximas.",
      },
    ],
  },
  {
    slug: "como-ser-fisioterapeuta",
    roleSlug: "fisioterapeuta",
    profession: "Fisioterapia",
    label: "fisioterapeuta",
    title: "Como ser fisioterapeuta: graduação, CREFITO, salário e vagas",
    h1: "Como ser fisioterapeuta",
    description:
      "O que faz o fisioterapeuta, a graduação em Fisioterapia, a inscrição no CREFITO, referências de salário e onde há vagas de fisioterapeuta abertas hoje.",
    sections: (ctx) => [
      {
        h2: "O que faz um fisioterapeuta",
        paragraphs: [
          "A fisioterapia é uma profissão de nível superior. Pelo Decreto-Lei 938/1969, é atividade privativa do fisioterapeuta executar métodos e técnicas fisioterápicos com a finalidade de restaurar, desenvolver e conservar a capacidade física do paciente.",
          "O fisioterapeuta trabalha em hospitais (incluindo UTI e reabilitação respiratória), clínicas de reabilitação e ortopedia, atendimento domiciliar, instituições de longa permanência, esporte e saúde do trabalhador.",
        ],
        sources: ["del938"],
      },
      {
        h2: "Formação e inscrição no CREFITO",
        paragraphs: [
          "É preciso concluir o bacharelado em Fisioterapia, com carga horária mínima de 4.000 horas definida pelo Conselho Nacional de Educação.",
          "Para exercer, o fisioterapeuta se inscreve no Conselho Regional de Fisioterapia e Terapia Ocupacional (CREFITO) da sua região. O COFFITO e os CREFITOs foram criados pela Lei 6.316/1975 para fiscalizar a profissão.",
        ],
        sources: ["cnes4", "lei6316"],
      },
      {
        h2: "Salário de fisioterapeuta",
        paragraphs: [
          "Não existe piso nacional fixado em lei para o fisioterapeuta: os valores dependem de convenções coletivas e do tipo de vínculo (CLT, autônomo, PJ).",
          `Como referência no setor público federal, o último concurso nacional da Ebserh prevê ${brl(5894.31)} iniciais para fisioterapeuta com 30 horas semanais.`,
          ...salaryAnnounced(ctx, "fisioterapeuta"),
        ],
        sources: ["ebserh"],
      },
      { h2: "Onde há vagas de fisioterapeuta", paragraphs: jobsParagraphs(ctx, "fisioterapeuta"), sources: [] },
      firstSteps("fisioterapeuta", ["Clínicas de reabilitação, atendimento domiciliar e instituições de longa permanência costumam ser as primeiras oportunidades; hospitais e UTIs pedem, em geral, residência ou especialização em fisioterapia respiratória ou intensiva. Muitos fisioterapeutas combinam um vínculo CLT com atendimentos como autônomo, por isso vale entender as regras de cada tipo de contrato.", "As especialidades reconhecidas pelo COFFITO — entre elas Fisioterapia Traumato-Ortopédica, Fisioterapia Neurofuncional e Fisioterapia Respiratória (Resolução COFFITO nº 627/2025) — ajudam a definir a área de atuação e aparecem com frequência nos requisitos das vagas."], ["coffito627"]),
    ],
    faq: (ctx) => [
      { q: "Fisioterapeuta precisa de CREFITO?", a: "Sim. Para exercer, é preciso estar inscrito no CREFITO da sua região (Lei 6.316/1975)." },
      { q: "Quanto tempo dura a faculdade de Fisioterapia?", a: "O bacharelado em Fisioterapia tem carga horária mínima de 4.000 horas." },
      { q: "Existe piso nacional para fisioterapeuta?", a: "Não há piso nacional fixado em lei; os valores dependem de convenções coletivas e do tipo de vínculo." },
      {
        q: "Tem vaga de fisioterapeuta hoje?",
        a: ctx.count > 0 ? `Sim: ${int(ctx.count)} vagas abertas no VagaSaúde hoje${ctx.states[0] ? `, a maioria em ${ctx.states[0].label}` : ""}.` : "Hoje não há vagas abertas; crie um alerta gratuito para receber as próximas.",
      },
    ],
  },
];

export function guideBySlug(slug: string): CareerGuide | null {
  return CAREER_GUIDES.find((g) => g.slug === slug) ?? null;
}

/** Guia da profissão da landing (/vagas/<profissão>) ou da função do observatório (/salarios/<função>). */
export function guideForProfession(profession: string | null | undefined): CareerGuide | null {
  return CAREER_GUIDES.find((g) => g.profession === profession) ?? null;
}
export function guideForRole(roleSlug: string): CareerGuide | null {
  return CAREER_GUIDES.find((g) => g.roleSlug === roleSlug) ?? null;
}
export function guidePath(guide: CareerGuide) {
  return `${GUIDES_PATH}/${guide.slug}`;
}

const ANONYMOUS_RE = /anunciante|confidencial|sigilos|n[aã]o divulgad|n[aã]o informad/i;

type StatJob = { title: string; district: string; city: string; company: string };

function top(map: Map<string, number>, n: number) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([label, count]) => ({ label, count }));
}

/** Números do guia a partir do catálogo do dia. Função pura (testes em career-guides.test.ts). */
export function computeGuideStats(jobs: StatJob[], matches: (title: string) => boolean) {
  const mine = jobs.filter((job) => matches(job.title));
  const states = new Map<string, number>();
  const cities = new Map<string, number>();
  const employers = new Map<string, number>();
  for (const job of mine) {
    if (job.district) states.set(job.district, (states.get(job.district) ?? 0) + 1);
    if (job.city && job.city !== job.district) cities.set(job.city, (cities.get(job.city) ?? 0) + 1);
    if (job.company && !ANONYMOUS_RE.test(job.company)) employers.set(job.company, (employers.get(job.company) ?? 0) + 1);
  }
  return { count: mine.length, states: top(states, 5), cities: top(cities, 5), employers: top(employers, 3) };
}
