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

// ===== Feriados nacionais (atalhos da tela) =====

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): string {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`
}

export interface FeriadoSugerido {
  inicio: string
  fim: string
  motivo: string
}

/** Feriados nacionais e datas comuns de fechamento do ano informado. */
export function feriadosNacionais(ano: number): FeriadoSugerido[] {
  const p = pascoa(ano)
  const lista: FeriadoSugerido[] = [
    { inicio: `${ano}-01-01`, fim: `${ano}-01-01`, motivo: "Ano Novo" },
    { inicio: addDays(p, -48), fim: addDays(p, -47), motivo: "Carnaval" },
    { inicio: addDays(p, -2), fim: addDays(p, -2), motivo: "Sexta-feira Santa" },
    { inicio: `${ano}-04-21`, fim: `${ano}-04-21`, motivo: "Tiradentes" },
    { inicio: `${ano}-05-01`, fim: `${ano}-05-01`, motivo: "Dia do Trabalho" },
    { inicio: addDays(p, 60), fim: addDays(p, 60), motivo: "Corpus Christi" },
    { inicio: `${ano}-09-07`, fim: `${ano}-09-07`, motivo: "Independência" },
    { inicio: `${ano}-10-12`, fim: `${ano}-10-12`, motivo: "Nossa Senhora Aparecida" },
    { inicio: `${ano}-11-02`, fim: `${ano}-11-02`, motivo: "Finados" },
    { inicio: `${ano}-11-15`, fim: `${ano}-11-15`, motivo: "Proclamação da República" },
    { inicio: `${ano}-11-20`, fim: `${ano}-11-20`, motivo: "Consciência Negra" },
    { inicio: `${ano}-12-24`, fim: `${ano}-12-25`, motivo: "Natal" },
    { inicio: `${ano}-12-31`, fim: `${ano + 1}-01-01`, motivo: "Réveillon" },
  ]
  return lista
}

/** Próximos feriados a partir de hoje (este ano e o seguinte). */
export function proximosFeriados(hoje: string = hojeSaoPaulo(), limite = 14): FeriadoSugerido[] {
  const ano = Number(hoje.slice(0, 4))
  return [...feriadosNacionais(ano), ...feriadosNacionais(ano + 1)]
    .filter((f) => f.fim >= hoje)
    .filter((f, i, arr) => arr.findIndex((x) => x.inicio === f.inicio && x.motivo === f.motivo) === i)
    .slice(0, limite)
}
