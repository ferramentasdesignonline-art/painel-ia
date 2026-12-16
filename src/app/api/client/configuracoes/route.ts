import { NextResponse } from "next/server"
import { getActiveClientConfig } from "@/lib/auth/helpers"
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"

export const dynamic = "force-dynamic"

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
      instagram: cliente.instagram || "",
      site: cliente.site || "",
      endereco: cliente.endereco || "",
      horario_funcionamento: cliente.horario_funcionamento || "",
      ia_dias_resposta: cliente.ia_dias_resposta || null,
      ia_ativa: Boolean(cliente.ia_ativa),
      tipo_atendimento: cliente.tipo_atendimento || "ia",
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

    if (body.nome_agente !== undefined) {
      payload.nome_agente = String(body.nome_agente || "").trim()
    }
    if (body.identificar_como_ia !== undefined) {
      payload.identificar_como_ia = Boolean(body.identificar_como_ia)
    }
    if (body.instagram !== undefined) {
      payload.instagram = String(body.instagram || "").trim()
    }
    if (body.site !== undefined) {
      payload.site = String(body.site || "").trim()
    }
    if (body.endereco !== undefined) {
      payload.endereco = String(body.endereco || "").trim()
    }
    if (body.horario_funcionamento !== undefined) {
      payload.horario_funcionamento = String(body.horario_funcionamento || "").trim()
    }
    if (body.ia_dias_resposta !== undefined) {
      payload.ia_dias_resposta =
        typeof body.ia_dias_resposta === "string"
          ? body.ia_dias_resposta
          : JSON.stringify(body.ia_dias_resposta)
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
