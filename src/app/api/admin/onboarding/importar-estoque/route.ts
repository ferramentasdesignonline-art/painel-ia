import { NextResponse } from "next/server"
import { getNocoDBOnboardings } from "@/lib/nocodb/sistema"
import { criarVeiculo } from "@/lib/estoque/service"
import { UNIFIED_ESTOQUE_TABLES } from "@/lib/estoque/sync-engine"

const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

function normalizePrice(val: any): string {
  if (val === null || val === undefined || val === "") return ""
  if (typeof val === "number") return String(Math.round(val))
  let cleaned = String(val).trim().replace(/[R$\s]/g, "")
  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".")
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "")
  }
  const num = parseFloat(cleaned)
  return !Number.isNaN(num) && Number.isFinite(num) ? String(Math.round(num)) : String(val).trim()
}

function normalizeKm(val: any): string {
  if (val === null || val === undefined || val === "") return ""
  const digits = String(val).replace(/[^\d]/g, "")
  return digits || String(val).trim()
}

function inferTipo(v: any): string {
  // Prioriza sempre o tipo escolhido explicitamente pelo cliente no onboarding
  if (v.tipo && String(v.tipo).trim()) {
    return String(v.tipo).trim()
  }
  const txt = `${v.subcategoria || ""} ${v.marca || ""} ${v.modelo || ""}`.toLowerCase()
  if (
    txt.includes("moto") ||
    txt.includes("scooter") ||
    txt.includes("cg ") ||
    txt.includes("biz") ||
    txt.includes("bros") ||
    txt.includes("fan") ||
    txt.includes("titan") ||
    txt.includes("fazer") ||
    txt.includes("lander") ||
    txt.includes("mt-0") ||
    txt.includes("cb ") ||
    txt.includes("xre") ||
    txt.includes("pcx") ||
    txt.includes("nmax") ||
    txt.includes("yamaha") ||
    txt.includes("kawasaki") ||
    txt.includes("suzuki") ||
    txt.includes("ducati") ||
    txt.includes("harley") ||
    txt.includes("triumph") ||
    txt.includes("dafra") ||
    txt.includes("shineray") ||
    txt.includes("royal enfield")
  ) {
    return "Moto"
  }
  return "Carro"
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { onboarding_id, tabela_estoque, modo, instancia } = body

    if (!onboarding_id) {
      return NextResponse.json({ error: "ID do onboarding é obrigatório" }, { status: 400 })
    }

    const isUnificada =
      modo === "unificada" ||
      tabela_estoque === "ia_concessionarias_estoque" ||
      tabela_estoque === UNIFIED_ESTOQUE_TABLES.ATIVOS

    if (isUnificada) {
      if (!instancia || !String(instancia).trim()) {
        return NextResponse.json(
          { error: "Informe o nome da Instância WhatsApp do cliente para vincular o estoque." },
          { status: 400 }
        )
      }
    } else if (!tabela_estoque || !tabela_estoque.trim()) {
      return NextResponse.json({ error: "Nome da tabela de estoque é obrigatório" }, { status: 400 })
    }

    const allOnboardings = await getNocoDBOnboardings()
    const onboarding = allOnboardings.find((o: any) =>
      String(o.token) === String(onboarding_id) ||
      String(o.Id || o.id) === String(onboarding_id)
    )

    if (!onboarding) {
      return NextResponse.json({ error: "Onboarding não encontrado" }, { status: 404 })
    }

    const respostas = onboarding.respostas_json || {}
    const veiculos = respostas.veiculos_iniciais || []

    if (!Array.isArray(veiculos) || veiculos.length === 0) {
      return NextResponse.json({
        error: "Este onboarding não possui veículos iniciais cadastrados pelo cliente."
      }, { status: 400 })
    }

    // MODO UNIFICADO: ia_concessionarias_estoque (m9udtapg7mx4jrh)
    if (isUnificada) {
      const cleanInstancia = String(instancia).trim()
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date())
      const todayDate = `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`

      const records = veiculos.map((v: any, idx: number) => ({
        chave_externa: v.id
          ? String(v.id)
          : `onboarding-${onboarding.Id || onboarding.id || onboarding_id}-${idx + 1}`,
        marca: String(v.marca || "Não informada").trim(),
        modelo: String(v.modelo || "Não informado").trim(),
        versao: String(v.versao || "").trim(),
        ano: v.ano !== undefined && v.ano !== null ? String(v.ano).trim() : "",
        cor: String(v.cor || "").trim(),
        quilometragem: normalizeKm(v.quilometragem ?? v.km),
        combustivel: String(v.combustivel || "Flex").trim(),
        cambio: String(v.cambio || "Manual").trim(),
        valor_venda: normalizePrice(v.valor_venda ?? v.valor),
        fotos: Array.isArray(v.fotos) ? v.fotos.filter(Boolean) : [],
        opcionais: Array.isArray(v.opcionais)
          ? v.opcionais.filter(Boolean)
          : (typeof v.opcionais === "string" && v.opcionais.trim()
            ? v.opcionais.split(",").map((s: string) => s.trim()).filter(Boolean)
            : []),
        subcategoria: String(v.subcategoria || "").trim(),
        tipo: inferTipo(v),
        atualizado_em: todayDate,
        instancia: cleanInstancia,
      }))

      const res = await fetch(
        `${NOCODB_URL}/api/v2/tables/${UNIFIED_ESTOQUE_TABLES.ATIVOS}/records`,
        {
          method: "POST",
          headers: {
            "xc-token": NOCODB_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(records),
          cache: "no-store",
        }
      )

      if (!res.ok) {
        const errTxt = await res.text()
        throw new Error(`Erro ao gravar em ia_concessionarias_estoque (${res.status}): ${errTxt.slice(0, 250)}`)
      }

      // Se o cliente já existir com essa instância, já atualiza o ia_prompt dele automaticamente
      try {
        const { getNocoDBClientes } = await import("@/lib/nocodb/sistema")
        const { syncClientePrompt } = await import("@/lib/ia/prompt-builder")
        const clientes = await getNocoDBClientes()
        const matched = clientes.find(
          (c: any) =>
            String(c.nome_instancia || "").trim().toLowerCase() === cleanInstancia.toLowerCase() ||
            String(c.whatsapp_instancia || "").trim().toLowerCase() === cleanInstancia.toLowerCase()
        )
        if (matched) {
          await syncClientePrompt(matched)
        }
      } catch (promptErr) {
        console.warn("[importar-estoque] Aviso ao atualizar ia_prompt:", promptErr)
      }

      return NextResponse.json({
        success: true,
        importados: records.length,
        instancia: cleanInstancia,
        tabela: "ia_concessionarias_estoque",
        message: `${records.length} veículo(s) importado(s) com sucesso para a tabela unificada "ia_concessionarias_estoque" na instância "${cleanInstancia}"!`,
      })
    }

    // MODO LEGADO: tabela dedicada antiga
    const cleanTabela = tabela_estoque.trim().toLowerCase()
    let sucessos = 0
    const erros: string[] = []

    for (const v of veiculos) {
      try {
        await criarVeiculo(cleanTabela, {
          marca: v.marca || "Não informada",
          modelo: v.modelo || "Não informado",
          versao: v.versao || "",
          ano: v.ano ? Number(v.ano) || v.ano : "",
          cor: v.cor || "",
          quilometragem: v.quilometragem || v.km || "",
          combustivel: v.combustivel || "Flex",
          cambio: v.cambio || "Automático",
          valor_venda: v.valor_venda || v.valor || "",
          fotos: Array.isArray(v.fotos) ? v.fotos : [],
          opcionais: Array.isArray(v.opcionais) ? v.opcionais : [],
          ativo: true,
        })
        sucessos++
      } catch (err: any) {
        console.error(`Erro ao importar veículo ${v.marca} ${v.modelo}:`, err)
        erros.push(`${v.marca} ${v.modelo}: ${err.message || "Erro ao salvar"}`)
      }
    }

    if (sucessos === 0 && erros.length > 0) {
      return NextResponse.json({
        error: `Falha ao importar veículos: ${erros.join("; ")}`
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      importados: sucessos,
      erros: erros.length > 0 ? erros : undefined,
      message: `${sucessos} veículo(s) importado(s) com sucesso na tabela "${cleanTabela}"!`
    })
  } catch (err: any) {
    console.error("Erro na importação de estoque do onboarding:", err)
    return NextResponse.json({ error: err.message || "Erro interno ao importar veículos" }, { status: 500 })
  }
}
