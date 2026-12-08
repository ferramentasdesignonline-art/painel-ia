import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth/session"
import {
  syncClienteEstoque,
  syncTodosClientesEstoque,
} from "@/lib/estoque/sync-engine"
import { updateNocoDBCliente } from "@/lib/nocodb/sistema"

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
  // 1. Verifica chave secreta (header x-cron-secret, Authorization Bearer, ou query ?secret=...)
  const expected = getExpectedSecret()
  const { searchParams } = new URL(request.url)
  const querySecret = searchParams.get("secret") || searchParams.get("token")
  const headerSecret = request.headers.get("x-cron-secret") || request.headers.get("x-sync-secret")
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

  // 2. Verifica sessão autenticada de Master Admin no painel
  try {
    const session = await getSession()
    if (session?.role === "master_admin") {
      return true
    }
  } catch {}

  return false
}

/**
 * GET /api/cron/estoque-sync
 * - Sem cliente_id: atualiza TODOS os clientes ativos com IA e integração externa (ignora estoque direto do CRM)
 * - Com ?cliente_id=ID: atualiza apenas aquele cliente
 */
export async function GET(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json(
      { success: false, error: "Não autorizado. Informe a chave secreta ou autentique-se como administrador." },
      { status: 401 }
    )
  }

  try {
    const { searchParams } = new URL(request.url)
    const clienteId = searchParams.get("cliente_id") || searchParams.get("id")

    if (clienteId) {
      const result = await syncClienteEstoque(clienteId)
      return NextResponse.json(result, { status: result.success ? 200 : 422 })
    }

    const summary = await syncTodosClientesEstoque()
    return NextResponse.json(summary)
  } catch (err: any) {
    console.error("[GET /api/cron/estoque-sync] Erro:", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Erro interno na sincronização de estoque." },
      { status: 500 }
    )
  }
}

/**
 * POST /api/cron/estoque-sync
 * Body opcional:
 * - {} ou { all: true }: sincroniza TODOS os clientes ativos com IA e integração externa
 * - { cliente_id: 34, estoque_sync_config?: {...}, salvar_config?: boolean }: sincroniza 1 cliente específico
 */
export async function POST(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json(
      { success: false, error: "Não autorizado. Informe a chave secreta ou autentique-se como administrador." },
      { status: 401 }
    )
  }

  try {
    let body: any = {}
    try {
      const text = await request.text()
      if (text.trim()) body = JSON.parse(text)
    } catch {}

    const { searchParams } = new URL(request.url)
    const clienteId = body?.cliente_id || body?.id || searchParams.get("cliente_id")

    if (clienteId) {
      // Se o painel enviou a config recém-editada junto com o clique de "Sincronizar Agora", salva primeiro
      if (body?.estoque_sync_config && body?.salvar_config !== false) {
        try {
          await updateNocoDBCliente(clienteId, {
            estoque_sync_config: body.estoque_sync_config,
          })
        } catch (saveErr) {
          console.warn("[POST /api/cron/estoque-sync] Aviso ao pré-salvar config:", saveErr)
        }
      }

      const result = await syncClienteEstoque(clienteId, {
        overrideConfig: body?.estoque_sync_config || undefined,
        allowEmpty: Boolean(body?.allow_empty),
      })
      return NextResponse.json(result, { status: result.success ? 200 : 422 })
    }

    const summary = await syncTodosClientesEstoque()
    return NextResponse.json(summary)
  } catch (err: any) {
    console.error("[POST /api/cron/estoque-sync] Erro:", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Erro interno na sincronização de estoque." },
      { status: 500 }
    )
  }
}
