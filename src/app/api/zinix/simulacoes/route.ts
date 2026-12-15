import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import {
  listZinixSimulations,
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

function summarizeSimulation(
  summary: { id: string; status: string; created_at: string; updated_at: string },
  detail: ZinixSimulationDetail | null,
  log: ZinixSimulacaoLogRecord | null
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

  const statusSim = String(detail?.status || summary.status || "").toLowerCase()
  let statusGeral: "aprovado" | "reprovado" | "processando" | "falha" = "reprovado"
  if (bancosComOferta > 0) statusGeral = "aprovado"
  else if (["queued", "processing", "pending"].includes(statusSim)) statusGeral = "processando"
  else if (statusSim === "failed" || bancosFalha > 0) statusGeral = "falha"
  else statusGeral = "reprovado"

  // Valor estimado do veículo / entrada (do log NocoDB ou inferido da 1ª oferta/issue da Zinix)
  const firstOffer = results.flatMap((r) => r.conditions || [])[0]
  const firstIssue = results.flatMap((r) => r.issues || [])[0]

  const valorEntradaCentavos =
    log?.valor_entrada_centavos ??
    firstOffer?.down_payment_cents ??
    firstIssue?.down_payment_cents ??
    null

  const valorVeiculoCentavos =
    log?.valor_veiculo_centavos ??
    (firstOffer?.down_payment_cents != null && firstOffer?.financed_amount_cents != null
      ? firstOffer.down_payment_cents + firstOffer.financed_amount_cents
      : null)

  return {
    id: summary.id,
    status_zinix: statusSim,
    status_geral: statusGeral,
    created_at: detail?.created_at || summary.created_at,
    updated_at: detail?.updated_at || summary.updated_at,
    data_simulacao: log?.data_simulacao || null,
    // Dados do lead e veículo vindos da tabela zinix_simulacoes (se disponíveis)
    nome_cliente: log?.nome_cliente || null,
    telefone: log?.telefone || null,
    cpf_cnpj: log?.cpf_cnpj || null,
    veiculo: log?.veiculo || null,
    placa: log?.placa || null,
    vendedor: log?.vendedor || null,
    valor_veiculo_centavos: valorVeiculoCentavos,
    valor_entrada_centavos: valorEntradaCentavos,
    possui_dados_lead: Boolean(log?.nome_cliente || log?.cpf_cnpj || log?.veiculo),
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
          "Integração pendente: o ID da loja na Zinix (id_loja_zinix) ainda não foi vinculado pelo administrador.",
        cliente_nome: ctx.clientConfig.nome || "Lojista",
        simulations: [],
        pagination: { limit: 15, has_more: false, next_cursor: null },
      })
    }

    const limitParam = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "15", 10)))
    const cursor = searchParams.get("cursor") || undefined
    const from = searchParams.get("from") || undefined
    const to = searchParams.get("to") || undefined
    const zinixStatus = searchParams.get("zinix_status") || undefined
    const ofertaFilter = searchParams.get("oferta") || "todos" // 'todos' | 'aprovadas' | 'reprovadas' | 'processando'
    const search = (searchParams.get("search") || "").trim().toLowerCase()

    const instancia = String(
      ctx.clientConfig.nome_instancia || ctx.clientConfig.whatsapp_instancia || ""
    ).trim()

    // 1. Buscar simulações na Zinix filtradas estritamente pelo id_loja_zinix + logs do NocoDB desta loja
    const fetchLimit = search || ofertaFilter !== "todos" ? Math.max(limitParam, 30) : limitParam

    const [zinixPage, logs] = await Promise.all([
      listZinixSimulations({
        legal_entity_id: ctx.idLojaZinix,
        from,
        to,
        status: zinixStatus,
        limit: fetchLimit,
        cursor,
      }),
      listZinixSimulacoesLogByStore(ctx.idLojaZinix, instancia),
    ])

    const logMap = new Map<string, ZinixSimulacaoLogRecord>()
    for (const l of logs) {
      if (l.simulacao_id) {
        logMap.set(String(l.simulacao_id).trim(), l)
      }
    }

    let rawItems = zinixPage.data || []

    // Se houver busca textual (nome, CPF, telefone, veículo ou UUID), filtramos antes de buscar os detalhes individuais
    if (search) {
      const searchDigits = search.replace(/\D/g, "")
      rawItems = rawItems.filter((item) => {
        const log = logMap.get(item.id)
        if (item.id.toLowerCase().includes(search)) return true
        if (!log) return false
        if ((log.nome_cliente || "").toLowerCase().includes(search)) return true
        if ((log.veiculo || "").toLowerCase().includes(search)) return true
        if ((log.placa || "").toLowerCase().includes(search)) return true
        if (searchDigits.length >= 3) {
          const cpfDigits = String(log.cpf_cnpj || "").replace(/\D/g, "")
          const telDigits = String(log.telefone || "").replace(/\D/g, "")
          if (cpfDigits.includes(searchDigits) || telDigits.includes(searchDigits)) return true
        }
        return false
      })
    }

    // 2. Enriquecer cada simulação da página com GET /v1/simulations/{id}?include=financial_details (concorrência 5)
    const enriched = await runWithConcurrency(rawItems, 5, async (summary) => {
      const log = logMap.get(summary.id) || null
      try {
        const detail = await getZinixSimulationDetail(summary.id, true)
        return summarizeSimulation(summary, detail, log)
      } catch (err) {
        console.warn(`[GET /api/zinix/simulacoes] Falha ao detalhar ${summary.id}:`, err)
        return summarizeSimulation(summary, null, log)
      }
    })

    // 3. Filtro por resultado de oferta
    let filtered = enriched
    if (ofertaFilter === "aprovadas") {
      filtered = enriched.filter((s) => s.status_geral === "aprovado")
    } else if (ofertaFilter === "reprovadas") {
      filtered = enriched.filter((s) => s.status_geral === "reprovado" || s.status_geral === "falha")
    } else if (ofertaFilter === "processando") {
      filtered = enriched.filter((s) => s.status_geral === "processando")
    }

    return NextResponse.json({
      success: true,
      id_loja_zinix: ctx.idLojaZinix,
      cliente_nome: ctx.clientConfig.nome || "Lojista",
      simulations: filtered,
      pagination: zinixPage.pagination,
      resumo_pagina: {
        total: enriched.length,
        aprovadas: enriched.filter((s) => s.status_geral === "aprovado").length,
        reprovadas: enriched.filter((s) => s.status_geral === "reprovado" || s.status_geral === "falha").length,
        processando: enriched.filter((s) => s.status_geral === "processando").length,
      },
    })
  } catch (err: any) {
    console.error("[GET /api/zinix/simulacoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Falha ao consultar simulações na Zinix." },
      { status: err?.status || 500 }
    )
  }
}
