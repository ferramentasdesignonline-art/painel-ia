import { NextResponse } from "next/server"
import { getNocoDBClienteById } from "@/lib/nocodb/sistema"
import {
  fetchAllUazapiInstances,
  syncStandardLabelsUazapi,
} from "@/lib/wacloud/uazapi"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { cliente_id, nome_instancia, token: explicitToken, max_per_call, skip_names } = body

    let resolvedToken = explicitToken ? String(explicitToken).trim() : ""
    let resolvedInstancia = nome_instancia ? String(nome_instancia).trim() : ""

    // 1. Se ainda não tem token e passou cliente_id, busca dados do cliente
    if (!resolvedToken && cliente_id) {
      const cliente = await getNocoDBClienteById(cliente_id)
      if (cliente) {
        if (cliente.whatsapp_token) {
          resolvedToken = String(cliente.whatsapp_token).trim()
        }
        if (!resolvedInstancia) {
          resolvedInstancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()
        }
      }
    }

    // 2. Só busca na lista geral da Uazapi se ainda não temos o token (economiza ~1.5s)
    if (!resolvedToken && resolvedInstancia) {
      const allUaz = await fetchAllUazapiInstances()
      const found = allUaz.find(
        (u: any) =>
          String(u?.name || "").trim().toLowerCase() === resolvedInstancia.toLowerCase()
      )
      if (found?.token) {
        resolvedToken = found.token
      }
      if (found && found.status !== "connected") {
        return NextResponse.json(
          {
            ok: false,
            error: `A instância "${found.name}" está ${found.status || "desconectada"}. Conecte o WhatsApp primeiro para criar as etiquetas.`,
          },
          { status: 422 }
        )
      }
    }

    if (!resolvedToken) {
      return NextResponse.json(
        {
          ok: false,
          error: "Informe a instância ou o token do WhatsApp do cliente antes de sincronizar as etiquetas.",
        },
        { status: 400 }
      )
    }

    const result = await syncStandardLabelsUazapi(resolvedToken, 2, {
      concurrency: 1,
      maxPerCall: max_per_call ? Number(max_per_call) : 5,
      skipNames: Array.isArray(skip_names) ? skip_names : undefined,
    })
    return NextResponse.json(result, { status: result.ok || result.criadas > 0 ? 200 : 422 })
  } catch (err: any) {
    console.error("[POST /api/admin/instancias/etiquetas] Erro:", err)
    return NextResponse.json(
      { ok: false, error: err?.message || "Erro interno ao sincronizar etiquetas." },
      { status: 500 }
    )
  }
}
