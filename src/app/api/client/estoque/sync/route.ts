import { NextResponse } from "next/server"
import { getActiveClientConfig } from "@/lib/auth/helpers"
import { syncClienteEstoque } from "@/lib/estoque/sync-engine"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST() {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const result = await syncClienteEstoque(client.id)
    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Erro ao sincronizar estoque.", result },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true, result })
  } catch (err: any) {
    console.error("[POST /api/client/estoque/sync] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro interno ao sincronizar estoque." },
      { status: 500 }
    )
  }
}
