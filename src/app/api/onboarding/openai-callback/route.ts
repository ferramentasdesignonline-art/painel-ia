import { NextResponse } from "next/server"
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"

export const dynamic = "force-dynamic"

const DEFAULT_SECRET = "autodesign-estoque-sync-2026"

function isAuthorized(request: Request): boolean {
  const expected =
    process.env.ONBOARDING_CALLBACK_SECRET ||
    process.env.ESTOQUE_SYNC_SECRET ||
    DEFAULT_SECRET
  const { searchParams } = new URL(request.url)
  const qSecret = searchParams.get("secret") || searchParams.get("token")
  const hSecret = request.headers.get("x-webhook-secret") || request.headers.get("x-callback-secret")
  const auth = request.headers.get("authorization") || ""
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null

  return qSecret === expected || hSecret === expected || bearer === expected
}

/**
 * POST /api/onboarding/openai-callback
 * Recebe do n8n a chave OpenAI e os nomes dos modelos provisionados para o cliente.
 */
export async function POST(request: Request) {
  try {
    if (!isAuthorized(request)) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const body = await request.json()
    const clienteId = body?.cliente_id || body?.id
    if (!clienteId) {
      return NextResponse.json({ error: "cliente_id é obrigatório." }, { status: 400 })
    }

    const existing = await getNocoDBClienteById(clienteId)
    if (!existing) {
      return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 })
    }

    const apiKey = body?.openai_token || body?.api_openai || body?.llm_api_key || body?.api_key || null
    const updatePayload: Record<string, any> = {}

    if (apiKey) {
      updatePayload.openai_token = String(apiKey).trim()
      updatePayload.llm_api_key = String(apiKey).trim()
    }

    if (body?.modelos) {
      const listaModelos: string[] = Array.isArray(body.modelos)
        ? body.modelos.map((m: any) => String(m?.model_name || m || "").trim()).filter(Boolean)
        : String(body.modelos)
            .split(/[\n,]+/)
            .map((m) => m.trim())
            .filter(Boolean)

      for (const m of listaModelos) {
        const lower = m.toLowerCase()
        if (lower.includes("4.1-mini")) updatePayload["gpt-4.1-mini"] = m
        else if (lower.includes("4o-mini")) updatePayload["gpt-4o-mini"] = m
        else if (lower.includes("5.4-mini")) updatePayload["gpt-5.4-mini"] = m
        else if (lower.includes("5.4")) updatePayload["gpt-5.4"] = m
        else if (lower.includes("4o")) updatePayload["gpt-4o"] = m
      }
    }
    if (body["gpt-4o-mini"] !== undefined || body.gpt_4o_mini !== undefined) {
      updatePayload["gpt-4o-mini"] = body["gpt-4o-mini"] ?? body.gpt_4o_mini
    }
    if (body["gpt-4.1-mini"] !== undefined || body.gpt_4_1_mini !== undefined) {
      updatePayload["gpt-4.1-mini"] = body["gpt-4.1-mini"] ?? body.gpt_4_1_mini
    }
    if (body["gpt-4o"] !== undefined || body.gpt_4o !== undefined) {
      updatePayload["gpt-4o"] = body["gpt-4o"] ?? body.gpt_4o
    }
    if (body["gpt-5.4"] !== undefined || body.gpt_5_4 !== undefined) {
      updatePayload["gpt-5.4"] = body["gpt-5.4"] ?? body.gpt_5_4
    }
    if (body["gpt-5.4-mini"] !== undefined || body.gpt_5_4_mini !== undefined) {
      updatePayload["gpt-5.4-mini"] = body["gpt-5.4-mini"] ?? body.gpt_5_4_mini
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { error: "Nenhum campo de token ou modelo OpenAI informado." },
        { status: 400 }
      )
    }

    await updateNocoDBCliente(clienteId, updatePayload)

    return NextResponse.json({
      success: true,
      cliente_id: clienteId,
      updated_fields: Object.keys(updatePayload),
    })
  } catch (err: any) {
    console.error("[POST /api/onboarding/openai-callback] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro interno ao salvar credenciais OpenAI." },
      { status: 500 }
    )
  }
}
