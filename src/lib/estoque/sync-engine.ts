/**
 * src/lib/estoque/sync-engine.ts
 *
 * Motor único de sincronização de estoque multi-conector para a tabela unificada:
 * - Base: IA Concessionarias (pn3o58u7406nmkp)
 * - Ativos: ia_concessionarias_estoque (m9udtapg7mx4jrh)
 * - Inativos: ia_concessionarias_estoque_inativo (mzh2ky89k2z330b)
 *
 * Características:
 * - Salva URLs diretas das fotos (sem re-upload)
 * - Diff inteligente por (instancia + chave_externa)
 * - Operações em lote (bulk POST/PATCH/DELETE em chunks de 50)
 * - Trava anti-acidente caso origem retorne 0 veículos
 * - Execução paralela controlada (concorrência 5) para atualizar todos os clientes
 *   ativos com IA em um único endpoint sem timeout na Vercel.
 */

import {
  getNocoDBClienteById,
  getNocoDBClientes,
  updateNocoDBCliente,
} from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"
import { fetchInventoryByConnector, triggerOlxAsyncWorkflow } from "./connectors"
import {
  parseEstoqueSyncConfig,
  type EstoqueSyncConfig,
  type EstoqueSyncResumo,
  type VeiculoUnificado,
} from "./connectors/types"

const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

export const UNIFIED_ESTOQUE_TABLES = {
  BASE_ID: "pn3o58u7406nmkp",
  ATIVOS: "m9udtapg7mx4jrh",
  INATIVOS: "mzh2ky89k2z330b",
}

const BULK_CHUNK_SIZE = 50
const DEFAULT_CONCURRENCY = 5

async function nocoBulkRequest(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: any) {
  const res = await fetch(`${NOCODB_URL}${path}`, {
    method,
    headers: {
      "xc-token": NOCODB_TOKEN,
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`NocoDB ${method} ${path} falhou (${res.status}): ${txt.slice(0, 300)}`)
  }

  const ct = res.headers.get("content-type") || ""
  if (ct.includes("application/json")) {
    return await res.json()
  }
  return null
}

function getTodayDateBR(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === "year")?.value
  const m = parts.find((p) => p.type === "month")?.value
  const d = parts.find((p) => p.type === "day")?.value
  return `${y}-${m}-${d}`
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size))
  }
  return chunks
}

async function fetchExistingByInstancia(instancia: string): Promise<any[]> {
  const all: any[] = []
  let offset = 0
  const limit = 250
  const where = encodeURIComponent(`(instancia,eq,${instancia})`)

  while (true) {
    const data = await nocoBulkRequest(
      `/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.ATIVOS}/records?where=${where}&limit=${limit}&offset=${offset}`,
      "GET"
    )
    const list = data?.list || []
    all.push(...list)
    if (list.length < limit || data?.pageInfo?.isLastPage) break
    offset += limit
    if (offset > 5000) break
  }

  return all
}

function parseJsonArraySafe(val: any): string[] {
  if (!val) return []
  if (Array.isArray(val)) return val.map((x) => String(x))
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val)
      if (Array.isArray(p)) return p.map((x) => String(x))
    } catch {}
  }
  return []
}

function extractNumericYear(anoStr: string): number | null {
  if (!anoStr) return null
  // Se vier "2022/2023", pega o ano modelo (último ano de 4 dígitos)
  const matches = String(anoStr).match(/\d{4}/g)
  if (!matches || matches.length === 0) return null
  const num = parseInt(matches[matches.length - 1], 10)
  return Number.isFinite(num) ? num : null
}

function hasVehicleChanged(existing: any, incoming: VeiculoUnificado): boolean {
  const strEq = (a: any, b: any) => String(a ?? "").trim() === String(b ?? "").trim()

  if (!strEq(existing.marca, incoming.marca)) return true
  if (!strEq(existing.modelo, incoming.modelo)) return true
  if (!strEq(existing.versao, incoming.versao)) return true
  if (!strEq(existing.ano, incoming.ano)) return true
  if (!strEq(existing.cor, incoming.cor)) return true
  if (!strEq(existing.quilometragem, incoming.quilometragem)) return true
  if (!strEq(existing.combustivel, incoming.combustivel)) return true
  if (!strEq(existing.cambio, incoming.cambio)) return true
  if (!strEq(existing.valor_venda, incoming.valor_venda)) return true
  if (!strEq(existing.subcategoria, incoming.subcategoria)) return true
  if (!strEq(existing.tipo, incoming.tipo)) return true

  const existingFotos = parseJsonArraySafe(existing.fotos)
  if (existingFotos.length !== incoming.fotos.length) return true
  for (let i = 0; i < existingFotos.length; i++) {
    if (existingFotos[i] !== incoming.fotos[i]) return true
  }

  const existingOpc = parseJsonArraySafe(existing.opcionais)
  if (existingOpc.length !== incoming.opcionais.length) return true
  for (let i = 0; i < existingOpc.length; i++) {
    if (existingOpc[i] !== incoming.opcionais[i]) return true
  }

  return false
}

export interface ClienteSyncResult {
  cliente_id: number | string
  nome: string
  instancia: string
  provider: string
  success: boolean
  async?: boolean
  message?: string
  error?: string
  resumo?: EstoqueSyncResumo
}

/**
 * Sincroniza o estoque de UM cliente específico na tabela unificada `ia_concessionarias_estoque`.
 */
export async function syncClienteEstoque(
  clienteOrId: any,
  options?: {
    overrideConfig?: EstoqueSyncConfig
    allowEmpty?: boolean
    preFetchedVehicles?: VeiculoUnificado[]
  }
): Promise<ClienteSyncResult> {
  const startedAt = Date.now()

  const cliente =
    typeof clienteOrId === "object" && clienteOrId !== null
      ? clienteOrId
      : await getNocoDBClienteById(clienteOrId)

  if (!cliente) {
    return {
      cliente_id: String(clienteOrId),
      nome: "Desconhecido",
      instancia: "",
      provider: "crm",
      success: false,
      error: "Cliente não encontrado no NocoDB.",
    }
  }

  const clienteId = cliente.Id ?? cliente.id
  const nome = cliente.nome || `Cliente #${clienteId}`
  const instancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()
  const config: EstoqueSyncConfig = options?.overrideConfig
    ? { ...parseEstoqueSyncConfig(cliente.estoque_sync_config), ...options.overrideConfig }
    : parseEstoqueSyncConfig(cliente.estoque_sync_config)

  if (!instancia) {
    return {
      cliente_id: clienteId,
      nome,
      instancia: "",
      provider: config.provider,
      success: false,
      error: "Cliente não possui nome de instância WhatsApp configurado (campo instancia).",
    }
  }

  if (!options?.preFetchedVehicles && (!config.provider || config.provider === "crm")) {
    return {
      cliente_id: clienteId,
      nome,
      instancia,
      provider: "crm",
      success: false,
      error: "Cliente configurado como Estoque Direto do CRM (sem integração externa).",
    }
  }

  const nowIso = new Date().toISOString()
  const todayDate = getTodayDateBR()

  try {
    // 1. Buscar veículos no sistema de origem via conector (ou usar lista já enviada via Push)
    let rawVehicles: VeiculoUnificado[] = []
    if (options?.preFetchedVehicles) {
      rawVehicles = options.preFetchedVehicles
    } else if (config.provider === "olx") {
      // Fluxo OLX é assíncrono (7-8 min no n8n): dispara rápido com callback_url e não trava a Vercel
      const triggered = await triggerOlxAsyncWorkflow(config, {
        clienteId,
        instancia,
        nome,
      })

      if (triggered.async) {
        const processingConfig: EstoqueSyncConfig = {
          ...config,
          ultima_sync_em: nowIso,
          ultimo_status: "processando",
          ultimo_erro: null,
        }
        try {
          await updateNocoDBCliente(clienteId, { estoque_sync_config: processingConfig })
        } catch {}

        return {
          cliente_id: clienteId,
          nome,
          instancia,
          provider: "olx",
          success: true,
          async: true,
          message:
            "Sincronização OLX disparada em segundo plano! O n8n está coletando os veículos (~7–8 min) e atualizará o estoque automaticamente assim que concluir.",
        }
      }

      rawVehicles = triggered.vehicles
    } else {
      rawVehicles = await fetchInventoryByConnector(config, clienteId)
    }

    // Deduplicar por chave_externa
    const incomingMap = new Map<string, VeiculoUnificado>()
    for (const v of rawVehicles) {
      const key = String(v.chave_externa || "").trim()
      if (!key) continue
      incomingMap.set(key, { ...v, chave_externa: key })
    }

    // 2. Buscar estoque atual da instância na tabela unificada
    const existingRecords = await fetchExistingByInstancia(instancia)

    // Trava de segurança anti-apagão
    if (incomingMap.size === 0 && existingRecords.length > 0 && !options?.allowEmpty) {
      throw new Error(
        `Integração (${config.provider}) retornou 0 veículos enquanto há ${existingRecords.length} ativos. Estoque preservado por segurança.`
      )
    }

    const existingMap = new Map<string, any>()
    const duplicatesToDelete: Array<{ Id: number }> = []
    const orphansToInactivate: any[] = []
    for (const rec of existingRecords) {
      const key = String(rec.chave_externa || "").trim()
      if (!key) {
        orphansToInactivate.push(rec)
        continue
      }
      if (existingMap.has(key)) {
        duplicatesToDelete.push({ Id: rec.Id })
      } else {
        existingMap.set(key, rec)
      }
    }

    const toInsert: any[] = []
    const toUpdate: any[] = []
    const toInactivateRecords: any[] = []
    const toDeleteIds: Array<{ Id: number }> = [...duplicatesToDelete]
    let inalterados = 0

    // 3. Diff: Novos e Atualizados (sempre renova atualizado_em para YYYY-MM-DD do dia atual)
    incomingMap.forEach((veiculo, chave) => {
      const existing = existingMap.get(chave)
      const rowPayload = {
        chave_externa: veiculo.chave_externa,
        marca: veiculo.marca,
        modelo: veiculo.modelo,
        versao: veiculo.versao,
        ano: veiculo.ano,
        cor: veiculo.cor,
        quilometragem: veiculo.quilometragem,
        combustivel: veiculo.combustivel,
        cambio: veiculo.cambio,
        valor_venda: veiculo.valor_venda,
        fotos: veiculo.fotos,
        opcionais: veiculo.opcionais,
        subcategoria: veiculo.subcategoria,
        tipo: veiculo.tipo,
        atualizado_em: todayDate,
        instancia,
      }

      if (!existing) {
        toInsert.push(rowPayload)
      } else {
        const dataMudou = hasVehicleChanged(existing, veiculo)
        const dataDesatualizada = String(existing.atualizado_em || "").trim() !== todayDate
        if (dataMudou || dataDesatualizada) {
          toUpdate.push({ Id: existing.Id, ...rowPayload })
        } else {
          inalterados++
        }
      }
    })

    // 4. Diff: Vendidos / Removidos (não vieram hoje -> não atualizaram para todayDate -> mover para inativos e remover)
    const buildInativoPayload = (existing: any, fallbackKey: string) => ({
      chave_externa: existing.chave_externa || fallbackKey,
      marca: existing.marca || "",
      modelo: existing.modelo || "",
      versao: existing.versao || "",
      ano: extractNumericYear(existing.ano),
      cor: existing.cor || "",
      quilometragem: existing.quilometragem || "",
      combustivel: existing.combustivel || "",
      cambio: existing.cambio || "",
      valor_venda: existing.valor_venda || "",
      fotos: parseJsonArraySafe(existing.fotos),
      opcionais: parseJsonArraySafe(existing.opcionais),
      subcategoria: existing.subcategoria || "",
      tipo: existing.tipo || "Carro",
      atualizado_em: todayDate,
      instancia,
    })

    existingMap.forEach((existing, chave) => {
      if (!incomingMap.has(chave)) {
        toInactivateRecords.push(buildInativoPayload(existing, chave))
        toDeleteIds.push({ Id: existing.Id })
      }
    })

    for (const orphan of orphansToInactivate) {
      if (String(orphan.atualizado_em || "").trim() !== todayDate) {
        toInactivateRecords.push(buildInativoPayload(orphan, String(orphan.Id)))
        toDeleteIds.push({ Id: orphan.Id })
      }
    }

    // 5. Aplicar operações em lote (bulk) no NocoDB
    for (const chunk of chunkArray(toInsert, BULK_CHUNK_SIZE)) {
      await nocoBulkRequest(
        `/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.ATIVOS}/records`,
        "POST",
        chunk
      )
    }

    for (const chunk of chunkArray(toUpdate, BULK_CHUNK_SIZE)) {
      await nocoBulkRequest(
        `/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.ATIVOS}/records`,
        "PATCH",
        chunk
      )
    }

    if (toInactivateRecords.length > 0) {
      for (const chunk of chunkArray(toInactivateRecords, BULK_CHUNK_SIZE)) {
        await nocoBulkRequest(
          `/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.INATIVOS}/records`,
          "POST",
          chunk
        )
      }
    }

    if (toDeleteIds.length > 0) {
      for (const chunk of chunkArray(toDeleteIds, BULK_CHUNK_SIZE)) {
        await nocoBulkRequest(
          `/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.ATIVOS}/records`,
          "DELETE",
          chunk
        )
      }
    }

    const duracaoMs = Date.now() - startedAt
    const resumo: EstoqueSyncResumo = {
      total_origem: incomingMap.size,
      ativos: incomingMap.size,
      novos: toInsert.length,
      atualizados: toUpdate.length,
      inalterados,
      inativados: toInactivateRecords.length,
      duracao_ms: duracaoMs,
    }

    // 6. Gravar metadados da última sincronização no cliente
    const updatedConfig: EstoqueSyncConfig = {
      ...config,
      ultima_sync_em: nowIso,
      ultimo_status: "sucesso",
      ultimo_erro: null,
      ultimo_resumo: resumo,
    }

    try {
      await updateNocoDBCliente(clienteId, { estoque_sync_config: updatedConfig })
    } catch (saveErr) {
      console.warn(`[EstoqueSync] Erro ao salvar status no cliente ${clienteId}:`, saveErr)
    }

    // 7. Atualizar automaticamente o ia_prompt deste cliente específico com o estoque recém-sincronizado
    try {
      await syncClientePrompt(cliente)
    } catch (promptErr) {
      console.warn(`[EstoqueSync] Aviso ao atualizar ia_prompt do cliente ${clienteId}:`, promptErr)
    }

    return {
      cliente_id: clienteId,
      nome,
      instancia,
      provider: config.provider,
      success: true,
      resumo,
    }
  } catch (err: any) {
    const errMsg = err?.name === "AbortError"
      ? "Tempo limite excedido ao consultar sistema de origem."
      : (err?.message || "Erro desconhecido na sincronização.")

    const updatedConfig: EstoqueSyncConfig = {
      ...config,
      ultima_sync_em: nowIso,
      ultimo_status: "erro",
      ultimo_erro: errMsg,
    }

    try {
      await updateNocoDBCliente(clienteId, { estoque_sync_config: updatedConfig })
    } catch {}

    return {
      cliente_id: clienteId,
      nome,
      instancia,
      provider: config.provider,
      success: false,
      error: errMsg,
    }
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let nextIndex = 0

  async function loop() {
    while (true) {
      const current = nextIndex++
      if (current >= items.length) break
      results[current] = await worker(items[current])
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => loop())
  await Promise.all(workers)
  return results
}

/**
 * Sincroniza TODOS os clientes elegíveis em uma única execução:
 * - active === true
 * - tipo_atendimento !== 'sem_ia' (apenas clientes com IA)
 * - estoque_sync_config.ativo === true e provider !== 'crm' (não é estoque direto do CRM)
 * - possui nome_instancia / whatsapp_instancia configurado
 */
export async function syncTodosClientesEstoque(options?: { concurrency?: number }) {
  const startedAt = Date.now()
  const allClients = await getNocoDBClientes({ activeOnly: true })

  const elegiveis = allClients.filter((c: any) => {
    if (!c.active) return false
    if (c.tipo_atendimento === "sem_ia") return false
    const instancia = String(c.nome_instancia || c.whatsapp_instancia || "").trim()
    if (!instancia) return false
    const cfg = parseEstoqueSyncConfig(c.estoque_sync_config)
    if (!cfg.ativo) return false
    if (!cfg.provider || cfg.provider === "crm") return false
    return true
  })

  const results = await runWithConcurrency(
    elegiveis,
    options?.concurrency || DEFAULT_CONCURRENCY,
    (cliente) => syncClienteEstoque(cliente)
  )

  const sucessos = results.filter((r) => r.success).length
  const falhas = results.length - sucessos

  return {
    success: falhas === 0,
    total_elegiveis: elegiveis.length,
    sucessos,
    falhas,
    duracao_total_ms: Date.now() - startedAt,
    executado_em: new Date().toISOString(),
    resultados: results,
  }
}
