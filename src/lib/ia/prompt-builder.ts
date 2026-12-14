/**
 * src/lib/ia/prompt-builder.ts
 *
 * Motor server-side que busca o estoque exclusivo de cada cliente no NocoDB
 * e mantém a coluna `ia_prompt` sempre atualizada em `sistema-dash-ia_clientes`.
 */

import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"
import { listarEstoqueCliente } from "@/lib/estoque/service"
import {
  buildClientPrompt,
  replaceEstoqueDadosInPrompt,
  countVehiclesInPrompt,
  formatEnderecoParaPrompt,
  formatHorariosParaPrompt,
  formatInstagramParaPrompt,
  formatEstoqueJsonForPrompt,
  normalizeVehiclesForPrompt,
  type PromptVehicleItem,
} from "./prompt-formatter"

export {
  buildClientPrompt,
  replaceEstoqueDadosInPrompt,
  countVehiclesInPrompt,
  formatEnderecoParaPrompt,
  formatHorariosParaPrompt,
  formatInstagramParaPrompt,
  formatEstoqueJsonForPrompt,
  normalizeVehiclesForPrompt,
  type PromptVehicleItem,
}

const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

const UNIFIED_ATIVOS_TABLE_ID = "m9udtapg7mx4jrh"

/**
 * Busca os veículos ativos EXCLUSIVAMENTE do cliente informado.
 * Nunca busca registros sem filtro de cliente/instância.
 */
export async function fetchClientActiveVehiclesForPrompt(cliente: any): Promise<any[]> {
  if (!cliente) return []

  const instancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()
  const tabelaEstoque = String(cliente.tabela_estoque || "").trim().toLowerCase()

  const isDedicatedTable =
    Boolean(tabelaEstoque) &&
    tabelaEstoque !== "ia_concessionarias_estoque" &&
    tabelaEstoque !== UNIFIED_ATIVOS_TABLE_ID &&
    tabelaEstoque !== "semia_estoque"

  if (isDedicatedTable) {
    try {
      const result = await listarEstoqueCliente(cliente.tabela_estoque, instancia || cliente.slug)
      return Array.isArray(result?.ativos) ? result.ativos : []
    } catch (err) {
      console.warn(`[PromptBuilder] Erro ao ler tabela dedicada ${cliente.tabela_estoque}:`, err)
      return []
    }
  }

  // Tabela unificada ia_concessionarias_estoque: EXIGE instância para nunca misturar clientes
  if (!instancia) {
    return []
  }

  const all: any[] = []
  let offset = 0
  const limit = 250
  const where = encodeURIComponent(`(instancia,eq,${instancia})`)

  while (true) {
    const res = await fetch(
      `${NOCODB_URL}/api/v2/tables/${UNIFIED_ATIVOS_TABLE_ID}/records?where=${where}&limit=${limit}&offset=${offset}`,
      {
        headers: { "xc-token": NOCODB_TOKEN },
        cache: "no-store",
      }
    )
    if (!res.ok) {
      const txt = await res.text()
      throw new Error(
        `Erro ao buscar estoque da instância ${instancia}: ${res.status} ${txt.slice(0, 200)}`
      )
    }
    const data = await res.json()
    const list = data?.list || []
    all.push(...list)
    if (list.length < limit || data?.pageInfo?.isLastPage) break
    offset += limit
    if (offset > 5000) break
  }

  return all
}

export interface SyncPromptResult {
  success: boolean
  skipped?: boolean
  reason?: string
  cliente_id: number | string
  nome?: string
  instancia?: string
  modo?: "padrao" | "personalizado"
  total_veiculos?: number
  prompt_length?: number
  ia_prompt?: string
  error?: string
}

/**
 * Atualiza e salva a coluna `ia_prompt` de UM cliente específico no NocoDB,
 * combinando seus dados cadastrais + estoque ativo exclusivo daquele cliente.
 */
export async function syncClientePrompt(
  clienteOrId: any,
  options?: {
    veiculos?: any[]
    force?: boolean
    forceRebuildTemplate?: boolean
    overridePrompt?: string | null
    overrideModo?: "padrao" | "personalizado"
  }
): Promise<SyncPromptResult> {
  try {
    const cliente =
      typeof clienteOrId === "object" && clienteOrId !== null
        ? clienteOrId
        : await getNocoDBClienteById(clienteOrId)

    if (!cliente) {
      return {
        success: false,
        cliente_id: String(clienteOrId),
        error: "Cliente não encontrado no NocoDB.",
      }
    }

    const clienteId = cliente.Id ?? cliente.id
    const nome = cliente.nome || `Cliente #${clienteId}`
    const instancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()

    if (cliente.tipo_atendimento === "sem_ia" && !options?.force) {
      return {
        success: true,
        skipped: true,
        reason: "Cliente configurado como Sem IA.",
        cliente_id: clienteId,
        nome,
        instancia,
      }
    }

    const veiculosAtivos =
      options?.veiculos ?? (await fetchClientActiveVehiclesForPrompt(cliente))

    const modo: "padrao" | "personalizado" =
      options?.overrideModo ??
      (cliente.ia_prompt_modo === "personalizado" ? "personalizado" : "padrao")

    const baseCustomPrompt =
      options?.overridePrompt !== undefined ? options.overridePrompt : cliente.ia_prompt

    let finalPrompt: string
    if (
      modo === "personalizado" &&
      !options?.forceRebuildTemplate &&
      typeof baseCustomPrompt === "string" &&
      baseCustomPrompt.trim() !== ""
    ) {
      // Preserva o prompt personalizado do cliente, atualizando SOMENTE o bloco <dados> do estoque
      finalPrompt = replaceEstoqueDadosInPrompt(baseCustomPrompt, veiculosAtivos)
    } else {
      // Modo padrão: reconstrói com os dados mais recentes do cadastro + estoque ativo do cliente
      finalPrompt = buildClientPrompt(cliente, veiculosAtivos)
    }

    await updateNocoDBCliente(clienteId, {
      ia_prompt: finalPrompt,
      ia_prompt_modo: modo,
    })

    return {
      success: true,
      cliente_id: clienteId,
      nome,
      instancia,
      modo,
      total_veiculos: veiculosAtivos.length,
      prompt_length: finalPrompt.length,
      ia_prompt: finalPrompt,
    }
  } catch (err: any) {
    console.error("[PromptBuilder] Erro ao sincronizar ia_prompt:", err)
    return {
      success: false,
      cliente_id:
        typeof clienteOrId === "object"
          ? clienteOrId?.Id ?? clienteOrId?.id ?? "unknown"
          : String(clienteOrId),
      error: err?.message || "Erro ao atualizar prompt da IA.",
    }
  }
}
