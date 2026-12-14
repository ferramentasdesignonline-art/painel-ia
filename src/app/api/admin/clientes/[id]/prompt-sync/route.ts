import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth/session"
import { getNocoDBClienteById } from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"

export const dynamic = "force-dynamic"

/**
 * POST /api/admin/clientes/[id]/prompt-sync
 * Reconstrói/atualiza a coluna `ia_prompt` deste cliente específico com:
 * - os dados atuais do cadastro (ou overrides enviados no body antes de salvar)
 * - o estoque ativo exclusivo deste cliente no NocoDB
 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession()
    if (!session || session.role !== "master_admin") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
    }

    let body: any = {}
    try {
      const txt = await request.text()
      if (txt.trim()) body = JSON.parse(txt)
    } catch {}

    const existing = await getNocoDBClienteById(params.id)
    if (!existing) {
      return NextResponse.json({ error: "Cliente não encontrado" }, { status: 404 })
    }

    // Permite pré-visualizar/sincronizar já considerando edições ainda no formulário
    const mergedClient = {
      ...existing,
      ...(body.nome !== undefined ? { nome: body.nome } : {}),
      ...(body.ia_nome !== undefined ? { ia_nome: body.ia_nome } : {}),
      ...(body.ia_site !== undefined ? { ia_site: body.ia_site } : {}),
      ...(body.ia_instagram !== undefined ? { ia_instagram: body.ia_instagram } : {}),
      ...(body.ia_endereco !== undefined ? { ia_endereco: body.ia_endereco } : {}),
      ...(body.ia_horarios !== undefined ? { ia_horarios: body.ia_horarios } : {}),
      ...(body.ia_falar_assistente_virtual !== undefined
        ? { ia_falar_assistente_virtual: Boolean(body.ia_falar_assistente_virtual) }
        : {}),
    }

    const result = await syncClientePrompt(mergedClient, {
      force: true,
      forceRebuildTemplate: Boolean(body.force_rebuild),
      overrideModo:
        body.ia_prompt_modo === "personalizado"
          ? "personalizado"
          : body.ia_prompt_modo === "padrao"
          ? "padrao"
          : undefined,
      overridePrompt:
        body.ia_prompt_modo === "personalizado" && typeof body.ia_prompt === "string"
          ? body.ia_prompt
          : undefined,
    })

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Falha ao atualizar prompt" },
        { status: 500 }
      )
    }

    return NextResponse.json(result)
  } catch (err: any) {
    console.error("[POST /api/admin/clientes/[id]/prompt-sync] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro interno ao atualizar prompt" },
      { status: 500 }
    )
  }
}
