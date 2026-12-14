import { NextResponse } from "next/server"
import { listZinixLegalEntities } from "@/lib/zinix/api"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

export async function GET() {
  try {
    const stores = await listZinixLegalEntities()
    return NextResponse.json({ stores }, { status: 200 })
  } catch (err: any) {
    console.error("Erro ao consultar API da Zinix:", err)
    return NextResponse.json(
      { error: err.message || "Falha ao consultar lojas da Zinix" },
      { status: err.status || 500 }
    )
  }
}
