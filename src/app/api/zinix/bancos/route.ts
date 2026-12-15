import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import { getZinixStoreBanksComplete } from "@/lib/zinix/api"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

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
        bancos: [],
        resumo: {
          total: 0,
          conectados: 0,
          com_erro: 0,
          em_validacao: 0,
          desativados: 0,
          disponiveis: 0,
        },
      })
    }

    const data = await getZinixStoreBanksComplete(ctx.idLojaZinix)

    return NextResponse.json({
      success: true,
      id_loja_zinix: ctx.idLojaZinix,
      cliente_nome: ctx.clientConfig.nome || "Lojista",
      loja: data.loja,
      bancos: data.bancos,
      resumo: data.resumo,
      ultima_sincronizacao: new Date().toISOString(),
    })
  } catch (err: any) {
    console.error("[GET /api/zinix/bancos] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Falha ao consultar bancos na Zinix." },
      { status: err?.status || 500 }
    )
  }
}
