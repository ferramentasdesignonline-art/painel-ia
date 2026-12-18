import { NextRequest, NextResponse } from "next/server"
import { getNocoDBClienteById, getNocoDBClientes } from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const TABLE_ESTOQUE = process.env.NOCODB_TABLE_ESTOQUE || "m9udtapg7mx4jrh"
const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

async function nocodbReq(path: string, method = "GET", body?: any) {
  const res = await fetch(`${NOCODB_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "xc-token": NOCODB_TOKEN,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => "")
    throw new Error(`NocoDB ${method} ${path} falhou (${res.status}): ${txt.slice(0, 200)}`)
  }
  return res.json().catch(() => ({}))
}

function cleanStr(v: any): string {
  return v === null || v === undefined ? "" : String(v).trim()
}

function normalizePrice(v: any): number | null {
  if (v === null || v === undefined || v === "") return null
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  const s = String(v).replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".")
  const n = Number(s)
  return Number.isFinite(n) && n > 0 ? n : null
}

function normalizeKm(v: any): number | null {
  if (v === null || v === undefined || v === "") return null
  const n = Number(String(v).replace(/\D/g, ""))
  return Number.isFinite(n) ? n : null
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const clienteIdRaw = body?.cliente_id ?? body?.clienteId
    const instanciaRaw = cleanStr(body?.instancia || body?.instance)
    const rawList = Array.isArray(body)
      ? body
      : Array.isArray(body?.veiculos)
        ? body.veiculos
        : Array.isArray(body?.items)
          ? body.items
          : Array.isArray(body?.data)
            ? body.data
            : []

    let cliente: any = null
    if (clienteIdRaw) {
      cliente = await getNocoDBClienteById(Number(clienteIdRaw))
    } else if (instanciaRaw) {
      const all = await getNocoDBClientes()
      cliente = all.find((c: any) => cleanStr(c.instancia) === instanciaRaw) || null
    }

    if (!cliente?.id) {
      return NextResponse.json(
        { error: "Cliente não encontrado para o callback da OLX." },
        { status: 404 }
      )
    }

    const instancia = cleanStr(cliente.instancia || instanciaRaw)

    if (!Array.isArray(rawList) || rawList.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Nenhum veículo recebido no callback da OLX; estoque preservado.",
        count: 0,
      })
    }

    const existingData = await nocodbReq(
      `/api/v2/tables/${TABLE_ESTOQUE}/records?where=(instancia,eq,${encodeURIComponent(instancia)})&limit=1000`
    )
    const existingList: any[] = existingData?.list || []

    if (existingList.length > 0) {
      const idsToDelete = existingList.map((r) => ({ Id: r.Id || r.id })).filter((r) => r.Id)
      for (let i = 0; i < idsToDelete.length; i += 50) {
        const chunk = idsToDelete.slice(i, i + 50)
        await nocodbReq(`/api/v2/tables/${TABLE_ESTOQUE}/records`, "DELETE", chunk)
      }
    }

    const recordsToInsert = rawList
      .map((v: any, idx: number) => {
        const fotos = Array.isArray(v?.fotos)
          ? v.fotos
          : v?.foto_principal
            ? [v.foto_principal]
            : []
        const opcionais = Array.isArray(v?.opcionais)
          ? v.opcionais
          : Array.isArray(v?.atributos)
            ? v.atributos
            : []

        return {
          instancia,
          chave_externa: cleanStr(v?.chave_externa || v?.id || v?.list_id || `olx-${idx + 1}`),
          marca: cleanStr(v?.marca),
          modelo: cleanStr(v?.modelo),
          versao: cleanStr(v?.versao || v?.titulo),
          ano: cleanStr(v?.ano),
          cor: cleanStr(v?.cor),
          quilometragem: normalizeKm(v?.quilometragem ?? v?.km),
          combustivel: cleanStr(v?.combustivel),
          cambio: cleanStr(v?.cambio),
          valor_venda: normalizePrice(v?.valor_venda ?? v?.preco),
          fotos: JSON.stringify(fotos),
          opcionais: JSON.stringify(opcionais),
          subcategoria: cleanStr(v?.subcategoria || v?.estilo || v?.categoria),
          tipo: cleanStr(v?.tipo) || "Carro",
          origem: "olx",
        }
      })
      .filter((r) => r.marca || r.modelo || r.versao)

    for (let i = 0; i < recordsToInsert.length; i += 50) {
      const chunk = recordsToInsert.slice(i, i + 50)
      await nocodbReq(`/api/v2/tables/${TABLE_ESTOQUE}/records`, "POST", chunk)
    }

    await syncClientePrompt(cliente).catch((e: any) =>
      console.error("[olx-callback] Erro ao sincronizar prompt:", e)
    )

    return NextResponse.json({
      success: true,
      cliente_id: cliente.id,
      instancia,
      imported: recordsToInsert.length,
    })
  } catch (err: any) {
    console.error("[POST /api/estoque/olx-callback] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro interno no callback da OLX." },
      { status: 500 }
    )
  }
}
