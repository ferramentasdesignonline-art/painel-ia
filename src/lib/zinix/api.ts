/**
 * src/lib/zinix/api.ts
 *
 * Cliente HTTP oficial server-side para a API pública da Zinix (https://saas.zinix.com.br/v1).
 * Nunca importar em componentes client-side.
 */

const ZINIX_API_BASE_URL = (
  process.env.ZINIX_API_BASE_URL || "https://saas.zinix.com.br/v1"
).replace(/\/+$/, "")

const ZINIX_API_TOKEN = (
  process.env.ZINIX_API_TOKEN ||
  "znx_live_ekrs_FsSPsxC5ZbL.mf8b_2QuIDsfMKXYkRVnyh3I8u8iVfqzgsIuOLUaCZM"
).replace(/^Bearer\s+/i, "")

export interface ZinixLegalEntity {
  id: string
  legal_name: string
  trade_name: string
  cnpj_masked?: string
  is_primary?: boolean
  status?: string
}

export type ZinixBankConfigStatus =
  | "not_configured"
  | "pending"
  | "validating"
  | "active"
  | "error"
  | "disabled"

export type ZinixBankHealthState =
  | "unknown"
  | "available"
  | "credential_error"
  | "unavailable"
  | "error"

export interface ZinixAvailableBank {
  code: string
  name: string
  configured: boolean
  status: ZinixBankConfigStatus
  enabled_for_simulation: boolean
}

export interface ZinixBankHealth {
  code: string
  name: string
  status: string
  enabled_for_simulation: boolean
  health: ZinixBankHealthState
  credential_status: "unknown" | "valid" | "invalid"
  message: string | null
  last_result_status: string | null
  last_observed_at: string | null
  simulation_id: string | null
}

export interface ZinixBankSettings {
  id: string
  code: string
  name: string
  environment: string
  status: string
  requested: boolean
  enabled_for_simulation: boolean
  configuration: Record<string, string>
  has_secret: boolean
  configured_secret_fields: string[]
  last_error_code?: string | null
  updated_at?: string | null
}

export interface ZinixLegalEntityDetails {
  id: string
  cnpj?: string
  legal_name: string
  trade_name: string | null
  email?: string | null
  phone?: string | null
  is_primary: boolean
  status: string
  activation?: {
    status: string
    store_registered: boolean
    banks_activated: boolean
  }
  banks: ZinixBankSettings[]
}

export interface ZinixBankConfigurationField {
  key: string
  label: string
  type: string
  placeholder: string
  sensitive: boolean
  optional: boolean
}

export interface ZinixBankConfigurationSchema {
  code: string
  name: string
  fields: ZinixBankConfigurationField[]
}

export interface ZinixBankSettingsInput {
  requested?: boolean
  configuration?: Record<string, string>
  secrets?: Record<string, string>
  clear_secret_fields?: string[]
  clear_configuration_fields?: string[]
}

export interface ZinixBankUnified {
  code: string
  name: string
  configured: boolean
  status: ZinixBankConfigStatus
  enabled_for_simulation: boolean
  health: ZinixBankHealthState
  credential_status: "unknown" | "valid" | "invalid"
  message: string | null
  last_result_status: string | null
  last_observed_at: string | null
  last_error_code: string | null
  configuration: Record<string, string>
  has_secret: boolean
  configured_secret_fields: string[]
  updated_at: string | null
}

export interface ZinixFinancialDetails {
  interest_annually: number | null
  cet_monthly: number | null
  cet_annually: number | null
  credit_condition_return: string | null
  credit_condition_return_percentage: number | null
  include_financial_protection_insurance: boolean | null
}

export interface ZinixSimulationCondition {
  installments: number
  installment_value_cents: number
  monthly_rate: number | null
  monthly_rate_estimated?: boolean
  down_payment_cents?: number | null
  financed_amount_cents?: number | null
  condition_id?: string | null
  financial_details?: ZinixFinancialDetails | null
}

export interface ZinixSimulationIssue {
  code: string
  message: string
  status: string
  installments?: number | null
  down_payment_cents?: number | null
}

export interface ZinixBankSimulationResult {
  bank: string
  status: string
  conditions: ZinixSimulationCondition[]
  issues?: ZinixSimulationIssue[]
  error?: {
    code?: string
    message?: string
    stage?: string
  } | null
}

export interface ZinixSimulationSummary {
  id: string
  legal_entity_id: string
  status: string
  created_at: string
  updated_at: string
  status_url: string
}

export interface ZinixSimulationDetail {
  id: string
  legal_entity_id: string
  status: string
  progress?: {
    expected_banks: number
    finished_banks: number
    pending_banks: number
  }
  results: ZinixBankSimulationResult[]
  error?: {
    code?: string
    message?: string
  } | null
  created_at: string
  updated_at: string
}

export interface ZinixSimulationPage {
  data: ZinixSimulationSummary[]
  pagination: {
    limit: number
    has_more: boolean
    next_cursor: string | null
  }
  request_id?: string
}

function sanitizeWhiteLabelMessage(msg?: string | null): string | null {
  if (!msg) return null
  return String(msg)
    .replace(/\bsuporte\s+zinix\b/gi, "suporte")
    .replace(/\bequipe\s+zinix\b/gi, "equipe técnica")
    .replace(/\bapi\s+zinix\b/gi, "API bancária")
    .replace(/\bna\s+zinix\b/gi, "no sistema bancário")
    .replace(/\bda\s+zinix\b/gi, "do sistema bancário")
    .replace(/\bzinix\b/gi, "sistema bancário")
    .trim()
}

async function zinixRequest<T = any>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: any
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${ZINIX_API_TOKEN}`,
    Accept: "application/json",
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json"
  }

  const res = await fetch(`${ZINIX_API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  })

  const txt = await res.text()
  let parsed: any = null
  try {
    parsed = JSON.parse(txt)
  } catch {}

  if (!res.ok) {
    const apiMsg = sanitizeWhiteLabelMessage(parsed?.error?.message || parsed?.message || txt.slice(0, 250))
    const err: any = new Error(apiMsg || `API bancária respondeu HTTP ${res.status}`)
    err.status = res.status
    err.code = parsed?.error?.code
    err.details = parsed?.error?.details
    throw err
  }

  return parsed as T
}

export async function listZinixLegalEntities(): Promise<ZinixLegalEntity[]> {
  const json = await zinixRequest<{ data?: any[] }>("GET", "/legal-entities")
  const list = Array.isArray(json?.data) ? json.data : []

  return list.map((item: any) => ({
    id: String(item.id || ""),
    legal_name: String(item.legal_name || item.trade_name || ""),
    trade_name: String(item.trade_name || item.legal_name || ""),
    cnpj_masked: item.cnpj_masked ? String(item.cnpj_masked) : undefined,
    is_primary: Boolean(item.is_primary),
    status: item.status ? String(item.status) : undefined,
  }))
}

export async function createZinixLegalEntity(payload: {
  cnpj: string
  legal_name: string
  trade_name?: string
  email?: string
  phone?: string
  address?: {
    postal_code?: string
    street?: string
    number?: string
    complement?: string
    district?: string
    city?: string
    state?: string
  } | null
}): Promise<ZinixLegalEntityDetails | null> {
  const json = await zinixRequest<{ data?: ZinixLegalEntityDetails }>(
    "POST",
    "/legal-entities",
    payload
  )
  return json?.data || null
}

export async function ensureBankingLegalEntity(payload: {
  cnpj: string
  legal_name: string
  trade_name?: string
  email?: string
  phone?: string
  address?: {
    postal_code?: string
    street?: string
    number?: string
    complement?: string
    district?: string
    city?: string
    state?: string
  } | null
}): Promise<string | null> {
  const cnpjDigits = String(payload.cnpj || "").replace(/\D/g, "")

  // A listagem só traz o CNPJ mascarado: filtra pelos dígitos visíveis e confirma
  // o CNPJ completo no detalhe da loja (endpoint gratuito) antes de reaproveitar.
  const findExistingByCnpj = async (): Promise<string | null> => {
    if (cnpjDigits.length !== 14) return null
    try {
      const entities = await listZinixLegalEntities()
      const candidates = entities.filter((e) => {
        const masked = String(e.cnpj_masked || "")
        const visible = masked.replace(/\D/g, "")
        if (!visible) return false
        // Compara posição a posição só os dígitos que aparecem na máscara
        const maskChars = masked.replace(/[^\d*•xX]/g, "")
        if (maskChars.length === 14) {
          return maskChars.split("").every((c, i) => !/\d/.test(c) || c === cnpjDigits[i])
        }
        return visible === cnpjDigits.slice(0, 2) + cnpjDigits.slice(-2)
      })
      for (const c of candidates) {
        const det = await getZinixLegalEntityDetails(c.id).catch(() => null)
        const detCnpj = String(det?.cnpj || "").replace(/\D/g, "")
        if (detCnpj === cnpjDigits) return c.id
      }
      // Detalhe não trouxe CNPJ completo: só aceita se houver um único candidato
      if (candidates.length === 1) return candidates[0].id
    } catch {}
    return null
  }

  const existingId = await findExistingByCnpj()
  if (existingId) return existingId

  try {
    const created = await createZinixLegalEntity(payload)
    return created?.id || null
  } catch {
    try {
      const createdMin = await createZinixLegalEntity({
        cnpj: cnpjDigits || payload.cnpj,
        legal_name: payload.legal_name,
        trade_name: payload.trade_name,
      })
      return createdMin?.id || null
    } catch {
      // A API responde 409 quando o CNPJ já existe com outros dados: reaproveita a loja
      return await findExistingByCnpj()
    }
  }
}

export async function listZinixBanks(legalEntityId: string): Promise<ZinixAvailableBank[]> {
  const q = new URLSearchParams({ legal_entity_id: legalEntityId })
  const json = await zinixRequest<{ data?: any[] }>("GET", `/banks?${q.toString()}`)
  const list = Array.isArray(json?.data) ? json.data : []
  return list.map((b: any) => ({
    code: String(b.code || ""),
    name: String(b.name || b.code || ""),
    configured: Boolean(b.configured),
    status: (b.status || "not_configured") as ZinixBankConfigStatus,
    enabled_for_simulation: Boolean(b.enabled_for_simulation),
  }))
}

export async function getZinixBanksStatus(legalEntityId: string): Promise<ZinixBankHealth[]> {
  const json = await zinixRequest<{ data?: any[] }>(
    "GET",
    `/legal-entities/${encodeURIComponent(legalEntityId)}/banks/status`
  )
  return Array.isArray(json?.data) ? json.data : []
}

export async function getZinixLegalEntityDetails(
  legalEntityId: string
): Promise<ZinixLegalEntityDetails | null> {
  const json = await zinixRequest<{ data?: ZinixLegalEntityDetails }>(
    "GET",
    `/legal-entities/${encodeURIComponent(legalEntityId)}`
  )
  return json?.data || null
}

/**
 * Combina os 3 endpoints gratuitos de leitura da Zinix para entregar a visão
 * unificada dos 16 bancos da loja (status + saúde + configuração salva).
 */
export async function getZinixStoreBanksComplete(legalEntityId: string) {
  const [catalog, healthList, details] = await Promise.all([
    listZinixBanks(legalEntityId),
    getZinixBanksStatus(legalEntityId).catch(() => [] as ZinixBankHealth[]),
    getZinixLegalEntityDetails(legalEntityId).catch(() => null),
  ])

  const healthMap = new Map<string, ZinixBankHealth>()
  for (const h of healthList) {
    healthMap.set(String(h.code).toLowerCase(), h)
  }

  const settingsMap = new Map<string, ZinixBankSettings>()
  for (const s of details?.banks || []) {
    settingsMap.set(String(s.code).toLowerCase(), s)
  }

  const bancos: ZinixBankUnified[] = catalog.map((b) => {
    const key = b.code.toLowerCase()
    const h = healthMap.get(key)
    const s = settingsMap.get(key)

    return {
      code: b.code,
      name: b.name,
      configured: b.configured,
      status: b.status,
      enabled_for_simulation: b.enabled_for_simulation,
      health: h?.health || "unknown",
      credential_status: h?.credential_status || "unknown",
      message: sanitizeWhiteLabelMessage(h?.message),
      last_result_status: h?.last_result_status || null,
      last_observed_at: h?.last_observed_at || null,
      last_error_code: s?.last_error_code || null,
      configuration: s?.configuration || {},
      has_secret: Boolean(s?.has_secret),
      configured_secret_fields: Array.isArray(s?.configured_secret_fields)
        ? s.configured_secret_fields
        : [],
      updated_at: s?.updated_at || null,
    }
  })

  // Ordenação inteligente: ativos primeiro, depois erro (precisa atenção), validando/pending, disabled, not_configured
  const statusWeight: Record<string, number> = {
    active: 1,
    error: 2,
    validating: 3,
    pending: 4,
    disabled: 5,
    not_configured: 6,
  }
  bancos.sort((a, b) => {
    const wa = statusWeight[a.status] ?? 99
    const wb = statusWeight[b.status] ?? 99
    if (wa !== wb) return wa - wb
    return a.name.localeCompare(b.name, "pt-BR")
  })

  const resumo = {
    total: bancos.length,
    conectados: bancos.filter((b) => b.status === "active" && b.enabled_for_simulation).length,
    com_erro: bancos.filter((b) => b.status === "error" || b.health === "credential_error").length,
    em_validacao: bancos.filter((b) => b.status === "pending" || b.status === "validating").length,
    desativados: bancos.filter((b) => b.status === "disabled").length,
    disponiveis: bancos.filter((b) => b.status === "not_configured" || !b.configured).length,
  }

  return {
    loja: details
      ? {
          id: details.id,
          legal_name: details.legal_name,
          trade_name: details.trade_name,
          cnpj: details.cnpj,
          activation: details.activation,
        }
      : null,
    bancos,
    resumo,
  }
}

export async function getZinixBankSchema(
  bankCode: string
): Promise<ZinixBankConfigurationSchema> {
  const json = await zinixRequest<{ data: ZinixBankConfigurationSchema }>(
    "GET",
    `/banks/${encodeURIComponent(bankCode)}/configuration-schema`
  )
  return json.data
}

export async function saveZinixBank(
  legalEntityId: string,
  bankCode: string,
  payload: ZinixBankSettingsInput
): Promise<ZinixBankSettings | null> {
  const json = await zinixRequest<{ data?: ZinixBankSettings | null }>(
    "PUT",
    `/legal-entities/${encodeURIComponent(legalEntityId)}/banks/${encodeURIComponent(bankCode)}`,
    payload
  )
  return json?.data ?? null
}

export async function listZinixSimulations(query: {
  legal_entity_id: string
  status?: string
  from?: string
  to?: string
  limit?: number
  cursor?: string
}): Promise<ZinixSimulationPage> {
  const params = new URLSearchParams()
  params.set("legal_entity_id", query.legal_entity_id)
  if (query.status) params.set("status", query.status)
  if (query.from) params.set("from", query.from)
  if (query.to) params.set("to", query.to)
  if (query.limit) params.set("limit", String(query.limit))
  if (query.cursor) params.set("cursor", query.cursor)

  return await zinixRequest<ZinixSimulationPage>("GET", `/simulations?${params.toString()}`)
}

export async function getZinixSimulationDetail(
  simulationId: string,
  includeFinancialDetails = true
): Promise<ZinixSimulationDetail> {
  const suffix = includeFinancialDetails ? "?include=financial_details" : ""
  return await zinixRequest<ZinixSimulationDetail>(
    "GET",
    `/simulations/${encodeURIComponent(simulationId)}${suffix}`
  )
}
