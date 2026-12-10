import type { Metadata } from "next";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";

const FALLBACK_METADATA: Metadata = {
  title: "Privacidade",
  description:
    "Política de privacidade e cookies do VagaSaúde: que dados recolhemos, que cookies usamos, para quê, por quanto tempo e como os recusar.",
  alternates: { canonical: "/privacidade" },
  robots: { index: true, follow: true },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("privacidade", FALLBACK_METADATA);
}

export default async function PrivacyPage() {
  const cms = await renderCmsPage("privacidade");
  if (cms) {
    return (
      <>
        <Header />
        {cms}
        <Footer />
      </>
    );
  }
  const LEGAL_OWNER = getLegal().owner;
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page">
          <p className="section-kicker">Transparência</p>
          <h1>Privacidade e cookies</h1>
          <h2>Quem é o responsável</h2>
          <p>
            O responsável pelo tratamento dos dados é a {LEGAL_OWNER.name}, NIF 513626409,
            com sede na {LEGAL_OWNER.address}, que opera o VagaSaúde sob a marca
            Quase (quase.pt). Contacto para tudo o que se segue:{" "}
            <a href="mailto:privacidade@vagasaude.pt">privacidade@vagasaude.pt</a>.
            Recolhemos apenas os dados necessários para prestar o serviço pedido.
          </p>
          <h2>Que dados tratamos, porquê e por quanto tempo</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Dados</th><th>Finalidade e base legal</th><th>Prazo</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>Email e preferências do alerta de vagas</td>
                  <td>Enviar os alertas pedidos. Base: consentimento, com dupla confirmação por email.</td>
                  <td>Até cancelares o alerta. Inscrições não confirmadas são apagadas ao fim de 30 dias.</td>
                </tr>
                <tr>
                  <td>Registos (logs) do servidor, incluindo o endereço IP</td>
                  <td>Segurança e funcionamento do site. Base: interesse legítimo.</td>
                  <td>14 dias</td>
                </tr>
                <tr>
                  <td>Contador interno de visitas</td>
                  <td>Estatísticas agregadas por dia, sem cookies nem dados pessoais.</td>
                  <td>Agregado, sem identificação</td>
                </tr>
                <tr>
                  <td>Favoritos e tema (armazenamento local)</td>
                  <td>Funcionalidade pedida por ti; ficam só no teu dispositivo.</td>
                  <td>Até os apagares</td>
                </tr>
                <tr>
                  <td>Cookies de análise (Google Analytics e Microsoft Clarity)</td>
                  <td>Medir e melhorar o serviço; no Clarity, mapas de cliques e gravações anónimas de navegação, com o texto dos formulários (por exemplo, o email dos alertas) ocultado. Base: consentimento (só se aceitares).</td>
                  <td>Ver tabela abaixo</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Não vendemos dados pessoais nem os partilhamos para publicidade de
            terceiros. Os emails dos alertas medem aberturas e cliques para
            melhorarmos o serviço.
          </p>
          <h2>Estatísticas internas (sem cookies)</h2>
          <p>
            Contamos visitas e ações (por exemplo, subscrições de alertas ou
            cliques em «candidatar») com um contador próprio, anónimo e
            agregado por dia. Não usa cookies, não guarda nada no teu
            dispositivo nem guarda endereços IP. Funciona sempre, mesmo que
            recuses a análise com cookies.
          </p>
          <h2 id="cookies">Cookies e armazenamento local</h2>
          <p>
            Além das estatísticas internas, só medimos a utilização com o
            Google Analytics 4 (Google Ireland Ltd.) e o Microsoft Clarity
            (Microsoft Ireland Operations Limited) se aceitares. Não usamos
            cookies de publicidade nem de personalização de anúncios: no Google
            Consent Mode, <em>ad_storage</em>, <em>ad_user_data</em> e{" "}
            <em>ad_personalization</em> ficam sempre negados.
          </p>
          <h3>Necessários (não precisam de consentimento)</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Tipo</th>
                  <th>Finalidade</th>
                  <th>Duração</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>vs_consent</td>
                  <td>Cookie própria</td>
                  <td>Guarda a tua escolha sobre cookies, para não voltar a perguntar.</td>
                  <td>13 meses</td>
                </tr>
                <tr>
                  <td>vagasaude-theme</td>
                  <td>localStorage próprio</td>
                  <td>Lembra o tema claro ou escuro.</td>
                  <td>Até o apagares</td>
                </tr>
                <tr>
                  <td>vagasaude-favorites</td>
                  <td>localStorage próprio</td>
                  <td>
                    Guarda no teu navegador as vagas que marcas como favoritas.
                    Não são enviadas para os nossos servidores.
                  </td>
                  <td>Até o apagares</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3>Análise (só com o teu consentimento)</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Fornecedor</th>
                  <th>Finalidade</th>
                  <th>Duração</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>_ga</td>
                  <td>Google Analytics 4</td>
                  <td>Distingue visitantes de forma anónima para estatísticas.</td>
                  <td>2 anos</td>
                </tr>
                <tr>
                  <td>_ga_&lt;ID&gt;</td>
                  <td>Google Analytics 4</td>
                  <td>Mantém o estado da sessão.</td>
                  <td>2 anos</td>
                </tr>
                <tr>
                  <td>_clck</td>
                  <td>Microsoft Clarity (Microsoft Ireland Operations Limited)</td>
                  <td>Distingue visitantes de forma pseudonimizada entre visitas.</td>
                  <td>1 ano</td>
                </tr>
                <tr>
                  <td>_clsk</td>
                  <td>Microsoft Clarity (Microsoft Ireland Operations Limited)</td>
                  <td>Junta as páginas vistas na mesma sessão.</td>
                  <td>1 dia</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Estas cookies só são gravadas depois de carregares em «Aceitar».
            Nenhum script da Google nem da Microsoft é carregado antes de
            aceitares (nem se recusares): o navegador não as contacta e não
            recebem o teu endereço IP nem outros dados técnicos. O Microsoft
            Clarity mostra-nos de forma anónima como as páginas são usadas
            (cliques, deslocamento e movimentos); o texto escrito nos
            formulários é ocultado antes do envio. O Google pode tratar dados fora do Espaço Económico
            Europeu, ao abrigo do Quadro de Privacidade de Dados UE-EUA ou de
            cláusulas contratuais-tipo. Mais informação na{" "}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              política de privacidade da Google
            </a>
            {" "}e na{" "}
            <a
              href="https://privacy.microsoft.com/privacystatement"
              target="_blank"
              rel="noopener noreferrer"
            >
              declaração de privacidade da Microsoft
            </a>
            . As durações são as indicadas pelo fornecedor e podem mudar.
          </p>
          <p>
            <strong>Como recusar ou retirar o consentimento:</strong> em
            qualquer altura, em <CookieSettingsButton className="link-button" />
            {" "}(também no rodapé de todas as páginas). Ao recusar, apagamos as
            cookies do Google Analytics e do Microsoft Clarity e deixamos de as gravar. A tua escolha é
            guardada durante 13 meses. Podes ainda bloquear ou apagar cookies
            nas definições do navegador.
          </p>
          <h2>Subcontratantes e transferências</h2>
          <ul>
            <li>netcup GmbH (alojamento do servidor, Alemanha, UE).</li>
            <li>Cloudflare (rede de distribuição e segurança, EUA; Quadro de Privacidade de Dados UE-EUA e cláusulas contratuais-tipo).</li>
            <li>Resend (envio de emails, EUA; Quadro de Privacidade de Dados UE-EUA e cláusulas contratuais-tipo).</li>
            <li>Google Ireland / Google LLC (Google Analytics 4), só se aceitares a análise.</li>
            <li>Microsoft Ireland Operations Limited / Microsoft Corporation (Microsoft Clarity: mapas de cliques e gravações anónimas de navegação), só se aceitares a análise; pode implicar transferência para os EUA ao abrigo do Quadro de Privacidade de Dados UE-EUA e/ou de cláusulas contratuais-tipo.</li>
          </ul>
          <h2>Os teus direitos</h2>
          <p>
            Podes pedir acesso, retificação, apagamento, oposição, portabilidade
            e retirar o consentimento a qualquer momento, através de{" "}
            <a href="mailto:privacidade@vagasaude.pt">privacidade@vagasaude.pt</a>
            {" "}(os alertas têm também ligação de cancelamento em cada email).
            Tens ainda direito a apresentar queixa à{" "}
            <a href="https://www.cnpd.pt" target="_blank" rel="noopener noreferrer">
              CNPD (Comissão Nacional de Proteção de Dados)
            </a>
            .
          </p>
          <h2>Candidaturas</h2>
          <p>
            As candidaturas são feitas nos sites das entidades empregadoras. O
            VagaSaúde não recebe nem guarda currículos.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
