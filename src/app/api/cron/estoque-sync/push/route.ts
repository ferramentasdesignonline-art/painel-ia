import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth/session"
import { getNocoDBClientes, getNocoDBClienteById } from "@/lib/nocodb/sistema"
import { normalizeOlxPayload } from "@/lib/estoque/connectors"
import { parseEstoqueSyncConfig, type EstoqueSyncProvider } from "@/lib/estoque/connectors/types"
import { syncClienteEstoque } from "@/lib/estoque/sync-engine"

export const dynamic = "force-dynamic"
export const maxDuration = 60
export const preferredRegion = ["gru1"]

const DEFAULT_SYNC_SECRET = "autodesign-estoque-sync-2026"

function getExpectedSecret(): string {
  return (
    process.env.ESTOQUE_SYNC_SECRET ||
    process.env.CRON_SECRET ||
    DEFAULT_SYNC_SECRET
  )
}

async function isAuthorized(request: Request): Promise<boolean> {
  const expected = getExpectedSecret()
  const { searchParams } = new URL(request.url)
  const querySecret = searchParams.get("secret") || searchParams.get("token")
  const headerSecret =
    request.headers.get("x-cron-secret") || request.headers.get("x-sync-secret")
  const authHeader = request.headers.get("authorization") || ""
  const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null

  if (
    (querySecret && querySecret === expected) ||
    (headerSecret && headerSecret === expected) ||
    (bearerSecret && bearerSecret === expected)
  ) {
    return true
  }

  try {
    const session = await getSession()
    if (session?.role === "master_admin") return true
  } catch {}

  return false
}

/**
 * POST /api/cron/estoque-sync/push
 *
 * Endpoint de RECEBIMENTO ASSÍNCRONO (Push) para fluxos demorados no n8n
 * (ex: OLX que demora ~20 min e estouraria o timeout de 60s da Vercel se fosse Pull).
 *
 * Como usar no último nó HTTP Request do n8n (Schedule Trigger diário):
 *   POST https://crm.autodesignonline.com.br/api/cron/estoque-sync/push?secret=autodesign-estoque-sync-2026&instancia=S23Multimarcas&provider=olx
 *   Body (JSON):
 *     - Pode enviar o array direto de veículos: [ { anuncio_id, marca, modelo, ... }, ... ]
 *     - OU objeto envelope: { "instancia": "S23Multimarcas", "cliente_id": 37, "provider": "olx", "veiculos": [ ... ] }
 */
export async function POST(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json(
      { success: false, error: "Não autorizado. Informe ?secret=... ou autentique-se como admin." },
      { status: 401 }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const rawBody = await request.json()

    const isArrayBody = Array.isArray(rawBody)
    const clienteIdParam =
      (!isArrayBody && (rawBody?.cliente_id || rawBody?.clienteId)) ||
      searchParams.get("cliente_id") ||
      searchParams.get("id") ||
      ""
    const instanciaParam =
      (!isArrayBody && (rawBody?.instancia || rawBody?.nome_instancia)) ||
      searchParams.get("instancia") ||
      ""
    const providerParam = (
      (!isArrayBody && rawBody?.provider) ||
      searchParams.get("provider") ||
      "olx"
    ) as EstoqueSyncProvider
    const allowEmpty = Boolean(!isArrayBody && rawBody?.allow_empty)

    // 1. Localiza o cliente no NocoDB
    let cliente: any = null
    if (clienteIdParam) {
      cliente = await getNocoDBClienteById(clienteIdParam)
    }
    if (!cliente && instanciaParam) {
      const target = String(instanciaParam).trim().toLowerCase()
      const all = await getNocoDBClientes()
      cliente = all.find(
        (c: any) =>
          String(c?.nome_instancia || "").trim().toLowerCase() === target ||
          String(c?.whatsapp_instancia || "").trim().toLowerCase() === target ||
          String(c?.slug || "").trim().toLowerCase() === target
      )
    }

    if (!cliente) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Cliente não encontrado. Informe cliente_id ou instancia na query string ou no body JSON (ex: ?instancia=S23Multimarcas).",
        },
        { status: 404 }
      )
    }

    // 2. Extrai e normaliza o array de veículos enviado pelo n8n
    const vehiclesSource = isArrayBody
      ? rawBody
      : rawBody?.veiculos || rawBody?.ads || rawBody?.data || rawBody?.items || rawBody?.results || []

    const normalizedVehicles = normalizeOlxPayload(vehiclesSource)

    const existingConfig = parseEstoqueSyncConfig(cliente.estoque_sync_config)
    const result = await syncClienteEstoque(cliente, {
      preFetchedVehicles: normalizedVehicles,
      allowEmpty,
      overrideConfig: {
        ...existingConfig,
        provider: existingConfig.provider !== "crm" ? existingConfig.provider : providerParam,
      },
    })

    return NextResponse.json(result, { status: result.success ? 200 : 422 })
  } catch (err: any) {
    console.error("[POST /api/cron/estoque-sync/push] Erro:", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Erro interno ao processar push de estoque." },
      { status: 500 }
    )
  }
}
