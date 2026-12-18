export type SistemaEstoqueId =
  | "crm_proprio"
  | "bndv"
  | "loja_conectada"
  | "auto_conf"
  | "boom_sistemas"
  | "auto_certo"
  | "revenda_mais"
  | "olx"
  | "webmotors"
  | "mobiauto"

export interface SistemaEstoqueConfig {
  id: SistemaEstoqueId
  nome: string
  resumo: string
  tipoIntegracao: "manual" | "credenciais" | "xml" | "oauth_olx" | "url_webmotors" | "url_mobiauto"
  instrucoesTitulo: string
  instrucoesPassos: string[]
  emailPara?: string
  emailAssunto?: string
  emailTexto?: (nomeLoja?: string, cnpj?: string) => string
  whatsappContato?: string
  oauthUrl?: string
}

export const OLX_OAUTH_URL =
  "https://auth.olx.com.br/oauth/approval?client_id=e44902fc324ef94901f039ca08cc46f300239006&redirect_uri=https://n8n-webhook.vpsdesignonline.com.br/webhook/olx-anuncio&scope=basic_user_info%20autoupload%20chat&response_type=code"

export const SISTEMAS_ESTOQUE: SistemaEstoqueConfig[] = [
  {
    id: "crm_proprio",
    nome: "Não tenho nenhum desses (Usar Estoque do CRM)",
    resumo: "Cadastre e gerencie seus veículos manualmente direto pelo nosso painel.",
    tipoIntegracao: "manual",
    instrucoesTitulo: "Estoque Próprio do CRM",
    instrucoesPassos: [
      "Você poderá cadastrar, editar e remover seus veículos diretamente na aba Estoque do painel.",
    ],
  },
  {
    id: "bndv",
    nome: "BNDV",
    resumo: "Integração via API do sistema BNDV.",
    tipoIntegracao: "credenciais",
    instrucoesTitulo: "Como solicitar as credenciais no BNDV",
    instrucoesPassos: [
      "O proprietário deve enviar um e-mail para suporte@bndv.com.br com o assunto 'Solicitação API'.",
      "Copie o texto pronto abaixo, preencha seu nome completo e envie. Assim que receber as credenciais, cole na aba Estoque do painel.",
    ],
    emailPara: "suporte@bndv.com.br",
    emailAssunto: "Solicitação API",
    emailTexto: (nomeLoja = "[nome da loja]", cnpj = "[CNPJ da loja]") =>
      `Eu, [seu nome completo], responsável legal pela loja ${nomeLoja}, inscrita no CNPJ ${cnpj}, venho por meio deste solicitar a liberação da API de estoque vinculada ao sistema BNDV.\n\nSolicito a API para: consultar estoque pela api\nAutorizo o BNDV a fornecer o acesso à API de estoque para a finalidade informada acima.`,
  },
  {
    id: "loja_conectada",
    nome: "Loja Conectada",
    resumo: "Integração via tokens de API da Loja Conectada.",
    tipoIntegracao: "credenciais",
    instrucoesTitulo: "Como solicitar os tokens na Loja Conectada",
    instrucoesPassos: [
      "Envie um e-mail para contato@lojaconectada.com.br com o assunto 'Solicitação de tokens para API'.",
      "Quando receber os tokens, cole na aba Estoque do painel para sincronizar.",
    ],
    emailPara: "contato@lojaconectada.com.br",
    emailAssunto: "Solicitação de tokens para API",
  },
  {
    id: "auto_conf",
    nome: "AutoConf",
    resumo: "Integração automática via link XML do estoque.",
    tipoIntegracao: "xml",
    instrucoesTitulo: "Como pegar o XML do AutoConf",
    instrucoesPassos: [
      "O proprietário deve solicitar o link do XML do estoque através do WhatsApp: (41) 6347-5038.",
      "Depois de receber o link, cole na aba Estoque do painel e clique em Sincronizar.",
    ],
    whatsappContato: "554163475038",
  },
  {
    id: "boom_sistemas",
    nome: "Boom Sistemas",
    resumo: "Integração automática via link XML do estoque.",
    tipoIntegracao: "xml",
    instrucoesTitulo: "Como pegar o XML da Boom Sistemas",
    instrucoesPassos: [
      "O proprietário deve solicitar o link do XML do estoque pelo WhatsApp: (48) 3015-7750.",
      "Depois de receber o link, cole na aba Estoque do painel e clique em Sincronizar.",
    ],
    whatsappContato: "554830157750",
  },
  {
    id: "auto_certo",
    nome: "AutoCerto",
    resumo: "Integração automática via link XML do estoque.",
    tipoIntegracao: "xml",
    instrucoesTitulo: "Como pegar o XML do AutoCerto",
    instrucoesPassos: [
      "Solicite o link do XML do estoque diretamente pelo chat de suporte dentro da plataforma AutoCerto.",
      "Depois de receber o link, cole na aba Estoque do painel e clique em Sincronizar.",
    ],
  },
  {
    id: "revenda_mais",
    nome: "Revenda Mais",
    resumo: "Integração automática via link XML do estoque.",
    tipoIntegracao: "xml",
    instrucoesTitulo: "Como pegar o XML do Revenda Mais",
    instrucoesPassos: [
      "Solicite o link do XML do estoque diretamente pelo chat de suporte dentro da plataforma Revenda Mais.",
      "Depois de receber o link, cole na aba Estoque do painel e clique em Sincronizar.",
    ],
  },
  {
    id: "olx",
    nome: "OLX",
    resumo: "Integração oficial via autorização da sua conta OLX.",
    tipoIntegracao: "oauth_olx",
    instrucoesTitulo: "Como conectar sua conta OLX",
    instrucoesPassos: [
      "Esteja logado na sua conta profissional da OLX no mesmo navegador.",
      "Clique no botão abaixo para autorizar a integração da OLX.",
    ],
    oauthUrl: OLX_OAUTH_URL,
  },
  {
    id: "webmotors",
    nome: "Webmotors",
    resumo: "Sincronização rápida através do link da sua loja na Webmotors.",
    tipoIntegracao: "url_webmotors",
    instrucoesTitulo: "Como conectar sua loja da Webmotors",
    instrucoesPassos: [
      "Copie o link da página do seu estoque/perfil na Webmotors.",
      "Cole o link no campo abaixo e clique em Salvar e Sincronizar.",
    ],
  },
  {
    id: "mobiauto",
    nome: "Mobiauto",
    resumo: "Sincronização rápida através do link da sua loja no Mobiauto.",
    tipoIntegracao: "url_mobiauto",
    instrucoesTitulo: "Como conectar sua loja do Mobiauto",
    instrucoesPassos: [
      "Copie o link da página do seu estoque/perfil no Mobiauto.",
      "Cole o link no campo abaixo e clique em Salvar e Sincronizar.",
    ],
  },
]

export function getSistemaEstoqueConfig(id?: string | null): SistemaEstoqueConfig {
  return SISTEMAS_ESTOQUE.find((s) => s.id === id) || SISTEMAS_ESTOQUE[0]
}

/**
 * Monta o estoque_sync_config do cliente (mesmo formato salvo pelo CRM em
 * EstoqueIntegracaoBanner) a partir do sistema escolhido, do link e das chaves.
 */
export function buildEstoqueSyncConfig(
  provider: string | null | undefined,
  dados: { url?: string; chave1?: string; chave2?: string; chave3?: string }
): Record<string, any> {
  const sis = getSistemaEstoqueConfig(provider)
  const cfg: Record<string, any> = { provider: sis.id }
  const url = String(dados.url || "").trim()
  const c1 = String(dados.chave1 || "").trim()
  const c2 = String(dados.chave2 || "").trim()
  const c3 = String(dados.chave3 || "").trim()

  if (sis.tipoIntegracao === "xml") {
    cfg.xml_url = url
    cfg.url = url
    if (sis.id === "auto_conf") cfg.autoconf_url = url
    if (sis.id === "boom_sistemas") cfg.boom_url = url
    if (sis.id === "revenda_mais") cfg.revenda_mais_url = url
    if (sis.id === "auto_certo") {
      cfg.autocerto_modo = "xml"
      cfg.autocerto_xml_url = url
    }
  } else if (sis.tipoIntegracao === "url_webmotors") {
    cfg.webmotors_url = url
    cfg.url = url
  } else if (sis.tipoIntegracao === "url_mobiauto") {
    cfg.mobiauto_url = url
    cfg.url = url
  }
  if (sis.id === "bndv") {
    cfg.bndv_customer_key = c1
    cfg.bndv_external_key = c2
    cfg.bndv_password = c3
  } else if (sis.id === "loja_conectada") {
    cfg.loja_conectada_token = c1
    cfg.api_token = c1
    cfg.token = c1
  }
  return cfg
}
