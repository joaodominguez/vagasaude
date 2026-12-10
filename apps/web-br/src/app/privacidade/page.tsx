import type { Metadata } from "next";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";

const FALLBACK_METADATA: Metadata = {
  title: "Privacidade",
  description:
    "Política de privacidade e cookies do VagaSaúde: quais dados coletamos, quais cookies usamos, para quê, por quanto tempo e como recusá-los.",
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
            O controlador dos dados é a {LEGAL_OWNER.name}, NIF 513626409 (Portugal),
            com sede na {LEGAL_OWNER.address}, que opera o VagaSaúde sob a marca
            Quase (quase.pt). Contato para tudo o que segue:{" "}
            <a href="mailto:privacidade@vagasaude.com.br">privacidade@vagasaude.com.br</a>.
            Coletamos apenas os dados necessários para prestar o serviço solicitado.
          </p>
          <h2>Quais dados tratamos, por quê e por quanto tempo</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Dados</th><th>Finalidade e base legal</th><th>Prazo</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>E-mail e preferências do alerta de vagas</td>
                  <td>Enviar os alertas solicitados. Base: consentimento, com dupla confirmação por e-mail.</td>
                  <td>Até você cancelar o alerta. Inscrições não confirmadas são apagadas após 30 dias.</td>
                </tr>
                <tr>
                  <td>Registros (logs) do servidor, incluindo o endereço IP</td>
                  <td>Segurança e funcionamento do site. Base: cumprimento do Marco Civil da Internet (Lei 12.965/2014, art. 15), que obriga a guardar os registros de acesso por 6 meses, em ambiente controlado e seguro.</td>
                  <td>6 meses</td>
                </tr>
                <tr>
                  <td>Contador interno de visitas</td>
                  <td>Estatísticas agregadas por dia, sem cookies nem dados pessoais.</td>
                  <td>Agregado, sem identificação</td>
                </tr>
                <tr>
                  <td>Respostas anônimas de salário (páginas de salários)</td>
                  <td>Mostrar a mediana dos salários informados por profissionais. Guardamos só função, estado, setor, faixa de experiência, valor e dia; sem nome, e-mail nem IP. Só publicamos valores agregados com 5 ou mais respostas. Base: legítimo interesse, com participação voluntária.</td>
                  <td>12 meses</td>
                </tr>
                <tr>
                  <td>Favoritos e tema (armazenamento local)</td>
                  <td>Funcionalidade solicitada por você; ficam só no seu dispositivo.</td>
                  <td>Até você apagar</td>
                </tr>
                <tr>
                  <td>Cookies de análise (Google Analytics e Microsoft Clarity)</td>
                  <td>Medir e melhorar o serviço. Ativos por padrão, com direito de recusa a qualquer momento.</td>
                  <td>Veja a tabela abaixo</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Não vendemos dados pessoais nem os compartilhamos para publicidade de
            terceiros. Os e-mails dos alertas medem aberturas e cliques para
            melhorarmos o serviço.
          </p>
          <h2>Estatísticas internas (sem cookies)</h2>
          <p>
            Contamos visitas e ações (por exemplo, inscrições em alertas ou
            cliques em «candidatar-se») com um contador próprio, anônimo e
            agregado por dia. Ele não usa cookies, não armazena nada no seu
            dispositivo nem guarda endereços IP. Funciona sempre, mesmo que
            você recuse a análise com cookies.
          </p>
          <h2 id="cookies">Cookies e armazenamento local</h2>
          <p>
            Além das estatísticas internas, medimos o uso do site com o Google
            Analytics 4 (Google). Essa análise está <strong>ativa por
            padrão</strong>, e você pode recusá-la a qualquer momento (veja
            abaixo). Não usamos cookies de publicidade nem de personalização de
            anúncios: no Google Consent Mode, <em>ad_storage</em>,{" "}
            <em>ad_user_data</em> e <em>ad_personalization</em> ficam sempre
            negados.
          </p>
          <h3>Necessários</h3>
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
                  <td>Cookie próprio</td>
                  <td>Guarda sua escolha sobre cookies, para não perguntar de novo.</td>
                  <td>13 meses</td>
                </tr>
                <tr>
                  <td>vagasaude-theme</td>
                  <td>localStorage próprio</td>
                  <td>Lembra o tema claro ou escuro.</td>
                  <td>Até você apagar</td>
                </tr>
                <tr>
                  <td>salary-report-sent</td>
                  <td>localStorage próprio</td>
                  <td>Lembra que você já enviou seu salário, para não pedir de novo.</td>
                  <td>Até você apagar</td>
                </tr>
                <tr>
                  <td>vagasaude-favorites</td>
                  <td>localStorage próprio</td>
                  <td>
                    Guarda no seu navegador as vagas que você marca como
                    favoritas. Não são enviadas aos nossos servidores.
                  </td>
                  <td>Até você apagar</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3>Análise (ativa por padrão, você pode recusar)</h3>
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
                  <td>Distingue visitantes de forma anônima para estatísticas.</td>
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
                  <td>Microsoft Clarity</td>
                  <td>Identifica o navegador de forma anônima entre visitas.</td>
                  <td>1 ano</td>
                </tr>
                <tr>
                  <td>_clsk</td>
                  <td>Microsoft Clarity</td>
                  <td>Junta as páginas vistas numa mesma sessão.</td>
                  <td>1 dia</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Se você recusar, o Google Analytics deixa de gravar cookies. Ele
            ainda pode receber requisições sem cookies nem identificadores
            persistentes, com dados técnicos como o endereço IP e o tipo de
            navegador, que o Google usa para estimativas agregadas. O Google pode
            tratar dados fora do Brasil. Mais informações na{" "}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              política de privacidade do Google
            </a>
            . As durações são as informadas pelo fornecedor e podem mudar.
          </p>
          <p>
            O Microsoft Clarity grava, de forma anônima, como as páginas são usadas
            (cliques, rolagem e movimentos) para melhorarmos o site. Os textos
            digitados em formulários, como o e-mail dos alertas, são ocultados antes
            do envio. Mais informações na{" "}
            <a
              href="https://privacy.microsoft.com/privacystatement"
              target="_blank"
              rel="noopener noreferrer"
            >
              declaração de privacidade da Microsoft
            </a>
            .
          </p>
          <p>
            <strong>Como recusar ou retirar a escolha:</strong> a qualquer
            momento, em <CookieSettingsButton className="link-button" />
            {" "}(também no rodapé de todas as páginas). Ao recusar, apagamos os
            cookies do Google Analytics e do Microsoft Clarity e deixamos de gravá-los. Sua escolha é
            guardada por 13 meses. Você também pode bloquear ou apagar cookies
            nas configurações do navegador.
          </p>
          <h2>Operadores e transferências internacionais</h2>
          <ul>
            <li>netcup (hospedagem do servidor, Alemanha, UE).</li>
            <li>Cloudflare (rede de distribuição e segurança, EUA; cláusulas contratuais-padrão).</li>
            <li>Resend (envio de e-mails, EUA; cláusulas contratuais-padrão).</li>
            <li>Google Ireland / Google LLC (Google Analytics 4), com direito de recusa.</li>
            <li>Microsoft Ireland / Microsoft Corporation (Microsoft Clarity), com direito de recusa.</li>
          </ul>
          <h2>Seus direitos</h2>
          <p>
            Você pode pedir confirmação do tratamento, acesso, correção,
            anonimização ou exclusão, portabilidade, informação sobre
            compartilhamento, oposição e revogar o consentimento a qualquer
            momento, por{" "}
            <a href="mailto:privacidade@vagasaude.com.br">privacidade@vagasaude.com.br</a>
            {" "}(os alertas também têm link de cancelamento em cada e-mail).
            Você pode ainda reclamar à{" "}
            <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer">
              ANPD (Autoridade Nacional de Proteção de Dados)
            </a>
            .
          </p>
          <h2>Candidaturas</h2>
          <p>
            As candidaturas são feitas nos sites das entidades empregadoras. O
            VagaSaúde não recebe nem armazena currículos.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
