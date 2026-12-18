/**
 * src/lib/estoque/connectors/types.ts
 *
 * Tipos padrão para o Motor Unificado de Sincronização de Estoque
 * Destino: Tabela única `ia_concessionarias_estoque` (m9udtapg7mx4jrh)
 *          e `ia_concessionarias_estoque_inativo` (mzh2ky89k2z330b)
 */

export type EstoqueSyncProvider =
  | "crm"
  | "bndv"
  | "autocerto"
  | "revenda_mais"
  | "autoconf"
  | "boom"
  | "loja_conectada"
  | "nocodb"
  | "webmotors"
  | "mobiauto"
  | "olx"
  | "ice_sistemas"
  | "rota10_motos"
  | "xml_proprio"

export interface EstoqueSyncResumo {
  total_origem: number
  ativos: number
  novos: number
  atualizados: number
  inalterados: number
  inativados: number
  duracao_ms?: number
}

export interface EstoqueSyncConfig {
  /** Se true, entra na rotina automática diária (desde que provider !== 'crm') */
  ativo: boolean
  /** Sistema de origem do estoque */
  provider: EstoqueSyncProvider

  // --- BNDV ---
  bndv_external_key?: string
  bndv_password?: string
  bndv_customer_key?: string

  // --- AutoCerto ---
  autocerto_modo?: "xml" | "api"
  autocerto_xml_url?: string
  autocerto_username?: string
  autocerto_password?: string

  // --- Revenda Mais ---
  revenda_mais_url?: string

  // --- AutoConf ---
  autoconf_url?: string

  // --- Boom Sistemas ---
  boom_url?: string

  // --- Loja Conectada ---
  loja_conectada_token?: string

  // --- NocoDB Externo ---
  nocodb_base_id?: string
  nocodb_tabelas?: string
  nocodb_host?: string
  nocodb_token?: string

  // --- WebMotors (via Webhook n8n) ---
  webmotors_url?: string
  webmotors_webhook_url?: string

  // --- Mobiauto (via Webhook n8n) ---
  mobiauto_url?: string

  // --- OLX (via Webhook n8n) ---
  olx_auth?: string
  olx_url?: string
  olx_webhook_url?: string

  // --- ICE Sistemas (Site Próprio /Anuncio/Busca) ---
  ice_sistemas_url?: string
  ice_sistemas_webhook_url?: string

  // --- Rota 10 Motos / API Catálogo Motos (/api/v1/motorcycles) ---
  rota10_motos_url?: string

  // --- XML Próprio (/estoque.xml — ex: Prosperità / Fecho App) ---
  xml_proprio_url?: string

  // --- Metadados de execução ---
  ultima_sync_em?: string | null
  ultimo_status?: "sucesso" | "erro" | "processando" | null
  ultimo_erro?: string | null
  ultimo_resumo?: EstoqueSyncResumo | null
}

export interface VeiculoUnificado {
  chave_externa: string
  marca: string
  modelo: string
  versao: string
  ano: string
  cor: string
  quilometragem: string
  combustivel: string
  cambio: string
  valor_venda: string
  fotos: string[]
  opcionais: string[]
  subcategoria: string
  tipo: string
}

export const ESTOQUE_PROVIDERS: Array<{
  value: EstoqueSyncProvider
  label: string
  shortLabel: string
  description: string
}> = [
  {
    value: "crm",
    label: "Estoque Direto do CRM (Sem sincronização externa)",
    shortLabel: "CRM Direto",
    description: "Veículos cadastrados manualmente no painel. Não entra na rotina automática externa.",
  },
  {
    value: "bndv",
    label: "BNDV (Login + GraphQL)",
    shortLabel: "BNDV",
    description: "Integração via External Key, Senha e Customer Key do BNDV.",
  },
  {
    value: "autocerto",
    label: "AutoCerto (XML Público ou API OAuth2)",
    shortLabel: "AutoCerto",
    description: "Suporta link XML direto ou autenticação via usuário e senha da API AutoCerto.",
  },
  {
    value: "revenda_mais",
    label: "Revenda Mais (XML / JSON)",
    shortLabel: "Revenda Mais",
    description: "Importação via URL do feed XML do Revenda Mais (com suporte a preço promocional).",
  },
  {
    value: "autoconf",
    label: "AutoConf (XML / JSON)",
    shortLabel: "AutoConf",
    description: "Importação via URL XML padrão AutoConf (ADS/AD).",
  },
  {
    value: "boom",
    label: "Boom Sistemas (JSON / XML)",
    shortLabel: "Boom Sistemas",
    description: "Parser híbrido para feeds JSON ou XML da Boom Sistemas.",
  },
  {
    value: "loja_conectada",
    label: "Loja Conectada (API REST Token)",
    shortLabel: "Loja Conectada",
    description: "Integração direta via Token de API da Loja Conectada.",
  },
  {
    value: "nocodb",
    label: "NocoDB Externo (Base / Scraper Próprio)",
    shortLabel: "NocoDB",
    description: "Sincroniza veículos de outra base/tabela do NocoDB (ex: robôs de sites próprios).",
  },
  {
    value: "webmotors",
    label: "WebMotors (via Webhook n8n)",
    shortLabel: "WebMotors",
    description: "Consulta estoque da loja na WebMotors usando o webhook padrão do n8n.",
  },
  {
    value: "olx",
    label: "OLX (via Webhook n8n)",
    shortLabel: "OLX",
    description: "Consulta estoque da loja na OLX usando o webhook padrão do n8n.",
  },
  {
    value: "ice_sistemas",
    label: "ICE Sistemas (Site Próprio /Anuncio/Busca)",
    shortLabel: "ICE Sistemas",
    description: "Extrai veículos, fotos e opcionais direto de sites da plataforma ICE Sistemas (ex: dominemotors.com.br).",
  },
  {
    value: "rota10_motos",
    label: "Rota 10 Motos (API /api/v1/motorcycles)",
    shortLabel: "Rota 10 Motos",
    description: "Sincroniza motos, ficha técnica e fotos direto da API JSON /api/v1/motorcycles com paginação automática (50 por página).",
  },
  {
    value: "xml_proprio",
    label: "XML Próprio (/estoque.xml — Site / Fecho)",
    shortLabel: "XML Próprio",
    description: "Sincroniza veículos direto de um feed XML próprio no formato <estoque><veiculo> (ex: prosperitacollection.com.br/estoque.xml).",
  },
]

export function parseEstoqueSyncConfig(raw: any): EstoqueSyncConfig {
  const defaults: EstoqueSyncConfig = {
    ativo: false,
    provider: "crm",
  }
  if (!raw) return defaults
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    if (parsed && typeof parsed === "object") {
      return {
        ...defaults,
        ...parsed,
        provider: parsed.provider || "crm",
        ativo: parsed.provider && parsed.provider !== "crm" ? Boolean(parsed.ativo) : false,
      }
    }
  } catch {}
  return defaults
}
