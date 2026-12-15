import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import { getZinixBankSchema, saveZinixBank } from "@/lib/zinix/api"

export const dynamic = "force-dynamic"

export async function PUT(
  request: Request,
  { params }: { params: { code: string } }
) {
  try {
    const { searchParams } = new URL(request.url)
    const ctx = await resolveZinixClientContext(searchParams.get("clienteId"))
    if (!ctx.ok) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status })
    }

    if (!ctx.idLojaZinix) {
      return NextResponse.json(
        { error: "ID da loja na Zinix não configurado para esta concessionária." },
        { status: 400 }
      )
    }

    const code = String(params.code || "").trim().toLowerCase()
    if (!code) {
      return NextResponse.json({ error: "Código do banco inválido." }, { status: 400 })
    }

    const body = await request.json()
    const rawValues: Record<string, any> = body?.values || {}

    // Consulta o schema oficial do banco na Zinix para separar automaticamente
    // campos `sensitive: true` (secrets) vs `sensitive: false` (configuration)
    const schema = await getZinixBankSchema(code)

    const configuration: Record<string, string> = {}
    const secrets: Record<string, string> = {}

    for (const field of schema.fields || []) {
      const val = rawValues[field.key]
      if (val === undefined || val === null) continue
      const strVal = String(val).trim()
      if (strVal === "") continue

      if (field.sensitive) {
        secrets[field.key] = strVal
      } else {
        configuration[field.key] = strVal
      }
    }

    const payload: any = {
      requested: body?.requested !== undefined ? Boolean(body.requested) : true,
    }
    if (Object.keys(configuration).length > 0) payload.configuration = configuration
    if (Object.keys(secrets).length > 0) payload.secrets = secrets
    if (Array.isArray(body?.clear_secret_fields) && body.clear_secret_fields.length > 0) {
      payload.clear_secret_fields = body.clear_secret_fields
    }
    if (
      Array.isArray(body?.clear_configuration_fields) &&
      body.clear_configuration_fields.length > 0
    ) {
      payload.clear_configuration_fields = body.clear_configuration_fields
    }

    const saved = await saveZinixBank(ctx.idLojaZinix, code, payload)

    return NextResponse.json({
      success: true,
      bank: saved,
      message:
        Object.keys(secrets).length > 0
          ? "Credenciais enviadas com sucesso para a Zinix! O banco entrará em validação pela equipe Zinix."
          : "Configuração do banco atualizada com sucesso na Zinix!",
    })
  } catch (err: any) {
    console.error("[PUT /api/zinix/bancos/[code]] Erro:", err)
    return NextResponse.json(
      {
        error: err?.message || "Falha ao salvar credenciais do banco na Zinix.",
        details: err?.details,
      },
      { status: err?.status || 500 }
    )
  }
}
