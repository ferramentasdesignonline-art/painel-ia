import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import {
  getZinixSimulationDetail,
  type ZinixSimulationDetail,
} from "@/lib/zinix/api"
import {
  listZinixSimulacoesLogByStore,
  type ZinixSimulacaoLogRecord,
} from "@/lib/zinix/simulacoes-db"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

const NOMES_BANCOS: Record<string, string> = {
  bv: "Banco BV",
  c6: "C6 Bank",
  pan: "Banco Pan",
  santander: "Santander",
  itau: "Itaú",
  bradesco: "Bradesco",
  safra: "Safra",
  daycoval: "Daycoval",
  omni: "Omni",
  btg: "BTG Pactual",
  carbank: "CarBank",
  altis: "Altis",
  autobanking: "AutoBanking",
  fontecred: "Fontecred",
  honda: "Honda",
  hyundai: "Hyundai",
  kuna: "Kuna",
  volkswagen: "Volkswagen",
  yamaha: "Yamaha",
}

function nomeBancoExibicao(code: string): string {
  const c = String(code || "").toLowerCase()
  return NOMES_BANCOS[c] || c.toUpperCase()
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let idx = 0
  async function loop() {
    while (true) {
      const i = idx++
      if (i >= items.length) break
      results[i] = await worker(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => loop()))
  return results
}

/**
 * Extrai YYYY-MM-DD de formatos como "15-12-2026 09:47", "15/12/2026", "2026-12-15..." ou CreatedAt.
 */
function extractYMD(record: ZinixSimulacaoLogRecord): string | null {
  const candidates = [record.data_simulacao, record.CreatedAt]
  for (const raw of candidates) {
    if (!raw) continue
    const s = String(raw).trim()
    // DD-MM-YYYY ou DD/MM/YYYY
    const br = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/)
    if (br) return `${br[3]}-${br[2]}-${br[1]}`
    // YYYY-MM-DD
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  }
  return null
}

function summarizeSimulation(
  log: ZinixSimulacaoLogRecord,
  detail: ZinixSimulationDetail | null
) {
  const results = detail?.results || []

  let bancosComOferta = 0
  let bancosReprovados = 0
  let bancosFalha = 0
  let melhorParcela: {
    bank: string
    bank_name: string
    installments: number
    installment_value_cents: number
    down_payment_cents: number | null
    financed_amount_cents: number | null
    monthly_rate: number | null
  } | null = null

  const bancosResumo = results.map((r) => {
    const validConds = (r.conditions || []).filter(
      (c) => c.installments && c.installment_value_cents > 0
    )
    const temOferta = validConds.length > 0
    if (temOferta) bancosComOferta++
    else if (r.status === "failed" || r.status === "timed_out") bancosFalha++
    else if (r.status === "rejected") bancosReprovados++

    for (const c of validConds) {
      if (
        !melhorParcela ||
        c.installment_value_cents < melhorParcela.installment_value_cents
      ) {
        melhorParcela = {
          bank: r.bank,
          bank_name: nomeBancoExibicao(r.bank),
          installments: c.installments,
          installment_value_cents: c.installment_value_cents,
          down_payment_cents: c.down_payment_cents ?? null,
          financed_amount_cents: c.financed_amount_cents ?? null,
          monthly_rate: c.monthly_rate ?? null,
        }
      }
    }

    return {
      code: r.bank,
      name: nomeBancoExibicao(r.bank),
      status: r.status,
      tem_oferta: temOferta,
      total_ofertas: validConds.length,
    }
  })

  const statusSim = String(detail?.status || log.status_geral || "").toLowerCase()
  let statusGeral: "aprovado" | "reprovado" | "processando" | "falha" = "reprovado"
  if (bancosComOferta > 0) statusGeral = "aprovado"
  else if (["queued", "processing", "pending"].includes(statusSim)) statusGeral = "processando"
  else if (statusSim === "failed" || bancosFalha > 0) statusGeral = "falha"
  else statusGeral = "reprovado"

  const firstOffer = results.flatMap((r) => r.conditions || [])[0]
  const firstIssue = results.flatMap((r) => r.issues || [])[0]

  const valorEntradaCentavos =
    log.valor_entrada_centavos ??
    firstOffer?.down_payment_cents ??
    firstIssue?.down_payment_cents ??
    null

  const valorVeiculoCentavos =
    log.valor_veiculo_centavos ??
    (firstOffer?.down_payment_cents != null && firstOffer?.financed_amount_cents != null
      ? firstOffer.down_payment_cents + firstOffer.financed_amount_cents
      : null)

  return {
    id: String(log.simulacao_id).trim(),
    status_zinix: statusSim,
    status_geral: statusGeral,
    created_at: detail?.created_at || log.CreatedAt || null,
    updated_at: detail?.updated_at || null,
    data_simulacao: log.data_simulacao || null,
    nome_cliente: log.nome_cliente || null,
    telefone: log.telefone || null,
    cpf_cnpj: log.cpf_cnpj || null,
    veiculo: log.veiculo || null,
    placa: log.placa || null,
    vendedor: log.vendedor || null,
    valor_veiculo_centavos: valorVeiculoCentavos,
    valor_entrada_centavos: valorEntradaCentavos,
    possui_dados_lead: Boolean(log.nome_cliente || log.cpf_cnpj || log.veiculo),
    progress: detail?.progress || null,
    total_bancos: results.length,
    bancos_com_oferta: bancosComOferta,
    bancos_reprovados: bancosReprovados,
    bancos_falha: bancosFalha,
    bancos_resumo: bancosResumo,
    melhor_parcela: melhorParcela,
    results,
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const ctx = await resolveZinixClientContext(searchParams.get("clienteId"))
    if (!ctx.ok) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status })
    }

    if (!ctx.idLojaZinix) {
      return NextResponse.json({
        pendente: true,
        error:
          "Integração pendente: o ID da loja bancária ainda não foi vinculado pelo administrador.",
        cliente_nome: ctx.clientConfig.nome || "Lojista",
        simulations: [],
        pagination: { page: 1, limit: 15, total: 0, total_pages: 1, has_more: false },
      })
    }

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "15", 10)))
    const from = searchParams.get("from") || undefined
    const to = searchParams.get("to") || undefined
    const ofertaFilter = searchParams.get("oferta") || "todos"
    const search = (searchParams.get("search") || "").trim().toLowerCase()

    const instancia = String(
      ctx.clientConfig.nome_instancia || ctx.clientConfig.whatsapp_instancia || ""
    ).trim()

    // 1. Fonte de verdade: SOMENTE simulações gravadas na tabela `zinix_simulacoes` para esta loja
    const allLogs = await listZinixSimulacoesLogByStore(ctx.idLojaZinix, instancia)

    // Deduplica por simulacao_id mantendo o mais recente
    const seen = new Set<string>()
    let filteredLogs = allLogs.filter((l) => {
      const sid = String(l.simulacao_id || "").trim()
      if (!sid || seen.has(sid)) return false
      seen.add(sid)
      return true
    })

    // Filtro por data (from / to YYYY-MM-DD)
    if (from || to) {
      filteredLogs = filteredLogs.filter((l) => {
        const ymd = extractYMD(l)
        if (!ymd) return false
        if (from && ymd < from) return false
        if (to && ymd > to) return false
        return true
      })
    }

    // Filtro de busca textual (nome, CPF, telefone, veículo, placa)
    if (search) {
      const searchDigits = search.replace(/\D/g, "")
      filteredLogs = filteredLogs.filter((l) => {
        if ((l.nome_cliente || "").toLowerCase().includes(search)) return true
        if ((l.veiculo || "").toLowerCase().includes(search)) return true
        if ((l.placa || "").toLowerCase().includes(search)) return true
        if (searchDigits.length >= 3) {
          const cpfDigits = String(l.cpf_cnpj || "").replace(/\D/g, "")
          const telDigits = String(l.telefone || "").replace(/\D/g, "")
          if (cpfDigits.includes(searchDigits) || telDigits.includes(searchDigits)) return true
        }
        return false
      })
    }

    const totalLogs = filteredLogs.length
    const totalPages = Math.max(1, Math.ceil(totalLogs / limit))
    const offset = (page - 1) * limit
    const pageLogs = filteredLogs.slice(offset, offset + limit)

    // 2. Consulta resultados bancários detalhados para as simulações desta página
    const enriched = await runWithConcurrency(pageLogs, 5, async (log) => {
      const simId = String(log.simulacao_id).trim()
      try {
        const detail = await getZinixSimulationDetail(simId, true)
        return summarizeSimulation(log, detail)
      } catch (err) {
        console.warn(`[GET /api/zinix/simulacoes] Falha ao detalhar ${simId}:`, err)
        return summarizeSimulation(log, null)
      }
    })

    // 3. Filtro por status de oferta
    let finalList = enriched
    if (ofertaFilter === "aprovadas") {
      finalList = enriched.filter((s) => s.status_geral === "aprovado")
    } else if (ofertaFilter === "reprovadas") {
      finalList = enriched.filter(
        (s) => s.status_geral === "reprovado" || s.status_geral === "falha"
      )
    } else if (ofertaFilter === "processando") {
      finalList = enriched.filter((s) => s.status_geral === "processando")
    }

    return NextResponse.json({
      success: true,
      cliente_nome: ctx.clientConfig.nome || "Lojista",
      simulations: finalList,
      pagination: {
        page,
        limit,
        total: totalLogs,
        total_pages: totalPages,
        has_more: page < totalPages,
      },
      resumo_pagina: {
        total: enriched.length,
        aprovadas: enriched.filter((s) => s.status_geral === "aprovado").length,
        reprovadas: enriched.filter(
          (s) => s.status_geral === "reprovado" || s.status_geral === "falha"
        ).length,
        processando: enriched.filter((s) => s.status_geral === "processando").length,
      },
    })
  } catch (err: any) {
    console.error("[GET /api/zinix/simulacoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Falha ao consultar simulações." },
      { status: err?.status || 500 }
    )
  }
}
