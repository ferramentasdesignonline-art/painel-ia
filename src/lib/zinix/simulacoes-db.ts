/**
 * src/lib/zinix/simulacoes-db.ts
 *
 * Acesso à tabela NocoDB `zinix_simulacoes` (Base Zinix Simulações: puosnh5f80j063y)
 * para cruzar simulações da Zinix com dados do lead e veículo (nome, telefone, CPF, carro).
 */

const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

export const ZINIX_SIMULACOES_TABLE_ID = "mdh6v6goqaz0fvn"

export interface ZinixSimulacaoLogRecord {
  Id?: number
  simulacao_id: string
  id_loja_zinix?: string | null
  cliente_id?: string | null
  instancia?: string | null
  data_simulacao?: string | null
  nome_cliente?: string | null
  telefone?: string | null
  cpf_cnpj?: string | null
  veiculo?: string | null
  placa?: string | null
  valor_veiculo_centavos?: number | null
  valor_entrada_centavos?: number | null
  status_geral?: string | null
  status_geral_descricao?: string | null
  bancos_com_oferta?: number | null
  total_bancos?: number | null
  vendedor?: string | null
  texto_vendedor?: string | null
  bancos_json?: string | null
  CreatedAt?: string | null
}

async function nocoReq(path: string, options: RequestInit = {}) {
  const res = await fetch(`${NOCODB_URL}${path}`, {
    ...options,
    headers: {
      "xc-token": NOCODB_TOKEN,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    cache: "no-store",
  })
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`NocoDB zinix_simulacoes error (${res.status}): ${txt.slice(0, 200)}`)
  }
  const ct = res.headers.get("content-type") || ""
  return ct.includes("application/json") ? await res.json() : null
}

/**
 * Busca registros locais na tabela `zinix_simulacoes` filtrados estritamente pela loja
 * (id_loja_zinix ou instancia), nunca misturando clientes.
 */
export async function listZinixSimulacoesLogByStore(
  idLojaZinix: string,
  instancia?: string | null
): Promise<ZinixSimulacaoLogRecord[]> {
  const cleanLoja = String(idLojaZinix || "").trim()
  const cleanInst = String(instancia || "").trim()
  if (!cleanLoja && !cleanInst) return []

  const whereExpr =
    cleanLoja && cleanInst
      ? `(id_loja_zinix,eq,${cleanLoja})~or(instancia,eq,${cleanInst})`
      : cleanLoja
      ? `(id_loja_zinix,eq,${cleanLoja})`
      : `(instancia,eq,${cleanInst})`

  try {
    const all: ZinixSimulacaoLogRecord[] = []
    let offset = 0
    const limit = 200
    while (true) {
      const data = await nocoReq(
        `/api/v2/tables/${ZINIX_SIMULACOES_TABLE_ID}/records?where=${encodeURIComponent(whereExpr)}&sort=-Id&limit=${limit}&offset=${offset}`
      )
      const list = Array.isArray(data?.list) ? data.list : []
      all.push(...list)
      if (list.length < limit || data?.pageInfo?.isLastPage) break
      offset += limit
      if (offset >= 1000) break
    }
    return all
  } catch (err) {
    console.warn("[zinix-simulacoes-db] Erro ao listar registros:", err)
    return []
  }
}

export async function getZinixSimulacaoLogBySimId(
  simulacaoId: string
): Promise<ZinixSimulacaoLogRecord | null> {
  const cleanId = String(simulacaoId || "").trim()
  if (!cleanId) return null
  try {
    const where = encodeURIComponent(`(simulacao_id,eq,${cleanId})`)
    const data = await nocoReq(
      `/api/v2/tables/${ZINIX_SIMULACOES_TABLE_ID}/records?where=${where}&limit=1`
    )
    return data?.list?.[0] || null
  } catch (err) {
    console.warn("[zinix-simulacoes-db] Erro ao buscar simulacao_id:", err)
    return null
  }
}

export async function upsertZinixSimulacaoLog(
  record: ZinixSimulacaoLogRecord
): Promise<ZinixSimulacaoLogRecord> {
  const existing = await getZinixSimulacaoLogBySimId(record.simulacao_id)

  const payload: Record<string, any> = {
    simulacao_id: String(record.simulacao_id).trim(),
  }
  if (record.id_loja_zinix !== undefined) payload.id_loja_zinix = record.id_loja_zinix || null
  if (record.cliente_id !== undefined) payload.cliente_id = record.cliente_id ? String(record.cliente_id) : null
  if (record.instancia !== undefined) payload.instancia = record.instancia || null
  if (record.data_simulacao !== undefined) payload.data_simulacao = record.data_simulacao || null
  if (record.nome_cliente !== undefined) payload.nome_cliente = record.nome_cliente || null
  if (record.telefone !== undefined) payload.telefone = record.telefone || null
  if (record.cpf_cnpj !== undefined) payload.cpf_cnpj = record.cpf_cnpj || null
  if (record.veiculo !== undefined) payload.veiculo = record.veiculo || null
  if (record.placa !== undefined) payload.placa = record.placa || null
  if (record.valor_veiculo_centavos !== undefined && record.valor_veiculo_centavos !== null) {
    payload.valor_veiculo_centavos = Number(record.valor_veiculo_centavos)
  }
  if (record.valor_entrada_centavos !== undefined && record.valor_entrada_centavos !== null) {
    payload.valor_entrada_centavos = Number(record.valor_entrada_centavos)
  }
  if (record.status_geral !== undefined) payload.status_geral = record.status_geral || null
  if (record.status_geral_descricao !== undefined) {
    payload.status_geral_descricao = record.status_geral_descricao || null
  }
  if (record.bancos_com_oferta !== undefined && record.bancos_com_oferta !== null) {
    payload.bancos_com_oferta = Number(record.bancos_com_oferta)
  }
  if (record.total_bancos !== undefined && record.total_bancos !== null) {
    payload.total_bancos = Number(record.total_bancos)
  }
  if (record.vendedor !== undefined) payload.vendedor = record.vendedor || null
  if (record.texto_vendedor !== undefined) payload.texto_vendedor = record.texto_vendedor || null
  if (record.bancos_json !== undefined) {
    payload.bancos_json =
      typeof record.bancos_json === "string"
        ? record.bancos_json
        : JSON.stringify(record.bancos_json)
  }

  if (existing?.Id) {
    return await nocoReq(`/api/v2/tables/${ZINIX_SIMULACOES_TABLE_ID}/records`, {
      method: "PATCH",
      body: JSON.stringify({ Id: existing.Id, ...payload }),
    })
  }

  return await nocoReq(`/api/v2/tables/${ZINIX_SIMULACOES_TABLE_ID}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  })
}
