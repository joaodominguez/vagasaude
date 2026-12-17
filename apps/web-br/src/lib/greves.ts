/**
 * Greves na saúde no Brasil: lista curada para /greves.
 *
 * Regras (não relaxar):
 * - Só factos lidos numa notícia ou nota sindical com data; cada item guarda as suas fontes.
 * - `lastConfirmed` é a data da notícia mais recente que confirma o estado. Se não encontramos nada mais novo,
 *   a página diz isso em vez de supor que a greve continua ou acabou.
 * - Revisão semanal e nas datas de `nextCheck`.
 */

export type StrikeStatus = "ongoing" | "scheduled" | "indicated" | "averted" | "suspended" | "ended";

export type StrikeSource = { label: string; url: string; published: string };

export type Strike = {
  id: string;
  union: string;
  unionFull: string;
  status: StrikeStatus;
  /** Quem é afetado, em palavras simples. */
  scope: string;
  /** Data ISO de início (ou da assembleia ou notícia que aprovou a paralisação ou o indicativo). */
  start: string;
  /** Data ISO de fim, suspensão ou acordo. */
  end?: string;
  /** Datas da paralisação marcada, em texto (ex.: «18 de dezembro de 2026»). */
  plannedDays?: string;
  /** Data da notícia mais recente que confirma o estado. */
  lastConfirmed: string;
  /** Data ISO em que voltamos a verificar. */
  nextCheck?: string;
  summary: string;
  demands: string;
  sources: StrikeSource[];
};

export type PastStrike = {
  id: string;
  period: string;
  union: string;
  what: string;
  sources: StrikeSource[];
};

export const STRIKES_PUBLISHED_AT = "2026-12-17";
export const STRIKES_CHECKED_AT = "2026-12-17";

export const STATUS_LABEL: Record<StrikeStatus, string> = {
  ongoing: "Em greve",
  scheduled: "Paralisação marcada",
  indicated: "Indicativo de greve",
  averted: "Evitada por agora",
  suspended: "Suspensa",
  ended: "Encerrada",
};

/** Ordem na página: primeiro o que afeta o atendimento agora. */
const STATUS_ORDER: Record<StrikeStatus, number> = {
  ongoing: 0,
  scheduled: 1,
  indicated: 2,
  averted: 3,
  suspended: 4,
  ended: 5,
};

const DIARIO_RIO_UPAS: StrikeSource = {
  label: "Diário do Rio: Médicos das UPAs estaduais mantêm greve e cobram solução urgente do governo do estado",
  url: "https://diariodorio.com/saude/2026/12/11/medicos-das-upas-estaduais-mantem-greve-e-cobram-solucao-urgente-do-governo-do-estado.html",
  published: "2026-12-11",
};

const FENAM_ACRITICA: StrikeSource = {
  label: "A Crítica: Fenam convoca greve nacional de médicos em 18 de dezembro contra a precarização",
  url: "https://acritica.net/saude/fenam-greve-nacional-medicos-18-dezembro-precarizacao/",
  published: "2026-12-14",
};

const SIMERS_ALEGRETE: StrikeSource = {
  label: "Alegrete Tudo: Médicos do RS entram em estado de greve e anunciam mobilização contra precarização da profissão",
  url: "https://www.alegretetudo.com.br/medicos-do-rs-entram-em-estado-de-greve-e-anunciam-mobilizacao-contra-precarizacao-da-profissao/",
  published: "2026-12-16",
};

const JAMILDO_OLINDA: StrikeSource = {
  label: "Jamildo: TJPE determina fim da greve de enfermeiros e técnicos em Olinda",
  url: "https://jamildo.com/saude-publica/tjpe-determina-fim-da-greve-de-enfermeiros-e-tecnicos-em-olinda.html",
  published: "2026-12-16",
};

const PARAUAPEBAS_SUSPENSA: StrikeSource = {
  label: "O Liberal: Parauapebas enfrenta caos na saúde, denuncia sindicato (greve dos agentes suspensa após acordo)",
  url: "https://www.oliberal.com/para/parauapebas-sob-gestao-de-aurelio-goiano-enfrenta-caos-na-saude-denuncia-sindicato-1.1164596",
  published: "2026-09-03",
};

export const CURRENT_STRIKES: Strike[] = [
  {
    id: "sinmed-rj-upas-estaduais",
    union: "Sinmed-RJ",
    unionFull: "Sindicato dos Médicos do Rio de Janeiro, UPAs estaduais",
    status: "ongoing",
    scope: "Médicos plantonistas das UPAs estaduais do Rio de Janeiro (mais de 18 unidades com mobilização).",
    start: "2026-11-30",
    lastConfirmed: "2026-12-14",
    nextCheck: "2026-12-21",
    summary:
      "A paralisação começou em 30 de novembro, depois que o plantão de 12 horas caiu de R$ 1.100 para R$ 900. Em 10 de dezembro, as empresas contratadas propuseram recompor os valores pelo IPCA, mas ainda abaixo do que se pagava antes; a proposta vai à assembleia dos médicos. O atendimento segue restrito a urgências e emergências, depois de triagem médica. O Estado diz que a Fundação Saúde recorreu ao TRT para restabelecer os serviços.",
    demands:
      "Volta dos valores anteriores dos plantões e troca do modelo de Sociedade em Conta de Participação (SCP) por vínculos pela CLT.",
    sources: [
      DIARIO_RIO_UPAS,
      {
        label: "Misturebas News: Plantões mais baratos e pagamentos atrasados, médicos articulam greve nacional para 18 de dezembro",
        url: "https://misturebas.com.br/2026/12/14/medicos-greve-nacional/",
        published: "2026-12-14",
      },
    ],
  },
  {
    id: "upa-guarus-campos",
    union: "Médicos da UPA de Guarus",
    unionFull: "UPA de Guarus, Campos dos Goytacazes (RJ)",
    status: "ongoing",
    scope: "Médicos plantonistas da UPA de Guarus, em Campos dos Goytacazes (RJ).",
    start: "2026-12-09",
    lastConfirmed: "2026-12-09",
    nextCheck: "2026-12-21",
    summary:
      "Greve por tempo indeterminado desde 9 de dezembro, com as consultas suspensas. A notícia é do próprio dia 9: não encontramos nada mais recente. O governo estadual diz que a Fundação Saúde recorreu ao TRT para restabelecer o atendimento nas 27 UPAs estaduais.",
    demands: "Fim da redução nos valores pagos aos plantonistas e do modelo de contratação por pessoa jurídica (PJ).",
    sources: [
      {
        label: "Correio da Manhã: Médicos entram em greve e suspendem atendimentos na UPA de Campos",
        url: "https://www.correiodamanha.com.br/estado-do-rio/norte-noroeste/2026/12/342225-medicos-entram-em-greve-e-suspendem-atendimentos-na-upa-de-campos.html",
        published: "2026-12-09",
      },
    ],
  },
  {
    id: "olinda-enfermagem-dez-2026",
    union: "Sismo e Seepe",
    unionFull: "Sindicato dos Servidores Municipais de Olinda e Sindicato dos Enfermeiros de Pernambuco",
    status: "ongoing",
    scope: "Enfermeiros e técnicos de enfermagem da rede municipal de saúde de Olinda (PE).",
    start: "2026-12-14",
    lastConfirmed: "2026-12-16",
    nextCheck: "2026-12-18",
    summary:
      "A greve foi aprovada em assembleia em 7 de dezembro e, segundo a imprensa, começou por volta de 14 de dezembro (a decisão judicial veio dois dias depois do início). Em 16 de dezembro o Tribunal de Justiça de Pernambuco considerou a greve abusiva, por falta de plano de contingência (previa parar 56,3% das unidades), e mandou suspendê-la, com multa de R$ 20 mil por dia para cada sindicato. Não encontramos notícia sobre se os sindicatos cumpriram a ordem.",
    demands: "Valorização profissional e reajuste; a prefeitura diz ter proposto subir o plantão de vacinação de R$ 50 para R$ 300.",
    sources: [
      JAMILDO_OLINDA,
      {
        label: "Portal de Prefeitura: TJPE determina fim da greve dos enfermeiros e técnicos de enfermagem de Olinda",
        url: "https://portaldeprefeitura.com.br/cotidiano/2026/12/17/tjpe-determina-fim-da-greve-dos-enfermeiros-e-tecnicos-de-enfermagem-de-olinda.html",
        published: "2026-12-16",
      },
    ],
  },
  {
    id: "fenam-dia-nacional-18-dez",
    union: "Fenam",
    unionFull: "Federação Nacional dos Médicos e sindicatos filiados",
    status: "scheduled",
    scope: "Médicos de todo o país; cada sindicato decide a forma de adesão (RJ, RN, PI, MA e BA já se manifestaram).",
    start: "2026-12-14",
    plannedDays: "18 de dezembro de 2026",
    lastConfirmed: "2026-12-16",
    nextCheck: "2026-12-18",
    summary:
      "A Fenam convocou um dia nacional de greve para 18 de dezembro. A forma varia: paralisação de atendimentos, manifestações, reuniões e audiências públicas, com urgência e emergência preservadas. No Rio Grande do Sul, por exemplo, os médicos vão trabalhar com braçadeira preta. Não é uma parada total garantida, e a adesão fica a cargo de cada sindicato e de cada médico.",
    demands:
      "CPI das empresas que terceirizam o trabalho médico, fim da terceirização e da pejotização, concurso público, vínculos formais, piso salarial e plano de carreira.",
    sources: [FENAM_ACRITICA, SIMERS_ALEGRETE],
  },
  {
    id: "simesp-sao-paulo-18-dez",
    union: "Simesp",
    unionFull: "Sindicato dos Médicos de São Paulo",
    status: "scheduled",
    scope: "Médicos municipais de Santo Amaro e Cidade Ademar, na zona sul da capital paulista.",
    start: "2026-12-14",
    plannedDays: "18 de dezembro de 2026, às 8h",
    lastConfirmed: "2026-12-16",
    nextCheck: "2026-12-18",
    summary:
      "A paralisação foi aprovada em assembleia em 14 de dezembro, depois de dois meses de negociação sem acordo, contra um contrato da prefeitura com a organização social INTS para mais de 40 unidades. Segundo o sindicato, o contrato prevê vínculo de dez anos, demissões, troca de vínculos por pessoa jurídica e cortes salariais de até 50%.",
    demands: "Não ao contrato de gestão com a OSS e manutenção dos vínculos e salários atuais.",
    sources: [
      {
        label: "TVT News: Médicos municipais de São Paulo fazem greve contra pejotização",
        url: "https://tvtnews.com.br/medicos-municipio-sao-paulo-greve-oss-pejotizacao/",
        published: "2026-12-16",
      },
    ],
  },
  {
    id: "simers-estado-de-greve",
    union: "Simers",
    unionFull: "Sindicato Médico do Rio Grande do Sul",
    status: "indicated",
    scope: "Médicos do Rio Grande do Sul.",
    start: "2026-12-14",
    lastConfirmed: "2026-12-16",
    nextCheck: "2026-12-18",
    summary:
      "Assembleia extraordinária de 14 de dezembro colocou os médicos gaúchos em estado de greve e levou o sindicato a aderir ao movimento nacional de 18 de dezembro. Estado de greve não significa, por si só, suspensão do atendimento; o sindicato mantém assembleia permanente.",
    demands: "Fim da precarização: vínculos precários, atrasos de pagamento, desvalorização da profissão.",
    sources: [SIMERS_ALEGRETE],
  },
  {
    id: "sinsej-joinville-hospital-sao-jose",
    union: "Sinsej",
    unionFull: "Sindicato dos Servidores Públicos de Joinville (SC)",
    status: "indicated",
    scope: "Servidores da saúde de Joinville (SC), em defesa do Hospital Municipal São José.",
    start: "2026-12-10",
    lastConfirmed: "2026-12-10",
    nextCheck: "2027-02-01",
    summary:
      "A assembleia aprovou estado de greve para toda a categoria contra o projeto 318/2026, que entregaria o hospital ao Estado e, depois, à iniciativa privada por 30 anos. Há audiência pública marcada para 1º de fevereiro de 2027. Não há paralisação marcada.",
    demands: "Retirada do projeto que estadualiza e depois privatiza o Hospital Municipal São José.",
    sources: [
      {
        label: "Sinsej: Servidores aprovam estado de greve contra a privatização do Hospital São José",
        url: "https://sinsej.org.br/2026/12/10/servidores-aprovam-estado-de-greve-contra-a-privatizacao-do-hospital-sao-jose/",
        published: "2026-12-10",
      },
    ],
  },
  {
    id: "sindisaude-rs-escala-5x2",
    union: "Sindisaúde-RS",
    unionFull: "Sindicato dos Trabalhadores da Saúde do Rio Grande do Sul",
    status: "averted",
    scope: "Cerca de 80 mil trabalhadores de hospitais e clínicas do Rio Grande do Sul.",
    start: "2026-12-09",
    end: "2026-12-11",
    lastConfirmed: "2026-12-11",
    summary:
      "Com o fim da escala 6x1, a categoria pedia 30 horas semanais em cinco jornadas de seis horas, e a possibilidade de greve ou paralisação estava em debate. Na mediação do TRT-RS de 11 de dezembro saiu uma proposta de acordo, aprovada em assembleia no mesmo dia: cobre turnos, intervalos, banco de horas, repouso semanal remunerado e auxílio-creche. O limite de 30 horas fica para a próxima data-base.",
    demands: "Jornada de 30 horas semanais em cinco dias e fim da escala 6x1 sem perdas.",
    sources: [
      {
        label: "Sul21: Negociação sobre nova jornada de trabalho é marcada por protesto de trabalhadores da saúde em Porto Alegre",
        url: "https://sul21.com.br/noticias/saude/2026/12/negociacao-sobre-nova-jornada-de-trabalho-e-marcada-por-protesto-de-trabalhadores-da-saude-em-porto-alegre/",
        published: "2026-12-09",
      },
      {
        label: "TRT-RS: mediação entre Sindisaúde/RS e Sindihospa",
        url: "https://www.trt4.jus.br/portais/trt4/modulos/noticias/51166933",
        published: "2026-12-11",
      },
    ],
  },
];

export const PAST_STRIKES_2026: PastStrike[] = [
  {
    id: "acs-parauapebas-set",
    period: "1 a 2 set",
    union: "Sindsaúde (Parauapebas, PA)",
    what: "Agentes comunitários de saúde e de combate às endemias pararam pela indenização de transporte. A greve foi suspensa no dia seguinte, depois que a prefeitura se comprometeu a mandar um projeto de lei à Câmara.",
    sources: [
      PARAUAPEBAS_SUSPENSA,
      {
        label: "JASB: Parauapebas, agentes comunitários e de endemias paralisam por falta de indenização de transporte",
        url: "https://www.jasb.com.br/2026/09/indenizacao-de-transporte.html",
        published: "2026-09-01",
      },
    ],
  },
  {
    id: "acs-rondonopolis-set",
    period: "11 set",
    union: "Sispmur (Rondonópolis, MT)",
    what: "Paralisação de 24 horas de agentes comunitários de saúde e de combate às endemias pelo Incentivo Financeiro Adicional, que o sindicato diz já ter sido repassado ao município e não aparecer nos contracheques.",
    sources: [
      {
        label: "JASB: Sem repasse do incentivo, agentes de saúde de Rondonópolis cruzam os braços",
        url: "https://www.jasb.com.br/2026/09/agentes-cruzam-os-bracos.html",
        published: "2026-09-12",
      },
    ],
  },
  {
    id: "ebserh-hubrasil",
    period: "30 mar a abr",
    union: "Sindicatos dos empregados da Ebserh / HU Brasil",
    what: "Greve nacional nos hospitais universitários federais pelo acordo coletivo 2026/2027. Terminou em abril, com acordo mediado pelo TST e reajuste de 100% do INPC.",
    sources: [
      {
        label: "Sindiserf/RS: Empregados da Ebserh entram em greve a partir de segunda",
        url: "https://sindiserfrs.org.br/2026/03/27/empregados-da-ebserh-entram-em-greve-a-partir-de-segunda/",
        published: "2026-03-27",
      },
      {
        label: "Tribuna do Planalto: Acordo no TST encerra greve na Ebserh",
        url: "https://tribunadoplanalto.com.br/acordo-tst-encerra-greve-ebserh/",
        published: "2026-04-10",
      },
    ],
  },
  {
    id: "acs-belem-fev",
    period: "fev",
    union: "Sindacs-Belém (PA)",
    what: "Agentes comunitários de saúde preparavam greve por falta do Incentivo Financeiro Adicional (dois salários mínimos). A prefeitura prometeu pagar até 13 de fevereiro e a greve foi evitada.",
    sources: [
      {
        label: "O Liberal: Após ameaça de greve, Prefeitura de Belém anuncia que pagará adicional para agentes de saúde",
        url: "https://www.oliberal.com/belem/apos-ameaca-de-greve-prefeitura-de-belem-anuncia-que-pagara-adicional-para-agentes-de-saude-1.1081664",
        published: "2026-02-06",
      },
    ],
  },
  {
    id: "residentes-hu-canoas",
    period: "29 jan a 27 fev",
    union: "Médicos residentes do HU de Canoas (RS)",
    what: "Paralisação por falta de equipes, preceptores e escalas de anestesistas. A assembleia de 27 de fevereiro votou por unanimidade pelo fim, com retorno em 28 de fevereiro.",
    sources: [
      {
        label: "Simers: Residentes encerram paralisação no HU de Canoas",
        url: "https://www.simers.org.br/noticia/residentes-encerram-paralisacao-no-hu-de-canoas",
        published: "2026-02-27",
      },
    ],
  },
  {
    id: "acs-campina-grande-jan",
    period: "9 jan",
    union: "Sindras (Campina Grande, PB)",
    what: "Cerca de 600 agentes comunitários de saúde e de combate às endemias pararam por atraso no salário de dezembro; novas paralisações ficaram previstas sempre que houver atraso.",
    sources: [
      {
        label: "Blog do Márcio Rangel: Agentes comunitários de saúde iniciam paralisação em Campina Grande por atraso salarial",
        url: "https://blogdomarciorangel.com.br/2026/01/09/agentes-comunitarios-de-saude-iniciam-paralisacao-em-campina-grande-por-atraso-salarial/",
        published: "2026-01-09",
      },
    ],
  },
];

/** Contexto do piso da enfermagem: valores, repasses federais e PEC 19. */
export const PISO_SOURCES: StrikeSource[] = [
  {
    label: "Atualidade Política: Piso da enfermagem, Ministério da Saúde revoga corte de 30% nos repasses federais e mantém financiamento",
    url: "https://www.atualidadepolitica.com.br/2026/12/piso-da-enfermagem-ministerio-da-saude.html",
    published: "2026-12-01",
  },
  {
    label: "Cofen: PEC 19 é aprovada por unanimidade na CCJ do Senado",
    url: "https://www.cofen.gov.br/pec-19-e-aprovada-por-unanimidade-na-ccj-do-senado/",
    published: "2026-04-08",
  },
];

export function sortStrikes(list: Strike[]): Strike[] {
  return [...list].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.lastConfirmed.localeCompare(a.lastConfirmed),
  );
}

/** A greve tem gente parada na data da revisão? Só uma greve em curso conta; o resto é anúncio ou passado. */
export function isRunning(strike: Strike): boolean {
  return strike.status === "ongoing";
}

/** Paralisações marcadas e indicativos: o que pode afetar o atendimento a seguir. */
export function isUpcoming(strike: Strike): boolean {
  return strike.status === "scheduled" || strike.status === "indicated";
}

/** Dias entre a última notícia que confirma o estado e a data de revisão. */
export function daysSinceConfirmed(strike: Strike, checkedAt: string = STRIKES_CHECKED_AT): number {
  const ms = Date.parse(`${checkedAt}T00:00:00Z`) - Date.parse(`${strike.lastConfirmed}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function formatStrikeDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

export function monthYear(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

/** Todas as fontes distintas, para a citação no JSON-LD. */
export function allStrikeSources(): StrikeSource[] {
  const seen = new Map<string, StrikeSource>();
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    for (const source of item.sources) if (!seen.has(source.url)) seen.set(source.url, source);
  }
  for (const source of PISO_SOURCES) if (!seen.has(source.url)) seen.set(source.url, source);
  return [...seen.values()];
}
