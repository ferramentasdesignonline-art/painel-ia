/**
 * src/lib/zinix/api.ts
 *
 * Cliente HTTP oficial para a API da Zinix (https://saas.zinix.com.br/v1)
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

export async function listZinixLegalEntities(): Promise<ZinixLegalEntity[]> {
  const res = await fetch(`${ZINIX_API_BASE_URL}/legal-entities`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${ZINIX_API_TOKEN}`,
      Accept: "application/json",
    },
    cache: "no-store",
  })

  if (!res.ok) {
    const txt = await res.text()
    const err: any = new Error(
      `Falha ao consultar lojas na Zinix (HTTP ${res.status}): ${txt.slice(0, 200)}`
    )
    err.status = res.status
    throw err
  }

  const json = await res.json()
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
