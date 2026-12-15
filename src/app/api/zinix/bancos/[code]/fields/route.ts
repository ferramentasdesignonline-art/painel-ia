import { NextResponse } from "next/server"
import { resolveZinixClientContext } from "@/lib/zinix/client-auth"
import { getZinixBankSchema, getZinixLegalEntityDetails } from "@/lib/zinix/api"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET(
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
        { error: "ID da loja na Zinix não configurado." },
        { status: 400 }
      )
    }

    const code = String(params.code || "").trim().toLowerCase()
    if (!code) {
      return NextResponse.json({ error: "Código do banco inválido." }, { status: 400 })
    }

    const [schema, entityDetails] = await Promise.all([
      getZinixBankSchema(code),
      getZinixLegalEntityDetails(ctx.idLojaZinix).catch(() => null),
    ])

    const currentBank = (entityDetails?.banks || []).find(
      (b) => String(b.code).toLowerCase() === code
    )

    return NextResponse.json({
      success: true,
      code: schema.code,
      name: schema.name,
      fields: schema.fields || [],
      current_configuration: currentBank?.configuration || {},
      configured_secret_fields: currentBank?.configured_secret_fields || [],
      current_status: currentBank?.status || "not_configured",
      enabled_for_simulation: Boolean(currentBank?.enabled_for_simulation),
      has_secret: Boolean(currentBank?.has_secret),
    })
  } catch (err: any) {
    console.error("[GET /api/zinix/bancos/[code]/fields] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Falha ao carregar campos de conexão do banco na Zinix." },
      { status: err?.status || 500 }
    )
  }
}
