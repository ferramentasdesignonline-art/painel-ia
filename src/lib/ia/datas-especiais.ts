/**
 * src/lib/ia/datas-especiais.ts
 *
 * Feriados e datas especiais da loja (coluna `datas_especiais` do cliente).
 * Usado pela tela de Configurações (client) e pelo prompt da IA (server).
 * Não importa nada de servidor.
 */

export type TipoDataEspecial = "fechado" | "horario_especial"

export interface DataEspecial {
  id: string
  inicio: string // YYYY-MM-DD
  fim: string // YYYY-MM-DD
  tipo: TipoDataEspecial
  horario?: string // só para horario_especial, ex.: "08:00 às 12:00"
  motivo?: string
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]

function isValidIso(d: string): boolean {
  if (!ISO_DATE.test(d)) return false
  const [y, m, day] = d.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, day))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day
}

/** Data de hoje (YYYY-MM-DD) no fuso da loja. */
export function hojeSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/** Lê o valor salvo (string JSON ou array), descarta itens inválidos e ordena por início. */
export function parseDatasEspeciais(raw: any): DataEspecial[] {
  let arr: any = raw
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw || "[]")
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []

  const out: DataEspecial[] = []
  for (const item of arr) {
    const inicio = String(item?.inicio || "").trim()
    let fim = String(item?.fim || inicio).trim()
    if (!isValidIso(inicio)) continue
    if (!isValidIso(fim) || fim < inicio) fim = inicio
    const tipo: TipoDataEspecial = item?.tipo === "horario_especial" ? "horario_especial" : "fechado"
    const horario = String(item?.horario || "").trim()
    if (tipo === "horario_especial" && !horario) continue
    out.push({
      id: String(item?.id || `${inicio}-${fim}-${out.length}`),
      inicio,
      fim,
      tipo,
      ...(tipo === "horario_especial" ? { horario } : {}),
      ...(String(item?.motivo || "").trim() ? { motivo: String(item.motivo).trim().slice(0, 80) } : {}),
    })
  }
  return out.sort((a, b) => (a.inicio === b.inicio ? a.fim.localeCompare(b.fim) : a.inicio.localeCompare(b.inicio)))
}

/** Só os períodos que ainda não terminaram. */
export function datasEspeciaisVigentes(lista: DataEspecial[], hoje: string = hojeSaoPaulo()): DataEspecial[] {
  return lista.filter((d) => d.fim >= hoje)
}

function formatDataComDia(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dia = DIAS_SEMANA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y} (${dia})`
}

/** Texto do período para exibição e para o prompt. */
export function formatPeriodo(d: DataEspecial): string {
  const periodo = d.inicio === d.fim ? formatDataComDia(d.inicio) : `${formatDataComDia(d.inicio)} até ${formatDataComDia(d.fim)}`
  const situacao = d.tipo === "fechado" ? "LOJA FECHADA" : `HORÁRIO ESPECIAL: ${d.horario}`
  return `${periodo} — ${situacao}${d.motivo ? ` (${d.motivo})` : ""}`
}

/** Bloco que vai dentro de <datas_especiais> no prompt. */
export function formatDatasEspeciaisParaPrompt(raw: any, hoje: string = hojeSaoPaulo()): string {
  const vigentes = datasEspeciaisVigentes(parseDatasEspeciais(raw), hoje)
  if (vigentes.length === 0) return "Nenhuma data especial cadastrada. Vale o horário de funcionamento normal."
  return vigentes.map((d) => `- ${formatPeriodo(d)}`).join("\n")
}
