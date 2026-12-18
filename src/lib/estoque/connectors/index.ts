/**
 * src/lib/estoque/connectors/index.ts
 *
 * Implementação unificada dos 8 conectores de estoque:
 * 1. BNDV (REST Login -> GraphQL)
 * 2. AutoCerto (Modo XML ou Modo API REST OAuth2)
 * 3. Revenda Mais (XML ou JSON wrapper)
 * 4. AutoConf (XML ou JSON wrapper)
 * 5. Boom Sistemas (JSON direto, JSON wrapper XML ou XML bruto)
 * 6. Loja Conectada (REST Token)
 * 7. NocoDB Externo (Base/Tabelas)
 * 8. WebMotors (Webhook n8n POST)
 *
 * Todas as fotos são preservadas diretamente pelas URLs de origem (sem re-upload).
 */

import { XMLParser } from "fast-xml-parser"
import type { EstoqueSyncConfig, VeiculoUnificado } from "./types"

const DEFAULT_TIMEOUT_MS = 20000
const DEFAULT_NOCODB_HOST = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const DEFAULT_NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"
const DEFAULT_WEBMOTORS_WEBHOOK =
  "https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-webmotors"
const DEFAULT_OLX_WEBHOOK =
  "https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-olx"

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
  parseTagValue: false,
})

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

function toArray<T>(val: T | T[] | null | undefined): T[] {
  if (val === null || val === undefined) return []
  return Array.isArray(val) ? val : [val]
}

function cleanStr(val: any): string {
  if (val === null || val === undefined) return ""
  if (typeof val === "object") {
    if ("#text" in val) return String(val["#text"] ?? "").trim()
    return ""
  }
  return String(val).trim()
}

function normalizePrice(val: any): string {
  if (val === null || val === undefined || val === "") return ""
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(Math.round(val)) : ""
  }
  const str = String(val).trim()
  if (!str) return ""
  // Remove R$, espaços
  let cleaned = str.replace(/[R$\s]/g, "")
  // Se tem vírgula como decimal (ex: 64.900,00 ou 64900,00)
  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".")
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    // Ex: 64.900 (ponto de milhar)
    cleaned = cleaned.replace(/\./g, "")
  }
  const num = parseFloat(cleaned)
  if (!Number.isNaN(num) && Number.isFinite(num)) {
    return String(Math.round(num))
  }
  return str
}

function normalizeKm(val: any): string {
  if (val === null || val === undefined || val === "") return ""
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(Math.round(val)) : ""
  }
  const digits = String(val).replace(/[^\d]/g, "")
  return digits || String(val).trim()
}

function normalizeYear(fab?: any, mod?: any, combined?: any): string {
  const c = cleanStr(combined)
  if (c) return c
  const f = cleanStr(fab)
  const m = cleanStr(mod)
  if (f && m) return f === m ? f : `${f}/${m}`
  return m || f || ""
}

function normalizeFotos(urls: any[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of urls) {
    const u = cleanStr(raw)
    if (!u) continue
    if (!/^https?:\/\//i.test(u)) continue
    if (u.toLowerCase().endsWith("semfoto.png")) continue
    if (!seen.has(u)) {
      seen.add(u)
      result.push(u)
    }
  }
  return result
}

function normalizeOpcionais(items: any[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of items) {
    const s = cleanStr(raw)
    if (!s) continue
    const key = s.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(s)
    }
  }
  return result
}

function inferTipo(rawTipo?: string, subcategoria?: string): string {
  const t = `${rawTipo || ""} ${subcategoria || ""}`.toLowerCase()
  if (
    t.includes("moto") ||
    t.includes("scooter") ||
    t.includes("trail") ||
    t.includes("naked") ||
    t.includes("custom") ||
    t.includes("street")
  ) {
    return "Moto"
  }
  if (t.includes("caminh") || t.includes("truck")) return "Caminhão"
  if (rawTipo && cleanStr(rawTipo)) return cleanStr(rawTipo)
  return "Carro"
}

function unwrapXmlOrJsonText(rawText: string): { xml?: string; json?: any } {
  const trimmed = rawText.trim()
  if (!trimmed) return {}

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed)
      // Caso wrapper JSON contendo string XML em .data
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0]?.data === "string" && parsed[0].data.trim().startsWith("<")) {
        return { xml: parsed[0].data }
      }
      if (!Array.isArray(parsed) && typeof parsed?.data === "string" && parsed.data.trim().startsWith("<")) {
        return { xml: parsed.data }
      }
      return { json: parsed }
    } catch {
      // fallback para tentar como XML
    }
  }

  return { xml: trimmed }
}

// ============================================================================
// 1. BNDV (REST Login -> GraphQL)
// ============================================================================
async function fetchBndv(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const externalKey = cleanStr(config.bndv_external_key)
  const password = cleanStr(config.bndv_password)
  const customerKey = cleanStr(config.bndv_customer_key)

  if (!externalKey || !password || !customerKey) {
    throw new Error("BNDV: preencha External Key, Senha e Customer Key.")
  }

  // Etapa 1: Login
  const loginRes = await fetchWithTimeout("https://api-estoque.azurewebsites.net/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ externalKey, password }),
  })
  if (!loginRes.ok) {
    throw new Error(`BNDV Login falhou (HTTP ${loginRes.status})`)
  }
  const loginJson = await loginRes.json()
  const token = Array.isArray(loginJson) ? loginJson[0]?.token : loginJson?.token
  if (!token) {
    throw new Error("BNDV Login não retornou token válido.")
  }

  // Etapa 2: GraphQL
  const query = `{ vehiclesBy(customerKey: "${customerKey.replace(/"/g, '\\"')}") { vehicleExternalKey subCategoryId subCategoryName registrationDate description markId markName modelId modelName versionId versionName year vehicleTypeId vehicleTypeName saleValue km pictureJs itemJs plate finalPlate color transmissionId transmissionName fuelId fuelName categoryId } }`

  const gqlRes = await fetchWithTimeout("https://api-estoque.azurewebsites.net/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query }),
  })
  if (!gqlRes.ok) {
    throw new Error(`BNDV GraphQL falhou (HTTP ${gqlRes.status})`)
  }
  const gqlJson = await gqlRes.json()
  const list = gqlJson?.data?.vehiclesBy || []
  if (!Array.isArray(list)) {
    throw new Error("BNDV retornou formato inesperado em data.vehiclesBy.")
  }

  return list
    .filter((v: any) => {
      const st = cleanStr(v?.status).toLowerCase()
      return st !== "error" && st !== "erro" && st !== "failed"
    })
    .map((v: any, idx: number): VeiculoUnificado => {
      // Extrai fotos de pictureJs
      let rawFotos: any[] = []
      try {
        const parsedPics = typeof v.pictureJs === "string" ? JSON.parse(v.pictureJs) : v.pictureJs
        if (Array.isArray(parsedPics)) {
          // Coloca Principal primeiro
          const sorted = [...parsedPics].sort((a, b) => {
            const aP = a?.Principal === true || String(a?.Principal) === "true" ? 0 : 1
            const bP = b?.Principal === true || String(b?.Principal) === "true" ? 0 : 1
            return aP - bP
          })
          rawFotos = sorted.map((p: any) => p?.Link || p?.link || p?.url || p?.URL || (typeof p === "string" ? p : ""))
        }
      } catch {}

      // Extrai opcionais de itemJs
      let rawItems: any[] = []
      try {
        const parsedItems = typeof v.itemJs === "string" ? JSON.parse(v.itemJs) : v.itemJs
        if (Array.isArray(parsedItems)) {
          rawItems = parsedItems.map((it: any) => (typeof it === "string" ? it : it?.Descricao || it?.nome || it?.name || ""))
        }
      } catch {}

      const subcategoria = cleanStr(v.subCategoryName)
      return {
        chave_externa: cleanStr(v.vehicleExternalKey) || `bndv-${idx + 1}`,
        marca: cleanStr(v.markName),
        modelo: cleanStr(v.modelName),
        versao: cleanStr(v.versionName),
        ano: cleanStr(v.year),
        cor: cleanStr(v.color),
        quilometragem: normalizeKm(v.km),
        combustivel: cleanStr(v.fuelName),
        cambio: cleanStr(v.transmissionName),
        valor_venda: normalizePrice(v.saleValue),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawItems),
        subcategoria,
        tipo: inferTipo(cleanStr(v.vehicleTypeName), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 2. AutoCerto (Modo XML ou Modo API REST OAuth2)
// ============================================================================
async function fetchAutoCerto(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const xmlUrl = cleanStr(config.autocerto_xml_url)
  const useXml = config.autocerto_modo === "xml" || (config.autocerto_modo !== "api" && Boolean(xmlUrl))

  if (useXml) {
    if (!xmlUrl) throw new Error("AutoCerto (XML): informe a URL do XML.")
    const res = await fetchWithTimeout(xmlUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        Accept: "application/xml, text/xml, */*",
      },
    })
    if (!res.ok) throw new Error(`AutoCerto XML falhou (HTTP ${res.status})`)
    const text = await res.text()
    const parsed = xmlParser.parse(text)
    const rawVehicles = toArray(
      parsed?.estoque?.veiculo || parsed?.veiculos?.veiculo || parsed?.ADS?.AD
    )

    return rawVehicles
      .map((v: any, idx: number): VeiculoUnificado => {
        const rawFotosObj = toArray(v?.fotos?.foto)
        const sortedFotos = [...rawFotosObj].sort(
          (a: any, b: any) => (Number(a?.ordem) || 999) - (Number(b?.ordem) || 999)
        )
        const rawFotos = sortedFotos.map((f: any) => (typeof f === "string" ? f : f?.url || f?.URL || ""))
        const rawOpc = toArray(v?.opcionais?.opcional).map((o: any) => cleanStr(o))
        const tipoRaw = cleanStr(v?.tipoveiculo)

        return {
          chave_externa: cleanStr(v?.idveiculo || v?.codigo || v?.id) || `autocerto-xml-${idx + 1}`,
          marca: cleanStr(v?.marca),
          modelo: cleanStr(v?.modelo),
          versao: cleanStr(v?.versao),
          ano: normalizeYear(v?.anofabricacao, v?.anomodelo, v?.ano),
          cor: cleanStr(v?.cor),
          quilometragem: normalizeKm(v?.quilometragem ?? v?.km),
          combustivel: cleanStr(v?.combustivel),
          cambio: cleanStr(v?.cambio),
          valor_venda: normalizePrice(v?.precodecimal ?? v?.preco ?? v?.valor),
          fotos: normalizeFotos(rawFotos),
          opcionais: normalizeOpcionais(rawOpc),
          subcategoria: cleanStr(v?.carroceria || v?.categoria || tipoRaw),
          tipo: inferTipo(tipoRaw, cleanStr(v?.categoria)),
        }
      })
      .filter((v) => v.chave_externa && (v.marca || v.modelo))
  }

  // Modo API REST (OAuth2 Password)
  const username = cleanStr(config.autocerto_username)
  const password = cleanStr(config.autocerto_password)
  if (!username || !password) {
    throw new Error("AutoCerto (API): informe Usuário e Senha ou utilize o modo XML.")
  }

  const formBody = new URLSearchParams({
    grant_type: "password",
    username,
    password,
  })
  const authRes = await fetchWithTimeout("https://integracao.autocerto.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: formBody.toString(),
  })
  if (!authRes.ok) {
    throw new Error(`AutoCerto OAuth2 falhou (HTTP ${authRes.status})`)
  }
  const authJson = await authRes.json()
  const accessToken = authJson?.access_token
  if (!accessToken) {
    throw new Error("AutoCerto OAuth2 não retornou access_token.")
  }

  const estRes = await fetchWithTimeout("https://integracao.autocerto.com/api/Veiculo/ObterEstoque", {
    method: "GET",
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
    },
  })
  if (!estRes.ok) {
    throw new Error(`AutoCerto ObterEstoque falhou (HTTP ${estRes.status})`)
  }
  const list = await estRes.json()
  if (!Array.isArray(list)) {
    throw new Error("AutoCerto API retornou formato inesperado (esperado array).")
  }

  return list
    .filter((v: any) => {
      const st = cleanStr(v?.status).toLowerCase()
      return st !== "error" && st !== "erro" && st !== "failed"
    })
    .map((v: any, idx: number): VeiculoUnificado => {
      const sortedFotos = [...toArray(v?.Fotos)].sort(
        (a: any, b: any) => (Number(a?.Posicao) || 999) - (Number(b?.Posicao) || 999)
      )
      const rawFotos = sortedFotos.map((f: any) => f?.URL || f?.Url || f?.url || "")
      const rawOpc = toArray(v?.Opcionais).map((o: any) =>
        typeof o === "string" ? o : o?.Descricao || o?.Nome || ""
      )
      const tipoRaw = cleanStr(v?.TipoVeiculo)

      return {
        chave_externa: cleanStr(v?.Codigo) || `autocerto-api-${idx + 1}`,
        marca: cleanStr(v?.Marca),
        modelo: cleanStr(v?.Modelo),
        versao: cleanStr(v?.Versao),
        ano: normalizeYear(v?.AnoFabricacao, v?.AnoModelo),
        cor: cleanStr(v?.Cor),
        quilometragem: normalizeKm(v?.Km),
        combustivel: cleanStr(v?.Combustivel),
        cambio: cleanStr(v?.Cambio),
        valor_venda: normalizePrice(v?.Preco),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria: cleanStr(v?.Carroceria || tipoRaw),
        tipo: inferTipo(tipoRaw, cleanStr(v?.Carroceria)),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 3. Revenda Mais (XML <ADS><AD> ou JSON wrapper)
// ============================================================================
async function fetchRevendaMais(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const url = cleanStr(config.revenda_mais_url)
  if (!url) throw new Error("Revenda Mais: informe a URL do feed XML.")

  const res = await fetchWithTimeout(url, {
    method: "GET",
    headers: { accept: "application/json, application/xml, text/xml, */*" },
  })
  if (!res.ok) throw new Error(`Revenda Mais falhou (HTTP ${res.status})`)
  const rawText = await res.text()
  const { xml, json } = unwrapXmlOrJsonText(rawText)

  const parsed = xml ? xmlParser.parse(xml) : json
  const ads = toArray(parsed?.ADS?.AD || parsed?.ads?.ad || (Array.isArray(parsed) ? parsed : []))

  return ads
    .map((ad: any, idx: number): VeiculoUnificado => {
      // Fotos: prioriza IMAGES_LARGE.IMAGE_URL_LARGE -> fallback IMAGES.IMAGE_URL
      let rawFotos: any[] = []
      const largeBlocks = toArray(ad?.IMAGES_LARGE)
      for (const blk of largeBlocks) {
        if (typeof blk === "string") rawFotos.push(blk)
        else rawFotos.push(...toArray(blk?.IMAGE_URL_LARGE || blk?.IMAGE_URL))
      }
      if (rawFotos.length === 0) {
        const normalBlocks = toArray(ad?.IMAGES)
        for (const blk of normalBlocks) {
          if (typeof blk === "string") rawFotos.push(blk)
          else rawFotos.push(...toArray(blk?.IMAGE_URL || blk?.IMAGE_URL_LARGE))
        }
      }

      // Opcionais: ACCESSORIES separado por vírgula
      const accStr = cleanStr(ad?.ACCESSORIES)
      const rawOpc = accStr ? accStr.split(",").map((s) => s.trim()).filter(Boolean) : []

      const promo = normalizePrice(ad?.PROMOTION_PRICE)
      const regular = normalizePrice(ad?.PRICE)
      const valorVenda = promo && Number(promo) > 0 ? promo : regular
      const subcategoria = cleanStr(ad?.CATEGORY)

      return {
        chave_externa: cleanStr(ad?.ID) || `revendamais-${idx + 1}`,
        marca: cleanStr(ad?.MAKE),
        modelo: cleanStr(ad?.MODEL),
        versao: cleanStr(ad?.BASE_MODEL || ad?.VERSION),
        ano: normalizeYear(ad?.FABRIC_YEAR, ad?.YEAR),
        cor: cleanStr(ad?.COLOR),
        quilometragem: normalizeKm(ad?.MILEAGE),
        combustivel: cleanStr(ad?.FUEL),
        cambio: cleanStr(ad?.GEAR),
        valor_venda: valorVenda,
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(cleanStr(ad?.VEHICLE_TYPE || ad?.TYPE), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 4. AutoConf (XML <ADS><AD> ou JSON wrapper)
// ============================================================================
async function fetchAutoConf(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const url = cleanStr(config.autoconf_url || config.revenda_mais_url || config.boom_url)
  if (!url) throw new Error("AutoConf: informe a URL do feed XML.")

  const res = await fetchWithTimeout(url, {
    method: "GET",
    headers: { accept: "application/json, text/xml, application/xml, */*" },
  })
  if (!res.ok) throw new Error(`AutoConf falhou (HTTP ${res.status})`)
  const rawText = await res.text()
  const { xml, json } = unwrapXmlOrJsonText(rawText)

  const parsed = xml ? xmlParser.parse(xml) : json
  const ads = toArray(parsed?.ADS?.AD || parsed?.ads?.ad || (Array.isArray(parsed) ? parsed : []))

  return ads
    .map((ad: any, idx: number): VeiculoUnificado => {
      // Preço: PRICES.PROMOTION_PRICE -> PRICES.REGULAR_PRICE -> PRICE
      const promo = normalizePrice(ad?.PRICES?.PROMOTION_PRICE ?? ad?.PROMOTION_PRICE)
      const regular = normalizePrice(ad?.PRICES?.REGULAR_PRICE ?? ad?.PRICE)
      const valorVenda = promo && Number(promo) > 0 ? promo : regular

      // Fotos: suporta múltiplos blocos <IMAGES><IMAGE_URL>, lista única ou <IMAGES_LARGE>
      const rawFotos: any[] = []
      for (const blk of toArray(ad?.IMAGES_LARGE)) {
        if (typeof blk === "string") rawFotos.push(blk)
        else rawFotos.push(...toArray(blk?.IMAGE_URL_LARGE || blk?.IMAGE_URL))
      }
      for (const blk of toArray(ad?.IMAGES)) {
        if (typeof blk === "string") rawFotos.push(blk)
        else rawFotos.push(...toArray(blk?.IMAGE_URL || blk?.IMAGE_URL_LARGE))
      }

      // Opcionais: FEATURES.FEATURE ou ACCESSORIES
      let rawOpc: any[] = []
      for (const fBlk of toArray(ad?.FEATURES)) {
        if (typeof fBlk === "string") rawOpc.push(fBlk)
        else rawOpc.push(...toArray(fBlk?.FEATURE))
      }
      if (rawOpc.length === 0 && ad?.ACCESSORIES) {
        rawOpc = cleanStr(ad.ACCESSORIES).split(",").map((s) => s.trim()).filter(Boolean)
      }

      const subcategoria = cleanStr(ad?.CATEGORY)
      return {
        chave_externa: cleanStr(ad?.ID) || `autoconf-${idx + 1}`,
        marca: cleanStr(ad?.MAKE),
        modelo: cleanStr(ad?.MODEL),
        versao: cleanStr(ad?.VERSION || ad?.BASE_MODEL),
        ano: normalizeYear(ad?.FABRIC_YEAR, ad?.YEAR),
        cor: cleanStr(ad?.COLOR),
        quilometragem: normalizeKm(ad?.MILEAGE),
        combustivel: cleanStr(ad?.FUEL),
        cambio: cleanStr(ad?.GEAR),
        valor_venda: valorVenda,
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(cleanStr(ad?.TYPE || ad?.VEHICLE_TYPE), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 5. Boom Sistemas (JSON direto, JSON wrapper XML ou XML bruto)
// ============================================================================
async function fetchBoom(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const url = cleanStr(config.boom_url)
  if (!url) throw new Error("Boom Sistemas: informe a URL do feed.")

  const res = await fetchWithTimeout(url, { method: "GET" })
  if (!res.ok) throw new Error(`Boom Sistemas falhou (HTTP ${res.status})`)
  const rawText = await res.text()
  const { xml, json } = unwrapXmlOrJsonText(rawText)

  let parsed = xml ? xmlParser.parse(xml) : json
  if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.veiculos) {
    parsed = parsed[0]
  }
  const vehicles = toArray(
    parsed?.veiculos?.veiculo || parsed?.veiculo || (Array.isArray(parsed) ? parsed : [])
  )

  return vehicles
    .map((v: any, idx: number): VeiculoUnificado => {
      const rawFotos = toArray(v?.galeria?.item || v?.fotos?.foto || v?.fotos).map((f: any) =>
        typeof f === "string" ? f : f?.url || f?.URL || ""
      )
      const tipoRaw = cleanStr(v?.tipo)

      return {
        chave_externa: cleanStr(v?.id) || `boom-${idx + 1}`,
        marca: cleanStr(v?.marca),
        modelo: cleanStr(v?.modelo),
        versao: cleanStr(v?.titulo || v?.versao),
        ano: normalizeYear(v?.ano_fab, v?.ano_mod, v?.ano),
        cor: cleanStr(v?.cor),
        quilometragem: normalizeKm(v?.km),
        combustivel: cleanStr(v?.combustivel),
        cambio: cleanStr(v?.cambio),
        valor_venda: normalizePrice(v?.valor),
        fotos: normalizeFotos(rawFotos),
        opcionais: [],
        subcategoria: cleanStr(v?.subcategoria || tipoRaw),
        tipo: inferTipo(tipoRaw),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 6. Loja Conectada (REST Token)
// ============================================================================
async function fetchLojaConectada(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const token = cleanStr(config.loja_conectada_token)
  if (!token) throw new Error("Loja Conectada: informe o Token de API.")

  const res = await fetchWithTimeout("https://api-site.lojaconectada.com.br/v2/inventory?page_size=200", {
    method: "GET",
    headers: {
      Authorization: `Token ${token}`,
      "Content-Type": "application/json",
    },
  })
  if (!res.ok) throw new Error(`Loja Conectada falhou (HTTP ${res.status})`)
  const data = await res.json()
  const root = Array.isArray(data) ? data[0] : data
  const list = toArray(root?.results || (Array.isArray(data) && !root?.results ? data : []))

  return list
    .filter((v: any) => {
      const st = cleanStr(v?.status).toLowerCase()
      return st !== "error" && st !== "erro" && st !== "failed"
    })
    .map((v: any, idx: number): VeiculoUnificado => {
      const rawFotos = toArray(v?.photos).map((p: any) => (typeof p === "string" ? p : p?.photo || p?.url || ""))
      const rawOpc = toArray(v?.optionals).map((o: any) => (typeof o === "string" ? o : o?.name || ""))
      const subcategoria = cleanStr(v?.category?.name || v?.category)

      return {
        chave_externa: cleanStr(v?.ad_id || v?.id) || `lojaconectada-${idx + 1}`,
        marca: cleanStr(v?.manufacturer?.name || v?.manufacturer),
        modelo: cleanStr(v?.model?.name || v?.model),
        versao: cleanStr(v?.version?.name || v?.version_site || v?.version),
        ano: normalizeYear(v?.make_year, v?.model_year),
        cor: cleanStr(v?.color?.name || v?.color),
        quilometragem: normalizeKm(v?.km),
        combustivel: cleanStr(v?.fuel?.name || v?.fuel),
        cambio: cleanStr(v?.transmission?.name || v?.transmission),
        valor_venda: normalizePrice(v?.price),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(cleanStr(v?.vehicle_type?.name || v?.type), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 7. NocoDB Externo (Base / Scraper Próprio)
// ============================================================================
async function fetchNocoDbExterno(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const baseIdentifier = cleanStr(config.nocodb_base_id)
  if (!baseIdentifier) throw new Error("NocoDB Externo: informe o ID ou Nome da Base/Projeto.")

  const host = cleanStr(config.nocodb_host).replace(/\/+$/, "") || DEFAULT_NOCODB_HOST
  const token = cleanStr(config.nocodb_token) || DEFAULT_NOCODB_TOKEN
  const headers = { "xc-token": token, "Content-Type": "application/json" }

  // Etapa 1: Resolver Project ID se não começar com 'p'
  let projectId = baseIdentifier
  if (!/^p[a-z0-9]{10,}$/i.test(projectId)) {
    const projRes = await fetchWithTimeout(`${host}/api/v1/db/meta/projects`, { headers })
    if (!projRes.ok) throw new Error(`NocoDB listar projetos falhou (HTTP ${projRes.status})`)
    const projData = await projRes.json()
    const found = (projData?.list || []).find(
      (p: any) =>
        cleanStr(p?.title).toLowerCase() === baseIdentifier.toLowerCase() ||
        cleanStr(p?.id) === baseIdentifier
    )
    if (!found?.id) {
      throw new Error(`NocoDB: projeto "${baseIdentifier}" não encontrado.`)
    }
    projectId = found.id
  }

  // Etapa 2: Listar Tabelas
  const tabRes = await fetchWithTimeout(`${host}/api/v1/db/meta/projects/${projectId}/tables`, { headers })
  if (!tabRes.ok) throw new Error(`NocoDB listar tabelas falhou (HTTP ${tabRes.status})`)
  const tabData = await tabRes.json()
  const allTables: any[] = tabData?.list || []

  const filtroTabelas = cleanStr(config.nocodb_tabelas)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

  // Seleciona tabelas de estoque ATIVO (ignora *_inativo para não reativar vendidos)
  const targetTables = allTables.filter((t: any) => {
    const title = cleanStr(t?.title || t?.table_name).toLowerCase()
    if (title.includes("inativo")) return false
    if (filtroTabelas.length > 0) {
      return filtroTabelas.some((f) => title === f || title.startsWith(f) || title.includes(f))
    }
    return title.includes("estoque")
  })

  if (targetTables.length === 0) {
    throw new Error(`NocoDB: nenhuma tabela de estoque ativo encontrada na base "${baseIdentifier}".`)
  }

  // Etapa 3: Buscar Registros
  const results: VeiculoUnificado[] = []
  for (const tbl of targetTables) {
    const recRes = await fetchWithTimeout(
      `${host}/api/v2/tables/${tbl.id}/records?limit=500`,
      { headers }
    )
    if (!recRes.ok) continue
    const recData = await recRes.json()
    for (const r of recData?.list || []) {
      // Normaliza fotos
      let rawFotos: any[] = []
      let fVal = r.fotos
      if (typeof fVal === "string") {
        if (fVal.trim().startsWith("[") || fVal.trim().startsWith("{")) {
          try {
            fVal = JSON.parse(fVal)
          } catch {}
        } else if (/^https?:\/\//i.test(fVal.trim())) {
          rawFotos = [fVal.trim()]
        }
      }
      if (Array.isArray(fVal)) {
        rawFotos = fVal.map((item: any) =>
          typeof item === "string" ? item : item?.url || item?.signedUrl || item?.Link || ""
        )
      } else if (fVal && typeof fVal === "object" && Array.isArray(fVal.fotos)) {
        rawFotos = fVal.fotos
      }

      // Normaliza opcionais
      let rawOpc: any[] = []
      let oVal = r.opcionais
      if (typeof oVal === "string") {
        if (oVal.trim().startsWith("[")) {
          try {
            oVal = JSON.parse(oVal)
          } catch {}
        } else {
          rawOpc = oVal.split(",").map((s: string) => s.trim()).filter(Boolean)
        }
      }
      if (Array.isArray(oVal)) {
        rawOpc = oVal.map((item: any) =>
          typeof item === "string" ? item : item?.nome || item?.Descricao || item?.name || ""
        )
      }

      const subcategoria = cleanStr(r.subcategoria)
      results.push({
        chave_externa: cleanStr(r.chave_externa || r.Id || r.id),
        marca: cleanStr(r.marca),
        modelo: cleanStr(r.modelo),
        versao: cleanStr(r.versao),
        ano: cleanStr(r.ano),
        cor: cleanStr(r.cor),
        quilometragem: normalizeKm(r.quilometragem ?? r.km),
        combustivel: cleanStr(r.combustivel),
        cambio: cleanStr(r.cambio),
        valor_venda: normalizePrice(r.valor_venda ?? r.valor ?? r.preco),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(cleanStr(r.tipo), subcategoria),
      })
    }
  }

  return results.filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 8. WebMotors (via Webhook n8n POST)
// ============================================================================
export function buildWebmotorsApiUrl(storeUrl: string, page = 1): string {
  const raw = cleanStr(storeUrl)
  if (!raw) return raw
  if (raw.includes("/api/search/")) return raw

  try {
    const parsed = new URL(raw)
    const parts = parsed.pathname.split("/").filter(Boolean)
    const tipoFromPath = parts[0] === "motos" || parts[0] === "carros" ? parts[0] : ""
    const tipo =
      cleanStr(parsed.searchParams.get("tipoveiculo")).toLowerCase() || tipoFromPath || "carros"
    const uf = cleanStr(parts[1]).toLowerCase() || "sp"

    let idRevendedor = cleanStr(parsed.searchParams.get("idrevendedor"))
    if (!idRevendedor) {
      const lojaPart = parts.find((p) => p.startsWith("loja.")) || ""
      const m = lojaPart.match(/-(\d+)$/)
      if (m) idRevendedor = m[1]
    }

    const estadoCidade = cleanStr(parsed.searchParams.get("estadocidade"))
    const internalParams = new URLSearchParams()
    internalParams.set("tipoveiculo", tipo)
    if (estadoCidade) internalParams.set("estadocidade", estadoCidade)
    if (idRevendedor) internalParams.set("idrevendedor", idRevendedor)
    internalParams.set("page", String(page))

    const internalUrl = `https://www.webmotors.com.br/${tipo}/${uf}?${internalParams.toString()}`
    const endpoint = tipo === "motos" ? "/api/search/bike" : "/api/search/car"

    const apiParams = new URLSearchParams()
    apiParams.set("url", internalUrl)
    apiParams.set("displayPerPage", "47")
    apiParams.set("showMenu", "true")
    apiParams.set("showCount", "true")
    apiParams.set("showBreadCrumb", "true")
    apiParams.set("order", "1")
    apiParams.set("mediaZeroKm", "false")

    return `https://www.webmotors.com.br${endpoint}?${apiParams.toString()}`
  } catch {
    return raw
  }
}

async function fetchWebMotors(
  config: EstoqueSyncConfig,
  clienteId?: string | number
): Promise<VeiculoUnificado[]> {
  const rawWebmotorsUrl = cleanStr(config.webmotors_url || config.boom_url)
  if (!rawWebmotorsUrl) throw new Error("WebMotors: informe a URL da loja na WebMotors.")

  const webmotorsUrl = buildWebmotorsApiUrl(rawWebmotorsUrl, 1)

  const webhookUrl = cleanStr(config.webmotors_webhook_url) || DEFAULT_WEBMOTORS_WEBHOOK

  const res = await fetchWithTimeout(
    webhookUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        clienteId: clienteId ? String(clienteId) : "",
        webmotorsUrl,
      }),
    },
    30000
  )
  if (!res.ok) throw new Error(`WebMotors Webhook falhou (HTTP ${res.status})`)
  const data = await res.json()
  const list = Array.isArray(data)
    ? data
    : toArray(data?.data || data?.items || data?.results || [])

  return list
    .filter((v: any) => {
      const st = cleanStr(v?.status).toLowerCase()
      return st !== "error" && st !== "erro" && st !== "failed"
    })
    .map((v: any, idx: number): VeiculoUnificado => {
      const rawFotos: any[] = []
      if (v?.foto_principal) rawFotos.push(v.foto_principal)
      if (Array.isArray(v?.fotos)) rawFotos.push(...v.fotos)

      const rawOpc: string[] = []
      if (Array.isArray(v?.atributos)) {
        rawOpc.push(...v.atributos.map((a: any) => cleanStr(a)).filter(Boolean))
      }
      if (v?.cilindrada) rawOpc.push(`Cilindrada: ${cleanStr(v.cilindrada)}`)
      if (v?.motor) rawOpc.push(`Motor: ${cleanStr(v.motor)}`)
      if (v?.freios) rawOpc.push(`Freios: ${cleanStr(v.freios)}`)
      if (v?.refrigeracao) rawOpc.push(`Refrigeração: ${cleanStr(v.refrigeracao)}`)

      const subcategoria = cleanStr(v?.estilo || v?.categoria)
      const isMoto = Boolean(v?.cilindrada || v?.freios || v?.refrigeracao)

      return {
        chave_externa: cleanStr(v?.id) || `webmotors-${idx + 1}`,
        marca: cleanStr(v?.marca),
        modelo: cleanStr(v?.modelo),
        versao: cleanStr(v?.versao || v?.titulo),
        ano: cleanStr(v?.ano),
        cor: cleanStr(v?.cor),
        quilometragem: normalizeKm(v?.km),
        combustivel: cleanStr(v?.combustivel),
        cambio: cleanStr(v?.cambio),
        valor_venda: normalizePrice(v?.preco),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(isMoto ? "Moto" : cleanStr(v?.tipo), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 8b. Mobiauto (via Webhook n8n POST)
// ============================================================================
const DEFAULT_MOBIAUTO_WEBHOOK =
  "https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-mobiauto"

async function fetchMobiauto(
  config: EstoqueSyncConfig,
  clienteId?: string | number
): Promise<VeiculoUnificado[]> {
  const mobiautoUrl = cleanStr(config.mobiauto_url || config.url)
  if (!mobiautoUrl) throw new Error("Mobiauto: informe o link do perfil da loja no Mobiauto.")

  const res = await fetchWithTimeout(
    DEFAULT_MOBIAUTO_WEBHOOK,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        clienteId: clienteId ? String(clienteId) : "",
        mobiautoUrl,
        url: mobiautoUrl,
      }),
    },
    30000
  )
  if (!res.ok) throw new Error(`Mobiauto Webhook falhou (HTTP ${res.status})`)
  const data = await res.json()

  const firstObj = Array.isArray(data) ? data[0] : data
  const rawList = Array.isArray(firstObj?.veiculos)
    ? firstObj.veiculos
    : Array.isArray(data) && !firstObj?.veiculos
      ? data
      : toArray(firstObj?.data || firstObj?.items || [])
  const list = Array.isArray(rawList) ? rawList : []

  return list
    .map((v: any, idx: number): VeiculoUnificado => {
      const subcategoria = cleanStr(v?.subcategoria || v?.categoria)
      const rawFotos = Array.isArray(v?.fotos) ? v.fotos : []
      const rawOpcionais = Array.isArray(v?.opcionais) ? v.opcionais : []
      return {
        chave_externa: cleanStr(v?.chave_externa || v?.id) || `mobiauto-${idx + 1}`,
        marca: cleanStr(v?.marca),
        modelo: cleanStr(v?.modelo),
        versao: cleanStr(v?.versao),
        ano: cleanStr(v?.ano),
        cor: cleanStr(v?.cor),
        quilometragem: normalizeKm(v?.quilometragem ?? v?.km),
        combustivel: cleanStr(v?.combustivel),
        cambio: cleanStr(v?.cambio),
        valor_venda: normalizePrice(v?.valor_venda ?? v?.preco),
        fotos: normalizeFotos(rawFotos),
        opcionais: normalizeOpcionais(rawOpcionais),
        subcategoria,
        tipo: inferTipo(cleanStr(v?.tipo), subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 9. OLX (via Webhook n8n POST)
// ============================================================================
function extractOlxProp(props: any[], keys: string[]): string {
  if (!Array.isArray(props)) return ""
  const lowerKeys = keys.map((k) => k.toLowerCase())
  for (const p of props) {
    const pName = cleanStr(p?.name || p?.key || p?.label).toLowerCase()
    if (lowerKeys.includes(pName)) {
      const val = cleanStr(p?.value ?? p?.values)
      if (val) return val
    }
  }
  return ""
}

/**
 * Corrige URLs de imagem da OLX que vêm sem o prefixo `/images/`
 * Ex: https://img.olx.com.br/37/377610558052431.jpg -> https://img.olx.com.br/images/37/377610558052431.jpg
 */
function fixOlxImageUrl(rawUrl: any): string {
  const s = cleanStr(rawUrl)
  if (!s) return ""
  return s.replace(
    /^(https?:\/\/img\.olx\.com\.br)\/(?!images\/|thumbs)/i,
    "$1/images/"
  )
}

/**
 * Normaliza qualquer payload JSON vindo da OLX (tanto o JSON normalizado do n8n
 * com `anuncio_id / ad_id / foto_capa / tipo_veiculo / preco / km` quanto o JSON
 * bruto da OLX BFF com `listId / properties / images`).
 * Também serve para payloads genéricos enviados via POST `/api/cron/estoque-sync/push`.
 */
export function normalizeOlxPayload(data: any): VeiculoUnificado[] {
  const root = Array.isArray(data)
    ? data
    : toArray(data?.ads || data?.veiculos || data?.data || data?.items || data?.results || [])

  const list: any[] = root.flatMap((entry: any) => {
    if (entry && Array.isArray(entry.ads)) return entry.ads
    if (entry && Array.isArray(entry.veiculos)) return entry.veiculos
    if (entry && Array.isArray(entry.data)) return entry.data
    return [entry]
  })

  return list
    .filter((v: any) => {
      const st = cleanStr(v?.status).toLowerCase()
      return st !== "error" && st !== "erro" && st !== "failed"
    })
    .map((v: any, idx: number): VeiculoUnificado => {
      const props = Array.isArray(v?.properties) ? v.properties : []

      // Fotos: suporta foto_capa, foto_principal, imagem_principal, fotos[] e images[]
      const rawFotos: any[] = []
      if (v?.foto_capa) rawFotos.push(v.foto_capa)
      if (v?.foto_principal) rawFotos.push(v.foto_principal)
      if (v?.imagem_principal) rawFotos.push(v.imagem_principal)
      if (Array.isArray(v?.fotos)) rawFotos.push(...v.fotos)
      if (Array.isArray(v?.images)) {
        for (const img of v.images) {
          if (typeof img === "string") {
            rawFotos.push(img)
          } else {
            const u = img?.original || img?.originalWebp || img?.url || img?.thumbnail
            if (u) rawFotos.push(u)
          }
        }
      }
      if (rawFotos.length === 0 && v?.thumbnail) rawFotos.push(v.thumbnail)

      // Opcionais: suporta opcionais[], atributos[] e car_features da OLX
      const rawOpc: string[] = []
      if (Array.isArray(v?.opcionais)) {
        rawOpc.push(...v.opcionais.map((a: any) => cleanStr(a)).filter(Boolean))
      }
      if (Array.isArray(v?.atributos)) {
        rawOpc.push(...v.atributos.map((a: any) => cleanStr(a)).filter(Boolean))
      }
      const olxFeatures = extractOlxProp(props, ["car_features", "moto_features", "features", "opcionais"])
      if (olxFeatures) {
        rawOpc.push(...olxFeatures.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean))
      }

      const marca =
        cleanStr(v?.marca) ||
        extractOlxProp(props, ["vehicle_brand", "brand", "marca", "cartype_brand"])
      const modelo =
        cleanStr(v?.modelo) ||
        extractOlxProp(props, ["vehicle_model", "model", "modelo"]) ||
        cleanStr(v?.subject || v?.title)
      const versao =
        cleanStr(v?.versao || v?.modelo_completo || v?.titulo) ||
        extractOlxProp(props, ["vehicle_version", "version", "versao"]) ||
        (marca || modelo ? cleanStr(v?.subject || v?.title) : "")
      const ano =
        normalizeYear(v?.ano_fabricacao, v?.ano_modelo, v?.ano_original || v?.ano) ||
        extractOlxProp(props, ["regdate", "year", "ano", "model_year"])
      const cor =
        cleanStr(v?.cor) ||
        extractOlxProp(props, ["vehicle_color", "carcolor", "color", "cor"])
      const km =
        v?.quilometragem ??
        v?.km ??
        v?.km_original ??
        extractOlxProp(props, ["mileage", "km", "quilometragem"])
      const combustivel =
        cleanStr(v?.combustivel) ||
        extractOlxProp(props, ["fuel", "combustivel"])
      const cambio =
        cleanStr(v?.cambio) ||
        extractOlxProp(props, ["gearbox", "transmission", "cambio"])
      const preco = v?.valor_venda ?? v?.preco ?? v?.preco_texto ?? v?.valor ?? v?.price ?? v?.priceValue
      const subcategoria =
        cleanStr(v?.subcategoria || v?.tipo_veiculo || v?.estilo || v?.categoria || v?.categoryName) ||
        extractOlxProp(props, ["cartype", "car_type", "body_type", "categoria"]) ||
        classifyIceSubcategoria(marca, modelo, versao)
      const urlHintsMoto = /\/motos\b/i.test(String(v?.url || ""))
      const tipoRaw =
        cleanStr(v?.tipo || (urlHintsMoto ? "Moto" : "") || v?.category || v?.categoryName) ||
        extractOlxProp(props, ["category", "vehicle_type", "tipo"])

      return {
        chave_externa:
          cleanStr(
            v?.chave_externa ||
              v?.anuncio_id ||
              v?.id_anuncio ||
              v?.ad_id ||
              v?.id ||
              v?.listId ||
              v?.list_id ||
              v?.adId
          ) || `olx-${idx + 1}`,
        marca,
        modelo,
        versao,
        ano,
        cor,
        quilometragem: normalizeKm(km),
        combustivel,
        cambio,
        valor_venda: normalizePrice(preco),
        fotos: normalizeFotos(rawFotos.map(fixOlxImageUrl)),
        opcionais: normalizeOpcionais(rawOpc),
        subcategoria,
        tipo: inferTipo(tipoRaw, subcategoria),
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

/**
 * Dispara o fluxo assíncrono da OLX no n8n enviando o token `auth` + identificação completa do cliente
 * + `callback_url` pronta para o n8n devolver o array final de veículos ao terminar (7-8 min),
 * sem estourar o limite de 60s da Vercel.
 */
export async function triggerOlxAsyncWorkflow(
  config: EstoqueSyncConfig,
  meta: { clienteId: string | number; instancia: string; nome: string }
): Promise<
  | { async: true; callbackUrl: string; n8nResponse?: any }
  | { async: false; vehicles: VeiculoUnificado[] }
> {
  const olxAuth = cleanStr(config.olx_auth).replace(/^Bearer\s+/i, "").trim()
  if (!olxAuth) {
    throw new Error("OLX: informe o campo Auth (token) da loja na OLX.")
  }

  const appBaseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://crm.autodesignonline.com.br"
  ).replace(/\/+$/, "")
  const secret =
    process.env.ESTOQUE_SYNC_SECRET ||
    process.env.CRON_SECRET ||
    "autodesign-estoque-sync-2026"

  const callbackUrl = `${appBaseUrl}/api/cron/estoque-sync/push?secret=${encodeURIComponent(
    secret
  )}&cliente_id=${encodeURIComponent(String(meta.clienteId))}&instancia=${encodeURIComponent(
    meta.instancia
  )}&provider=olx`

  const res = await fetchWithTimeout(
    DEFAULT_OLX_WEBHOOK,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        cliente_id: String(meta.clienteId),
        clienteId: String(meta.clienteId),
        instancia: meta.instancia,
        nome_cliente: meta.nome,
        auth: olxAuth,
        callback_url: callbackUrl,
      }),
    },
    15000
  )

  const rawText = await res.text().catch(() => "")
  if (!res.ok) {
    throw new Error(
      `OLX Webhook falhou (HTTP ${res.status})${rawText ? `: ${rawText.slice(0, 200)}` : ""}`
    )
  }

  let parsed: any = null
  try {
    parsed = rawText ? JSON.parse(rawText) : null
  } catch {
    parsed = null
  }

  // Se o n8n responder imediatamente com uma lista real de veículos, já aproveita de forma síncrona
  if (parsed) {
    const maybeVehicles = normalizeOlxPayload(parsed)
    if (maybeVehicles.length > 0) {
      return { async: false, vehicles: maybeVehicles }
    }
  }

  // Caso padrão (Webhook n8n com Respond = Immediately -> {"message":"Workflow was started"}):
  return { async: true, callbackUrl, n8nResponse: parsed }
}

async function fetchOlx(
  config: EstoqueSyncConfig,
  clienteId?: string | number
): Promise<VeiculoUnificado[]> {
  const olxAuth = cleanStr(config.olx_auth).replace(/^Bearer\s+/i, "").trim()
  if (!olxAuth) {
    throw new Error("OLX: informe o campo Auth (token) da loja na OLX.")
  }

  // Webhook travada no endpoint oficial da OLX no n8n
  const webhookUrl = DEFAULT_OLX_WEBHOOK

  const res = await fetchWithTimeout(
    webhookUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        clienteId: clienteId ? String(clienteId) : "",
        auth: olxAuth,
      }),
    },
    55000
  )
  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    throw new Error(
      `OLX Webhook falhou (HTTP ${res.status})${errText ? `: ${errText.slice(0, 200)}` : ""}`
    )
  }
  const data = await res.json()
  return normalizeOlxPayload(data)
}

// ============================================================================
// 10. ICE Sistemas (Site Próprio /Anuncio/Busca + /Anuncio/Details/{id})
// ============================================================================
const ICE_SUBCATEGORIAS: Record<string, Record<string, string>> = {
  volkswagen: {
    "t-cross": "SUV", taos: "SUV", tiguan: "SUV", nivus: "SUV", tcross: "SUV",
    gol: "Hatch", polo: "Hatch", fox: "Hatch", up: "Hatch", "up!": "Hatch", golf: "Hatch",
    voyage: "Sedan", virtus: "Sedan", jetta: "Sedan", passat: "Sedan",
    saveiro: "Picape", amarok: "Picape",
    parati: "Wagon", spacefox: "Wagon", variant: "Wagon",
  },
  chevrolet: {
    "onix plus": "Sedan", onix: "Hatch", prisma: "Sedan", "cruze hatch": "Hatch", cruze: "Sedan",
    tracker: "SUV", equinox: "SUV", trailblazer: "SUV",
    spin: "Minivan", meriva: "Minivan", zafira: "Minivan",
    montana: "Picape", s10: "Picape",
    joy: "Hatch", cobalt: "Sedan", classic: "Sedan",
    corsa: "Hatch", celta: "Hatch", astra: "Hatch",
    "vectra hatch": "Hatch", vectra: "Sedan", agile: "Hatch",
  },
  fiat: {
    mobi: "Hatch", uno: "Hatch", palio: "Hatch", argo: "Hatch", punto: "Hatch", bravo: "Hatch",
    cronus: "Sedan", cronos: "Sedan", siena: "Sedan", "grand siena": "Sedan", linea: "Sedan",
    "palio weekend": "Wagon", weekend: "Wagon", idea: "Minivan",
    freemont: "SUV", pulse: "SUV", fastback: "SUV",
    toro: "Picape", strada: "Picape", titano: "Picape", ducato: "Van",
  },
  ford: {
    "ka sedan": "Sedan", "ka+": "Sedan", ka: "Hatch",
    "fiesta sedan": "Sedan", fiesta: "Hatch",
    "focus sedan": "Sedan", focus: "Hatch",
    fusion: "Sedan", escort: "Hatch", mondeo: "Sedan",
    ecosport: "SUV", territory: "SUV", edge: "SUV", bronco: "SUV",
    ranger: "Picape", maverick: "Picape", transit: "Van",
  },
  hyundai: {
    "hb20 sedan": "Sedan", hb20s: "Sedan", hb20: "Hatch",
    i30: "Hatch", veloster: "Hatch",
    azera: "Sedan", elantra: "Sedan", sonata: "Sedan",
    creta: "SUV", ix35: "SUV", tucson: "SUV", "santa fe": "SUV",
    hr: "Caminhonete",
  },
  toyota: {
    "corolla cross": "SUV", corolla: "Sedan",
    "yaris sedan": "Sedan", "yaris hatch": "Hatch", yaris: "Hatch",
    "etios sedan": "Sedan", etios: "Hatch",
    sw4: "SUV", rav4: "SUV", hilux: "Picape",
  },
  honda: {
    "city hatch": "Hatch", city: "Sedan", fit: "Hatch",
    civic: "Sedan", accord: "Sedan",
    "hr-v": "SUV", hrv: "SUV", "cr-v": "SUV", "wr-v": "SUV",
  },
  renault: {
    kwid: "Hatch", sandero: "Hatch", clio: "Hatch",
    logan: "Sedan", fluence: "Sedan",
    duster: "SUV", captur: "SUV", kardian: "SUV",
    oroch: "Picape", kangoo: "Van", master: "Van",
  },
  nissan: {
    march: "Hatch", versa: "Sedan", sentra: "Sedan",
    kicks: "SUV", "x-trail": "SUV", frontier: "Picape",
  },
  jeep: {
    "grand cherokee": "SUV", cherokee: "SUV", renegade: "SUV",
    compass: "SUV", commander: "SUV", wrangler: "SUV", gladiator: "Picape",
  },
  bmw: {
    "série 1": "Hatch", "serie 1": "Hatch",
    "série 2": "Cupê", "serie 2": "Cupê",
    "série 3": "Sedan", "serie 3": "Sedan",
    "série 4": "Cupê", "serie 4": "Cupê",
    "série 5": "Sedan", "serie 5": "Sedan",
    "série 7": "Sedan", "serie 7": "Sedan",
    x1: "SUV", x2: "SUV", x3: "SUV", x4: "SUV", x5: "SUV", x6: "SUV", x7: "SUV",
    z4: "Conversível", m240i: "Cupê",
  },
  audi: {
    a3: "Sedan", a4: "Sedan", a5: "Cupê", a6: "Sedan", a8: "Sedan",
    q3: "SUV", q5: "SUV", q7: "SUV", q8: "SUV", tt: "Cupê",
  },
  mitsubishi: {
    "eclipse cross": "SUV", "pajero sport": "SUV",
    asx: "SUV", outlander: "SUV", pajero: "SUV", l200: "Picape",
  },
  "mercedes-benz": {
    "classe a": "Hatch",
    "classe c": "Sedan", "classe e": "Sedan", "classe s": "Sedan",
    gla: "SUV", glb: "SUV", glc: "SUV", gle: "SUV", gls: "SUV",
  },
  volvo: {
    xc40: "SUV", xc60: "SUV", xc90: "SUV",
    s60: "Sedan", s90: "Sedan", v40: "Hatch", v60: "Wagon", v90: "Wagon",
  },
  porsche: {
    "911": "Esportivo", "718": "Esportivo", cayman: "Esportivo",
    boxster: "Conversível", macan: "SUV", cayenne: "SUV", panamera: "Sedan",
  },
  dodge: { journey: "SUV", charger: "Sedan", challenger: "Cupê" },
  kia: { sportage: "SUV", sorento: "SUV", cerato: "Sedan", picanto: "Hatch", carnival: "Minivan" },
  lexus: { "nx-300": "SUV", "nx 300": "SUV" },
  "caoa chery": { tiggo: "SUV", arrizo: "Sedan" },
  chery: { tiggo: "SUV", arrizo: "Sedan" },
  peugeot: { "208": "Hatch", "2008": "SUV", "3008": "SUV", "5008": "SUV" },
  citroen: { c3: "Hatch", "c4 cactus": "SUV", aircross: "SUV" },
}

function iceNorm(texto = ""): string {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

function iceNormMarca(texto = ""): string {
  return iceNorm(texto).replace(/[^a-z0-9]/g, "")
}

function iceNormModelo(texto = ""): string {
  return iceNorm(texto)
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function classifyIceSubcategoria(marca: string, modelo: string, versao: string): string {
  const mKey = iceNormMarca(marca)
  for (const [brandKey, models] of Object.entries(ICE_SUBCATEGORIAS)) {
    if (iceNormMarca(brandKey) !== mKey) continue
    const regras = Object.entries(models)
      .map(([mod, cat]) => [iceNormModelo(mod), cat] as [string, string])
      .sort((a, b) => b[0].length - a[0].length)
    const alvo = ` ${iceNormModelo(`${modelo} ${versao}`)} `
    const found = regras.find(([modNorm]) => alvo.includes(` ${modNorm} `))
    if (found) return found[1]
  }
  return ""
}

function decodeHtmlEntities(text = ""): string {
  return String(text || "")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&atilde;/gi, "ã")
    .replace(/&otilde;/gi, "õ")
    .replace(/&aacute;/gi, "á")
    .replace(/&agrave;/gi, "à")
    .replace(/&acirc;/gi, "â")
    .replace(/&eacute;/gi, "é")
    .replace(/&ecirc;/gi, "ê")
    .replace(/&iacute;/gi, "í")
    .replace(/&oacute;/gi, "ó")
    .replace(/&ocirc;/gi, "ô")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ccedil;/gi, "ç")
    .trim()
}

function stripHtmlTags(text = ""): string {
  return decodeHtmlEntities(
    String(text || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li)>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function getIceTableValue(html: string, label: string): string {
  const tableMatch = html.match(/<table[^>]+id=["']detalhes["'][^>]*>([\s\S]*?)<\/table>/i)
  if (!tableMatch) return ""
  const rows = tableMatch[1].match(/<tr[\s\S]*?<\/tr>/gi) || []
  const alvo = iceNorm(label)
  for (const row of rows) {
    const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/gi)
    if (!cells || cells.length < 2) continue
    if (iceNorm(stripHtmlTags(cells[0])).includes(alvo)) {
      return stripHtmlTags(cells[1])
    }
  }
  return ""
}

function getIceMeta(html: string, property: string): string {
  const r1 = new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, "i")
  const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, "i")
  const m = html.match(r1) || html.match(r2)
  return m ? decodeHtmlEntities(m[1]) : ""
}

async function fetchIceSistemas(
  config: EstoqueSyncConfig,
  clienteId?: string | number
): Promise<VeiculoUnificado[]> {
  const rawUrl = cleanStr(config.ice_sistemas_url)
  const webhookUrl = cleanStr(config.ice_sistemas_webhook_url)
  if (!rawUrl && !webhookUrl) {
    throw new Error("ICE Sistemas: informe a URL do site da loja (ex: https://dominemotors.com.br).")
  }

  // Modo Webhook n8n (opcional — ideal se o site da loja bloquear IPs da Vercel via Cloudflare)
  if (webhookUrl) {
    const res = await fetchWithTimeout(
      webhookUrl,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          clienteId: clienteId ? String(clienteId) : "",
          siteUrl: rawUrl,
        }),
      },
      45000
    )
    if (!res.ok) throw new Error(`ICE Sistemas Webhook falhou (HTTP ${res.status})`)
    const data = await res.json()
    const list = Array.isArray(data)
      ? data
      : toArray(data?.veiculos || data?.data || data?.items || data?.results || [])

    return list
      .map((v: any, idx: number): VeiculoUnificado => {
        const marca = cleanStr(v?.marca)
        const modelo = cleanStr(v?.modelo)
        const versao = cleanStr(v?.versao || v?.titulo)
        const rawFotos: any[] = []
        if (v?.imagem_principal) rawFotos.push(v.imagem_principal)
        if (Array.isArray(v?.fotos)) rawFotos.push(...v.fotos)
        const rawOpc = Array.isArray(v?.opcionais)
          ? v.opcionais.map((o: any) => cleanStr(o)).filter(Boolean)
          : []
        const subcategoria =
          cleanStr(v?.subcategoria && v.subcategoria !== "Não classificado" ? v.subcategoria : "") ||
          classifyIceSubcategoria(marca, modelo, versao)
        return {
          chave_externa: cleanStr(v?.id_anuncio || v?.chave_externa || v?.id) || `ice-${idx + 1}`,
          marca,
          modelo,
          versao,
          ano: normalizeYear(v?.ano_fabricacao, v?.ano_modelo, v?.ano_original || v?.ano),
          cor: cleanStr(v?.cor),
          quilometragem: normalizeKm(v?.km ?? v?.quilometragem ?? v?.km_original),
          combustivel: cleanStr(v?.combustivel),
          cambio: cleanStr(v?.cambio),
          valor_venda: normalizePrice(v?.preco ?? v?.valor_venda ?? v?.preco_formatado),
          fotos: normalizeFotos(rawFotos),
          opcionais: normalizeOpcionais(rawOpc),
          subcategoria,
          tipo: inferTipo(cleanStr(v?.tipo || v?.categoria), subcategoria),
        }
      })
      .filter((v) => v.chave_externa && (v.marca || v.modelo))
  }

  const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
  const parsedUrl = new URL(withProto)
  const origin = parsedUrl.origin

  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
  }

  const extractIdsFromHtml = (html: string): string[] => {
    const found: string[] = []
    const regex = /\/Anuncio\/Details\/(\d+)/gi
    let m: RegExpExecArray | null
    while ((m = regex.exec(html)) !== null) {
      if (m[1] && !found.includes(m[1])) found.push(m[1])
    }
    return found
  }

  const extractTitle = (html: string): string => {
    const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    return m ? decodeHtmlEntities(m[1]).replace(/\s+/g, " ").trim().slice(0, 80) : ""
  }

  // 1. Descobre o formato de paginação que retorna anúncios na página 1
  const pageUrlTemplates = [
    (p: number) => `${origin}/Anuncio/Busca?ordenacao=marca_modelo&pagina=${p}`,
    (p: number) => `${origin}/Anuncio/Busca?blindagem=False&ordenacao=marca_modelo&pagina=${p}&valorFinal=0&valorInicial=0`,
  ]

  const uniqueIds = new Set<string>()
  let activeTemplate = pageUrlTemplates[0]
  const diagLogs: string[] = []

  for (const tpl of pageUrlTemplates) {
    const attemptUrl = tpl(1)
    try {
      const res1 = await fetchWithTimeout(attemptUrl, { method: "GET", headers }, 15000)
      const html1 = await res1.text()
      const ids1 = res1.ok ? extractIdsFromHtml(html1) : []
      diagLogs.push(`HTTP ${res1.status} (${ids1.length} ids, title="${extractTitle(html1)}")`)
      if (ids1.length > 0) {
        activeTemplate = tpl
        for (const id of ids1) uniqueIds.add(id)
        break
      }
    } catch (err: any) {
      diagLogs.push(`ERR(${err?.message || "timeout"})`)
    }
  }

  // Fallback para /Anuncio/Busca sem query se os dois templates vierem vazios
  if (uniqueIds.size === 0) {
    try {
      const resRoot = await fetchWithTimeout(`${origin}/Anuncio/Busca`, { method: "GET", headers }, 15000)
      const htmlRoot = await resRoot.text()
      const idsRoot = resRoot.ok ? extractIdsFromHtml(htmlRoot) : []
      diagLogs.push(`root HTTP ${resRoot.status} (${idsRoot.length} ids, title="${extractTitle(htmlRoot)}")`)
      for (const id of idsRoot) uniqueIds.add(id)
    } catch (err: any) {
      diagLogs.push(`root ERR(${err?.message || "timeout"})`)
    }
  }

  // Se não achou nenhum anúncio, lança erro explícito (NUNCA inativa estoque silenciosamente)
  if (uniqueIds.size === 0) {
    throw new Error(
      `ICE Sistemas (${origin}): nenhum veículo retornado pelo site. Diagnóstico: ${diagLogs.join(" | ")}. Se o site estiver bloqueando o IP do servidor (Cloudflare 403), preencha o campo "Webhook n8n (Opcional)".`
    )
  }

  // 2. Continua paginando a partir da página 2 até não encontrar novos IDs
  if (uniqueIds.size > 0) {
    for (let pagina = 2; pagina <= 30; pagina++) {
      const resP = await fetchWithTimeout(activeTemplate(pagina), { method: "GET", headers }, 15000)
      if (!resP.ok) break
      const htmlP = await resP.text()
      const idsP = extractIdsFromHtml(htmlP)
      let added = 0
      for (const id of idsP) {
        if (!uniqueIds.has(id)) {
          uniqueIds.add(id)
          added++
        }
      }
      if (added === 0) break
    }
  }

  const idList = Array.from(uniqueIds)
  if (idList.length === 0) return []

  // 3. Busca detalhes de cada veículo em paralelo controlado (concorrência 6)
  const results: VeiculoUnificado[] = []
  let cursor = 0

  async function worker() {
    while (cursor < idList.length) {
      const id = idList[cursor++]
      try {
        const detailUrl = `${origin}/Anuncio/Details/${id}`
        const res = await fetchWithTimeout(detailUrl, { method: "GET", headers }, 15000)
        if (!res.ok) continue
        const html = await res.text()

        const marca = getIceTableValue(html, "Marca")
        const modelo = getIceTableValue(html, "Modelo")
        const versao = getIceTableValue(html, "Versão")
        const anoOriginal = getIceTableValue(html, "Ano de fabricação / modelo")
        const kmOriginal = getIceTableValue(html, "Km rodados")
        const combustivel = getIceTableValue(html, "Combustível")
        const cambio = getIceTableValue(html, "Câmbio")
        const cor = getIceTableValue(html, "Cor")
        const tipoRaw = getIceTableValue(html, "Tipo do veículo")
        const opcionaisTexto = getIceTableValue(html, "Opcionais")
        const idAnuncio = getIceTableValue(html, "Número do anúncio") || id

        // Ano "2021 / 2022" -> "2021/2022"
        const anoMatch = anoOriginal.match(/(\d{4})\s*\/\s*(\d{4})/)
        const ano = anoMatch
          ? normalizeYear(anoMatch[1], anoMatch[2])
          : normalizeYear(undefined, undefined, anoOriginal)

        // Preço
        const priceMatch =
          html.match(/<div[^>]+class=["'][^"']*valor-detalhes[^"']*["'][^>]*>[\s\S]*?R\$\s*([\d.]+,\d{2})/i) ||
          html.match(/R\$\s*([\d.]+,\d{2})/)
        const valorVenda = priceMatch ? normalizePrice(priceMatch[1]) : ""

        // Fotos (lightbox + fallback og:image)
        const rawFotos: string[] = []
        const photoRegex = /<a[^>]+class=["'][^"']*lightbox[^"']*["'][^>]+href=["']([^"']+)["']/gi
        let pm: RegExpExecArray | null
        while ((pm = photoRegex.exec(html)) !== null) {
          if (pm[1]) {
            const fullPhoto = pm[1].startsWith("http") ? pm[1] : new URL(pm[1], origin).href
            rawFotos.push(fullPhoto)
          }
        }
        if (rawFotos.length === 0) {
          const ogImg = getIceMeta(html, "og:image")
          if (ogImg) rawFotos.push(ogImg)
        }

        // Opcionais
        const rawOpc = opcionaisTexto
          ? opcionaisTexto.split(",").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean)
          : []

        const subcategoria = classifyIceSubcategoria(marca, modelo, versao)

        if (marca || modelo) {
          results.push({
            chave_externa: cleanStr(idAnuncio) || id,
            marca,
            modelo,
            versao,
            ano,
            cor,
            quilometragem: normalizeKm(kmOriginal),
            combustivel,
            cambio,
            valor_venda: valorVenda,
            fotos: normalizeFotos(rawFotos),
            opcionais: normalizeOpcionais(rawOpc),
            subcategoria,
            tipo: inferTipo(tipoRaw, subcategoria),
          })
        }
      } catch (e) {
        console.warn(`[ICE Sistemas] Aviso ao ler veículo ${id}:`, e)
      }
    }
  }

  const concurrency = Math.min(6, idList.length)
  await Promise.all(Array.from({ length: concurrency }, () => worker()))

  return results.filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 11. ROTA 10 MOTOS (API JSON /api/v1/motorcycles — paginação automática de 50)
// ============================================================================
async function fetchRota10Motos(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const rawUrl = cleanStr(config.rota10_motos_url) || "https://rota10motos.com.br"
  let endpointBase: string
  try {
    const u = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`)
    endpointBase = u.pathname.includes("/api/v1/motorcycles")
      ? `${u.origin}${u.pathname}`
      : `${u.origin}/api/v1/motorcycles`
  } catch {
    throw new Error("Rota 10 Motos: informe uma URL válida (ex: https://rota10motos.com.br).")
  }

  const pageSize = 50
  const maxPages = 10 // até 500 motos automaticamente
  const collected: any[] = []
  let offset = 0
  let totalExpected: number | null = null

  for (let page = 0; page < maxPages; page++) {
    const url = `${endpointBase}?limit=${pageSize}&offset=${offset}&sort=recent`
    const res = await fetchWithTimeout(
      url,
      {
        method: "GET",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        cache: "no-store",
      },
      25000
    )

    if (!res.ok) {
      throw new Error(`Rota 10 Motos API falhou (HTTP ${res.status}) em ${url}`)
    }

    const json = await res.json()
    const items = Array.isArray(json)
      ? json
      : Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.items)
      ? json.items
      : []

    if (typeof json?.meta?.total === "number") {
      totalExpected = json.meta.total
    }

    if (items.length === 0) break
    collected.push(...items)
    offset += items.length

    if (items.length < pageSize) break
    if (totalExpected !== null && collected.length >= totalExpected) break
  }

  const formatColor = (c?: string | null) => {
    const s = cleanStr(c)
    if (!s) return ""
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
  }

  return collected
    .map((m: any): VeiculoUnificado => {
      const opcionais: string[] = []
      if (m.starter_type) opcionais.push(`Partida ${cleanStr(m.starter_type)}`)
      if (m.gear_count) opcionais.push(`${m.gear_count} marchas`)
      if (m.displacement_cc) opcionais.push(`${m.displacement_cc}cc`)
      if (m.cooling) opcionais.push(`Refrigeração ${cleanStr(m.cooling)}`)
      if (m.engine_type) opcionais.push(`Motor ${cleanStr(m.engine_type)}`)

      const fotos = Array.isArray(m.photos)
        ? m.photos.map((u: any) => cleanStr(u)).filter(Boolean)
        : Array.isArray(m.photos_thumb)
        ? m.photos_thumb.map((u: any) => cleanStr(u)).filter(Boolean)
        : []

      return {
        chave_externa: cleanStr(m.id),
        marca: cleanStr(m.brand?.name || m.brand),
        modelo: cleanStr(m.model?.name || m.model),
        versao: cleanStr(m.version || ""),
        ano: m.year ? String(m.year) : "",
        cor: formatColor(m.color?.name || m.color),
        quilometragem: normalizeKm(m.mileage_km),
        combustivel: cleanStr(m.fuel_system) || "Gasolina",
        cambio: cleanStr(m.gear_type) || "Manual",
        valor_venda: normalizePrice(m.price),
        fotos,
        opcionais,
        subcategoria: cleanStr(m.style) || "Moto",
        tipo: "Moto",
      }
    })
    .filter((v) => v.chave_externa && (v.marca || v.modelo))
}

// ============================================================================
// 12. XML PRÓPRIO (<estoque><veiculo> — ex: Prosperità / Fecho App)
// ============================================================================
async function fetchXmlProprio(config: EstoqueSyncConfig): Promise<VeiculoUnificado[]> {
  const xmlUrl = cleanStr(config.xml_proprio_url)
  if (!xmlUrl) {
    throw new Error("XML Próprio: informe a URL completa do arquivo XML (ex: https://prosperitacollection.com.br/estoque.xml).")
  }

  const res = await fetchWithTimeout(
    xmlUrl,
    {
      method: "GET",
      headers: {
        Accept: "application/xml, text/xml, */*",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      cache: "no-store",
    },
    25000
  )

  if (!res.ok) {
    throw new Error(`XML Próprio falhou (HTTP ${res.status}) em ${xmlUrl}`)
  }

  const xml = await res.text()

  const decodeXml = (s: string) =>
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .trim()

  const getTag = (block: string, tag: string): string => {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const m = block.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i"))
    return m ? decodeXml(m[1]) : ""
  }

  const getAllTags = (block: string, tag: string): string[] => {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const re = new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "gi")
    const out: string[] = []
    let m: RegExpExecArray | null
    while ((m = re.exec(block)) !== null) {
      const val = decodeXml(m[1])
      if (val) out.push(val)
    }
    return out
  }

  const formatColor = (c: string) => {
    const s = cleanStr(c)
    if (!s) return ""
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
  }

  const mapTipo = (cat: string, modelo: string): string => {
    const c = cat.toLowerCase()
    if (c.includes("moto") || /\b\d{2,4}\s*cc\b/i.test(cat) || /motos?/i.test(xmlUrl)) return "Moto"
    if (c.includes("caminh")) return c.includes("onete") ? "Caminhonete" : "Caminhão"
    if (/pick-?up|picape|s10|hilux|ranger|amarok|l200|frontier|strada|toro|saveiro|montana/i.test(modelo)) {
      return "Caminhonete"
    }
    return "Carro"
  }

  const results: VeiculoUnificado[] = []

  // Formato 1: <estoque><veiculo> (ex: Prosperità / Fecho App)
  const veiculoBlocks = xml.match(/<veiculo\b[^>]*>[\s\S]*?<\/veiculo>/gi) || []
  if (veiculoBlocks.length > 0) {
    for (const block of veiculoBlocks) {
      const situacao = getTag(block, "situacao").toLowerCase()
      if (situacao && ["vendido", "indisponivel", "inativo", "removido"].includes(situacao)) {
        continue
      }

      const id = getTag(block, "id") || getTag(block, "codigo")
      const marca = getTag(block, "marca")
      const modelo = getTag(block, "modelo")
      const versao = getTag(block, "versao")
      const anoFab = getTag(block, "ano_fabricacao")
      const anoMod = getTag(block, "ano_modelo") || getTag(block, "ano")
      const ano = anoMod || anoFab
      const cor = formatColor(getTag(block, "cor"))
      const km = normalizeKm(getTag(block, "km") || getTag(block, "quilometragem"))
      const combustivel = getTag(block, "combustivel")
      const cambio = getTag(block, "cambio")
      const preco = normalizePrice(getTag(block, "preco") || getTag(block, "valor"))
      const categoria = getTag(block, "categoria")
      const fotos = getAllTags(block, "foto")
      const opcionais = getAllTags(block, "opcional")
      const tipo = mapTipo(categoria, `${marca} ${modelo}`)
      const subcategoria = getTag(block, "subcategoria") || (tipo === "Moto" ? "Moto" : "")

      if (!id || (!marca && !modelo)) continue

      results.push({
        chave_externa: id,
        marca,
        modelo,
        versao,
        ano,
        cor,
        quilometragem: km,
        combustivel,
        cambio,
        valor_venda: preco,
        fotos,
        opcionais,
        subcategoria,
        tipo,
      })
    }
    return results
  }

  // Formato 2: RSS / Facebook / Google Merchant (<item><g:id>...</g:id></item>)
  const itemBlocks = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []
  for (const block of itemBlocks) {
    const availability = getTag(block, "g:availability").toLowerCase()
    if (availability && ["out of stock", "discontinued"].includes(availability)) {
      continue
    }

    const id = getTag(block, "g:id") || getTag(block, "id")
    const marca = getTag(block, "g:brand") || getTag(block, "brand")
    const rawTitle = getTag(block, "g:title") || getTag(block, "title")
    const rawPrice = getTag(block, "g:price") || getTag(block, "price")
    const preco = normalizePrice(rawPrice.replace(/[A-Za-z]/g, "").trim())
    const cor = formatColor(getTag(block, "color") || getTag(block, "g:color"))
    const categoria = getTag(block, "g:google_product_category") || getTag(block, "g:product_type")

    // Extrai ano do final do título (ex: "Honda Elite 125 N/d 2024")
    const yearMatch = rawTitle.match(/\b(19\d{2}|20\d{2})\b\s*$/)
    const ano = getTag(block, "g:year") || (yearMatch ? yearMatch[1] : "")

    // Limpa marca do início e ano do final para compor o modelo limpo
    let modelo = rawTitle
    if (yearMatch) {
      modelo = modelo.slice(0, yearMatch.index).trim()
    }
    if (marca && modelo.toLowerCase().startsWith(marca.toLowerCase() + " ")) {
      modelo = modelo.slice(marca.length).trim()
    }

    const mainImg = getTag(block, "g:image_link") || getTag(block, "image_link")
    const extraImgs = [
      ...getAllTags(block, "additional_image_link"),
      ...getAllTags(block, "g:additional_image_link"),
    ]
    const fotos = Array.from(new Set([mainImg, ...extraImgs].filter(Boolean)))
    const tipo = mapTipo(categoria, `${marca} ${modelo}`)

    if (!id || (!marca && !modelo)) continue

    results.push({
      chave_externa: id,
      marca,
      modelo,
      versao: "",
      ano,
      cor,
      quilometragem: "",
      combustivel: "",
      cambio: "",
      valor_venda: preco,
      fotos,
      opcionais: [],
      subcategoria: categoria || (tipo === "Moto" ? "Moto" : ""),
      tipo,
    })
  }

  return results
}

// ============================================================================
// DISPATCHER PRINCIPAL
// ============================================================================
export async function fetchInventoryByConnector(
  config: EstoqueSyncConfig,
  clienteId?: string | number
): Promise<VeiculoUnificado[]> {
  switch (config.provider) {
    case "bndv":
      return fetchBndv(config)
    case "autocerto":
    case "auto_certo":
      return fetchAutoCerto(config)
    case "revenda_mais":
      return fetchRevendaMais(config)
    case "autoconf":
    case "auto_conf":
      return fetchAutoConf(config)
    case "boom":
    case "boom_sistemas":
      return fetchBoom(config)
    case "loja_conectada":
      return fetchLojaConectada(config)
    case "nocodb":
      return fetchNocoDbExterno(config)
    case "webmotors":
      return fetchWebMotors(config, clienteId)
    case "mobiauto":
      return fetchMobiauto(config, clienteId)
    case "olx":
      return fetchOlx(config, clienteId)
    case "ice_sistemas":
      return fetchIceSistemas(config, clienteId)
    case "rota10_motos":
      return fetchRota10Motos(config)
    case "xml_proprio":
      return fetchXmlProprio(config)
    case "crm":
    default:
      return []
  }
}
