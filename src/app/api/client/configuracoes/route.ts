import { NextResponse } from "next/server"
import { getActiveClientConfig } from "@/lib/auth/helpers"
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"

export const dynamic = "force-dynamic"

function safeJsonParse(val: any, fallback: any = null) {
  if (!val) return fallback
  if (typeof val === "object") return val
  try {
    return JSON.parse(String(val))
  } catch {
    return fallback
  }
}

export async function GET() {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const cliente = await getNocoDBClienteById(client.id)
    if (!cliente) {
      return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 })
    }

    return NextResponse.json({
      id: cliente.id,
      nome_empresa: cliente.nome_empresa || "",
      nome_agente: cliente.nome_agente || "",
      identificar_como_ia: cliente.identificar_como_ia !== false,
      ia_ativa: Boolean(cliente.ia_ativa),
      instagram: cliente.instagram || "",
      site: cliente.site || "",
      horario_funcionamento: cliente.horario_funcionamento || "",
      endereco: cliente.endereco || "",
      endereco_estruturado: safeJsonParse(cliente.endereco_estruturado, null),
      ia_dias_resposta: safeJsonParse(cliente.ia_dias_resposta, null),
      aviso_modo: cliente.aviso_modo || "fixo",
      numero_aviso: cliente.numero_aviso || "",
      aviso_numeros: safeJsonParse(cliente.aviso_numeros, null),
      roleta_vendedores: safeJsonParse(cliente.roleta_vendedores, []),
      followup_config: safeJsonParse(cliente.followup_config, null),
      aviso_instancia_fixa: cliente.aviso_instancia_fixa || "davi",
    })
  } catch (err: any) {
    console.error("[GET /api/client/configuracoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro ao carregar configurações." },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const body = await request.json()
    const payload: Record<string, any> = {}

    if (body.ia_ativa !== undefined) payload.ia_ativa = Boolean(body.ia_ativa)
    if (body.nome_agente !== undefined) payload.nome_agente = String(body.nome_agente || "").trim()
    if (body.identificar_como_ia !== undefined) payload.identificar_como_ia = Boolean(body.identificar_como_ia)
    if (body.instagram !== undefined) payload.instagram = String(body.instagram || "").trim()
    if (body.site !== undefined) payload.site = String(body.site || "").trim()
    if (body.horario_funcionamento !== undefined) {
      payload.horario_funcionamento = String(body.horario_funcionamento || "").trim()
    }
    if (body.endereco !== undefined) payload.endereco = String(body.endereco || "").trim()
    if (body.endereco_estruturado !== undefined) {
      payload.endereco_estruturado =
        typeof body.endereco_estruturado === "string"
          ? body.endereco_estruturado
          : JSON.stringify(body.endereco_estruturado)
    }
    if (body.ia_dias_resposta !== undefined) {
      payload.ia_dias_resposta =
        typeof body.ia_dias_resposta === "string"
          ? body.ia_dias_resposta
          : JSON.stringify(body.ia_dias_resposta)
    }
    if (body.aviso_modo !== undefined) {
      payload.aviso_modo = String(body.aviso_modo || "fixo")
      if (payload.aviso_modo === "instancia_fixa") {
        payload.aviso_instancia_fixa = "davi"
      }
    }
    if (body.numero_aviso !== undefined) payload.numero_aviso = String(body.numero_aviso || "").trim()
    if (body.aviso_numeros !== undefined) {
      payload.aviso_numeros =
        typeof body.aviso_numeros === "string" ? body.aviso_numeros : JSON.stringify(body.aviso_numeros)
    }
    if (body.roleta_vendedores !== undefined) {
      payload.roleta_vendedores =
        typeof body.roleta_vendedores === "string"
          ? body.roleta_vendedores
          : JSON.stringify(body.roleta_vendedores)
    }
    if (body.followup_config !== undefined) {
      payload.followup_config =
        typeof body.followup_config === "string"
          ? body.followup_config
          : JSON.stringify(body.followup_config)
    }

    if (Object.keys(payload).length === 0) {
      return NextResponse.json({ error: "Nenhum campo para atualizar." }, { status: 400 })
    }

    await updateNocoDBCliente(client.id, payload)
    await syncClientePrompt(client.id).catch((err: any) =>
      console.warn("[PATCH /api/client/configuracoes] Erro ao sincronizar prompt:", err)
    )

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error("[PATCH /api/client/configuracoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro ao salvar configurações." },
      { status: 500 }
    )
  }
}
