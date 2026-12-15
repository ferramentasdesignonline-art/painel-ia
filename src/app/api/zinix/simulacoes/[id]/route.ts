import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import { getZinixSimulationDetail } from "@/lib/zinix/api"
import { getZinixSimulacaoLogBySimId } from "@/lib/zinix/simulacoes-db"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(request.url)
    const ctx = await resolveZinixClientContext(searchParams.get("clienteId"))
    if (!ctx.ok) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status })
    }

    if (!ctx.idLojaZinix) {
      return NextResponse.json(
        { error: "ID da loja na Zinix não configurado." },
        { status: 400 }
      )
    }

    const simId = String(params.id || "").trim()
    if (!simId) {
      return NextResponse.json({ error: "ID da simulação inválido." }, { status: 400 })
    }

    const [detail, log] = await Promise.all([
      getZinixSimulationDetail(simId, true),
      getZinixSimulacaoLogBySimId(simId),
    ])

    // Garantia estrita de isolamento: jamais retornar simulação pertencente a outro CNPJ
    if (
      detail?.legal_entity_id &&
      detail.legal_entity_id.toLowerCase() !== ctx.idLojaZinix.toLowerCase() &&
      ctx.role !== "master_admin"
    ) {
      return NextResponse.json(
        { error: "Esta simulação não pertence à sua concessionária." },
        { status: 403 }
      )
    }

    return NextResponse.json({
      success: true,
      simulation: detail,
      lead: log || null,
    })
  } catch (err: any) {
    console.error("[GET /api/zinix/simulacoes/[id]] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Falha ao consultar detalhe da simulação na Zinix." },
      { status: err?.status || 500 }
    )
  }
}
