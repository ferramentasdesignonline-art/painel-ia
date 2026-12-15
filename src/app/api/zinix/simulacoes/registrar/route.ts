import { NextResponse } from "next/server"
import { upsertZinixSimulacaoLog } from "@/lib/zinix/simulacoes-db"

export const dynamic = "force-dynamic"

const DEFAULT_SECRET = "autodesign-estoque-sync-2026"

function isAuthorized(request: Request): boolean {
  const expected =
    process.env.ZINIX_WEBHOOK_SECRET ||
    process.env.ESTOQUE_SYNC_SECRET ||
    DEFAULT_SECRET
  const { searchParams } = new URL(request.url)
  const qSecret = searchParams.get("secret") || searchParams.get("token")
  const hSecret = request.headers.get("x-webhook-secret") || request.headers.get("x-sync-secret")
  const auth = request.headers.get("authorization") || ""
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null

  return qSecret === expected || hSecret === expected || bearer === expected
}

/**
 * POST /api/zinix/simulacoes/registrar
 * Endpoint opcional para o n8n registrar/atualizar a simulação na tabela `zinix_simulacoes`.
 * Aceita tanto campos diretos quanto o JSON completo produzido pelo Code Node JS da Zinix.
 */
export async function POST(request: Request) {
  try {
    if (!isAuthorized(request)) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const body = await request.json()
    const resumo = body?.resumo || {}

    const simulacaoId = String(body?.simulacao_id || body?.id || "").trim()
    if (!simulacaoId) {
      return NextResponse.json(
        { error: "Campo obrigatório ausente: simulacao_id" },
        { status: 400 }
      )
    }

    const nowBr = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(new Date())
      .replace(",", "")
      .replace(/\//g, "-")

    const saved = await upsertZinixSimulacaoLog({
      simulacao_id: simulacaoId,
      id_loja_zinix: body?.id_loja_zinix || body?.legal_entity_id || null,
      cliente_id: body?.cliente_id ? String(body.cliente_id) : null,
      instancia: body?.instancia || body?.nome_instancia || null,
      data_simulacao: body?.data_simulacao || nowBr,
      nome_cliente: body?.nome_cliente || resumo?.cliente || null,
      telefone: body?.telefone || resumo?.telefone || null,
      cpf_cnpj: body?.cpf_cnpj || resumo?.cpf_cnpj || null,
      veiculo: body?.veiculo || resumo?.veiculo || null,
      placa: body?.placa || resumo?.placa || null,
      valor_veiculo_centavos:
        body?.valor_veiculo_centavos ?? resumo?.valor_veiculo_centavos ?? null,
      valor_entrada_centavos:
        body?.valor_entrada_centavos ?? resumo?.valor_entrada_informada_centavos ?? null,
      status_geral: body?.status_geral || resumo?.status_geral || null,
      status_geral_descricao:
        body?.status_geral_descricao || resumo?.status_geral_descricao || null,
      bancos_com_oferta: body?.bancos_com_oferta ?? resumo?.bancos_com_oferta ?? null,
      total_bancos: body?.total_bancos ?? resumo?.total_bancos ?? null,
      vendedor: body?.vendedor || null,
      texto_vendedor: body?.texto_vendedor || null,
      bancos_json: body?.bancos ? JSON.stringify(body.bancos) : body?.bancos_json || null,
    })

    return NextResponse.json({ success: true, record: saved })
  } catch (err: any) {
    console.error("[POST /api/zinix/simulacoes/registrar] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro interno ao registrar simulação Zinix." },
      { status: 500 }
    )
  }
}
