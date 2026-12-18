import { NextResponse } from "next/server"
import { getActiveClientConfig } from "@/lib/auth/helpers"
import { syncClienteEstoque } from "@/lib/estoque/sync-engine"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    if (client.estoque_sistema === "olx") {
      const origin =
        req.headers.get("origin") ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://crm.autodesignonline.com.br"
      const callbackUrl = `${origin.replace(/\/$/, "")}/api/estoque/olx-callback`

      // Dispara o fluxo assíncrono da OLX no n8n sem bloquear a resposta
      fetch("https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-olx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente_id: client.id,
          instancia: client.instancia,
          callback_url: callbackUrl,
        }),
      }).catch((err) => console.error("[OLX sync dispatch] Erro:", err))

      return NextResponse.json({
        success: true,
        async: true,
        message:
          "Sincronização da OLX iniciada em segundo plano! Isso leva alguns minutinhos e seu estoque será atualizado automaticamente.",
      })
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
