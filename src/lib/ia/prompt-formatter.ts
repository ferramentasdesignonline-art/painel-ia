/**
 * src/lib/ia/prompt-formatter.ts
 *
 * Funções puras (client & server safe) para formatar e montar o Prompt Oficial da IA por cliente.
 */

import { OFFICIAL_IA_PROMPT_TEMPLATE } from "./prompt-template"
import { formatDatasEspeciaisParaPrompt } from "./datas-especiais"

export interface PromptVehicleItem {
  id: number | string | null
  marca: string | null
  modelo: string | null
  versao: string | null
  ano: string | number | null
  subcategoria: string | null
  cor: string | null
  quilometragem: string | number | null
  combustivel: string | null
  cambio: string | null
  valor_venda: string | number | null
}

function cleanOrNull(val: any): string | null {
  if (val === null || val === undefined) return null
  const s = String(val).trim()
  return s === "" ? null : s
}

function parseJsonObjectSafe(val: any): Record<string, any> | null {
  if (!val) return null
  if (typeof val === "object" && !Array.isArray(val)) return val
  if (typeof val === "string") {
    const trimmed = val.trim()
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed)
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed
        }
      } catch {}
    }
  }
  return null
}

export function formatEnderecoParaPrompt(iaEndereco: any): string {
  if (!iaEndereco) return "Não informado"
  const obj = parseJsonObjectSafe(iaEndereco)
  if (!obj) {
    const txt = String(iaEndereco).trim()
    return txt || "Não informado"
  }

  const rua = cleanOrNull(obj.rua || obj.logradouro)
  const numero = cleanOrNull(obj.numero)
  const complemento = cleanOrNull(obj.complemento)
  const bairro = cleanOrNull(obj.bairro)
  const cidade = cleanOrNull(obj.cidade)
  const estado = cleanOrNull(obj.estado || obj.uf)
  const cep = cleanOrNull(obj.cep)

  const parts: string[] = []
  if (rua && numero) parts.push(`${rua}, ${numero}`)
  else if (rua) parts.push(rua)

  if (complemento) parts.push(complemento)
  if (bairro) parts.push(bairro)

  if (cidade && estado) parts.push(`${cidade} - ${estado}`)
  else if (cidade) parts.push(cidade)
  else if (estado) parts.push(estado)

  if (cep) parts.push(`CEP ${cep}`)

  return parts.length > 0 ? parts.join(", ") : "Não informado"
}

export function formatHorariosParaPrompt(iaHorarios: any): string {
  if (!iaHorarios) return "Não informado"
  const obj = parseJsonObjectSafe(iaHorarios)
  if (!obj) {
    const txt = String(iaHorarios).trim()
    return txt || "Não informado"
  }

  const parts: string[] = []
  const segSex = cleanOrNull(obj.seg_sex || obj.segunda_sexta)
  const sabado = cleanOrNull(obj.sabado || obj.sab)
  const domingo = cleanOrNull(obj.domingo || obj.dom)

  if (segSex) parts.push(`Segunda a Sexta: ${segSex}`)
  if (sabado) parts.push(`Sábado: ${sabado}`)
  if (domingo) parts.push(`Domingo: ${domingo}`)

  return parts.length > 0 ? parts.join(" | ") : "Não informado"
}

export function formatInstagramParaPrompt(iaInstagram: any): string {
  const txt = cleanOrNull(iaInstagram)
  if (!txt) return "Não informado"
  return txt.startsWith("@") || txt.startsWith("http") ? txt : `@${txt}`
}

export function normalizeVehiclesForPrompt(veiculos: any[]): PromptVehicleItem[] {
  if (!Array.isArray(veiculos)) return []
  return veiculos.map((v) => {
    const rawId = v.Id ?? v.id ?? null
    const numId =
      rawId !== null && rawId !== "" && !Number.isNaN(Number(rawId))
        ? Number(rawId)
        : rawId
    return {
      id: numId,
      marca: cleanOrNull(v.marca),
      modelo: cleanOrNull(v.modelo),
      versao: cleanOrNull(v.versao),
      ano: cleanOrNull(v.ano),
      subcategoria: cleanOrNull(v.subcategoria),
      cor: cleanOrNull(v.cor),
      quilometragem: cleanOrNull(v.quilometragem),
      combustivel: cleanOrNull(v.combustivel),
      cambio: cleanOrNull(v.cambio),
      valor_venda: cleanOrNull(v.valor_venda),
    }
  })
}

export function formatEstoqueJsonForPrompt(veiculos: any[]): string {
  const items = normalizeVehiclesForPrompt(veiculos)
  const json = JSON.stringify(items, null, 2)
  return json
    .split("\n")
    .map((line) => `      ${line}`)
    .join("\n")
}

export function buildClientPrompt(cliente: any, veiculosAtivos: any[] = []): string {
  const nomeEmpresa = cleanOrNull(cliente?.nome) || "Concessionária"
  const nomeAgente = cleanOrNull(cliente?.ia_nome) || "Sofia"
  const site = cleanOrNull(cliente?.ia_site || cliente?.site)
  const instagram = formatInstagramParaPrompt(cliente?.ia_instagram)
  const endereco = formatEnderecoParaPrompt(cliente?.ia_endereco)
  const horarios = formatHorariosParaPrompt(cliente?.ia_horarios)
  const falarAssistenteVirtual = Boolean(cliente?.ia_falar_assistente_virtual)

  const descricaoAgente = falarAssistenteVirtual
    ? "Agente virtual simpático e acolhedor da concessionária, responsável por atender leads e conduzi-los até a visita presencial ou simulação financeira."
    : "Atendente simpático e acolhedor da concessionária, responsável por atender leads e conduzi-los até a visita presencial ou simulação financeira."

  const regraAssistenteVirtual = falarAssistenteVirtual
    ? "PERMITIDO — você pode se apresentar como assistente virtual da concessionária."
    : "PROIBIDO — NUNCA diga que é assistente virtual, agente virtual, IA ou robô. Apresente-se apenas pelo seu nome como parte da equipe da concessionária."

  const saudacaoOnboarding = falarAssistenteVirtual
    ? `Olá! Tudo bem? Eu sou a ${nomeAgente}, assistente virtual da ${nomeEmpresa}. Para começar, qual é o seu nome?`
    : `Olá! Tudo bem? Eu sou a ${nomeAgente}, da ${nomeEmpresa}. Para começar, qual é o seu nome?`

  const siteEmpresaLine = site ? `    <site_empresa>${site}</site_empresa>\n` : ""
  const estoqueDadosJson = formatEstoqueJsonForPrompt(veiculosAtivos)

  return OFFICIAL_IA_PROMPT_TEMPLATE
    .replaceAll("{{DESCRICAO_AGENTE}}", descricaoAgente)
    .replaceAll("{{NOME_EMPRESA}}", nomeEmpresa)
    .replaceAll("{{NOME_AGENTE}}", nomeAgente)
    .replaceAll("{{SITE_EMPRESA_LINE}}", siteEmpresaLine)
    .replaceAll("{{REGRA_ASSISTENTE_VIRTUAL}}", regraAssistenteVirtual)
    .replaceAll("{{INSTAGRAM}}", instagram)
    .replaceAll("{{ENDERECO}}", endereco)
    .replaceAll("{{HORARIO_FUNCIONAMENTO}}", horarios)
    .replaceAll("{{DATAS_ESPECIAIS}}", formatDatasEspeciaisBloco(cliente?.datas_especiais))
    .replaceAll("{{ESTOQUE_DADOS_JSON}}", estoqueDadosJson)
    .replaceAll("{{SAUDACAO_ONBOARDING}}", saudacaoOnboarding)
}

function formatDatasEspeciaisBloco(raw: any): string {
  return formatDatasEspeciaisParaPrompt(raw)
    .split("\n")
    .map((l) => `      ${l}`)
    .join("\n")
}

/**
 * Atualiza só o conteúdo de <datas_especiais> (usado também no prompt personalizado).
 * Se o prompt não tiver o bloco, devolve sem mudar.
 */
export function replaceDatasEspeciaisInPrompt(existingPrompt: string, rawDatas: any): string {
  const regex = /(<datas_especiais>)[\s\S]*?(<\/datas_especiais>)/
  if (!regex.test(existingPrompt)) return existingPrompt
  return existingPrompt.replace(regex, (_m, open, close) => `${open}\n${formatDatasEspeciaisBloco(rawDatas)}\n    ${close}`)
}

/** Trecho do modelo oficial entre a abertura e o fechamento de uma tag (inclusive). */
function trechoDoModelo(tag: string): string | null {
  const re = new RegExp(`[ \\t]*<${tag}\\b[\\s\\S]*?<\\/${tag}>\\n*`)
  const m = OFFICIAL_IA_PROMPT_TEMPLATE.match(re)
  return m ? m[0] : null
}

const LINHA_VISITA_ANTIGA = "    → chame imediatamente lead_visita;"
const LINHA_VISITA_NOVA =
  "    → primeiro valide o dia e o horário conforme <regra_agendamento_visita>;\n" +
  "    → se a loja estiver aberta nesse dia e horário, chame imediatamente lead_visita;"

/**
 * Completa um prompt PERSONALIZADO com o suporte a datas especiais, sem mexer no
 * resto do texto: bloco <datas_especiais>, <regra_agendamento_visita> e a checagem
 * antes de lead_visita. Cada parte só entra se faltar e se o ponto de encaixe
 * existir exatamente uma vez.
 */
export function ensureDatasEspeciaisSupport(prompt: string): string {
  let out = prompt
  const umaVez = (txt: string, trecho: string) => txt.split(trecho).length === 2

  // 1. Bloco de datas logo depois do horário de funcionamento
  if (!out.includes("<datas_especiais>") && umaVez(out, "</horario_funcionamento>")) {
    out = out.replace(
      "</horario_funcionamento>",
      "</horario_funcionamento>\n    <datas_especiais>\n    </datas_especiais>"
    )
  }

  // 2. Regra de agendamento antes do fluxo de visita
  const regra = trechoDoModelo("regra_agendamento_visita")
  if (regra && !out.includes("<regra_agendamento_visita") && umaVez(out, "<fluxo_visita>")) {
    const idx = out.indexOf("<fluxo_visita>")
    const inicioLinha = out.lastIndexOf("\n", idx) + 1
    out = out.slice(0, inicioLinha) + regra.replace(/^[ \t]*/, "  ") + out.slice(inicioLinha)
  }

  // 3. Checagem antes de chamar lead_visita
  if (!out.includes("conforme <regra_agendamento_visita>") && umaVez(out, LINHA_VISITA_ANTIGA)) {
    out = out.replace(LINHA_VISITA_ANTIGA, LINHA_VISITA_NOVA)
  }

  // 4. Mencionar datas especiais quando perguntarem o horário
  const extraHorario =
    "\n\n    Se houver período em <datas_especiais> nos próximos dias, ou se o cliente\n" +
    "    perguntar sobre um feriado ou data específica, informe também a data\n" +
    "    especial (loja fechada ou horário especial).\n  </regra_horario_funcionamento>"
  if (!out.includes("perguntar sobre um feriado ou data específica") && umaVez(out, "</regra_horario_funcionamento>")) {
    out = out.replace(/\n?[ \t]*<\/regra_horario_funcionamento>/, extraHorario)
  }

  return out
}

export function replaceEstoqueDadosInPrompt(existingPrompt: string, veiculosAtivos: any[]): string {
  const formattedJson = formatEstoqueJsonForPrompt(veiculosAtivos)
  const replacementBlock = `<dados>\n${formattedJson}\n    </dados>`

  const estoqueRegex =
    /(<estoque_atual\b[^>]*>[\s\S]*?)<dados>[\s\S]*?<\/dados>([\s\S]*?<\/estoque_atual>)/
  if (estoqueRegex.test(existingPrompt)) {
    return existingPrompt.replace(estoqueRegex, `$1${replacementBlock}$2`)
  }

  const genericDadosRegex = /<dados>[\s\S]*?<\/dados>/
  if (genericDadosRegex.test(existingPrompt)) {
    return existingPrompt.replace(genericDadosRegex, replacementBlock)
  }

  return existingPrompt
}

export function countVehiclesInPrompt(promptText?: string | null): number | null {
  if (!promptText) return null
  const match = promptText.match(/<dados>([\s\S]*?)<\/dados>/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[1].trim())
    return Array.isArray(parsed) ? parsed.length : null
  } catch {
    return null
  }
}
