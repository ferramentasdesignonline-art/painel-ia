"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Calculator,
  Search,
  RefreshCw,
  Clock,
  User,
  Car,
  Landmark,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  X,
  Phone,
  FileText,
  Building2,
  Calendar,
  MessageCircle,
  ShieldCheck,
  Loader2,
  ShieldAlert,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { ZinixBankSimulationResult } from "@/lib/zinix/api"

interface ZinixSimItem {
  id: string
  status_zinix: string
  status_geral: "aprovado" | "reprovado" | "processando" | "falha"
  created_at: string
  updated_at: string
  data_simulacao: string | null
  nome_cliente: string | null
  telefone: string | null
  cpf_cnpj: string | null
  veiculo: string | null
  placa: string | null
  vendedor: string | null
  valor_veiculo_centavos: number | null
  valor_entrada_centavos: number | null
  possui_dados_lead: boolean
  progress?: {
    expected_banks: number
    finished_banks: number
    pending_banks: number
  } | null
  total_bancos: number
  bancos_com_oferta: number
  bancos_reprovados: number
  bancos_falha: number
  bancos_resumo: Array<{
    code: string
    name: string
    status: string
    tem_oferta: boolean
    total_ofertas: number
  }>
  melhor_parcela: {
    bank: string
    bank_name: string
    installments: number
    installment_value_cents: number
    down_payment_cents: number | null
    financed_amount_cents: number | null
    monthly_rate: number | null
  } | null
  results: ZinixBankSimulationResult[]
}

const BANK_DISPLAY_NAMES: Record<string, string> = {
  bv: "Banco BV",
  c6: "C6 Bank",
  pan: "Banco Pan",
  santander: "Santander",
  itau: "Itaú",
  bradesco: "Bradesco",
  safra: "Safra",
  daycoval: "Daycoval",
  omni: "Omni",
  btg: "BTG Pactual",
  carbank: "CarBank",
  altis: "Altis",
  autobanking: "AutoBanking",
  fontecred: "Fontecred",
  honda: "Honda",
  hyundai: "Hyundai",
  kuna: "Kuna",
  volkswagen: "Volkswagen",
  yamaha: "Yamaha",
}

function getBankDisplayName(code: string) {
  const k = String(code || "").toLowerCase()
  return BANK_DISPLAY_NAMES[k] || k.toUpperCase()
}

function formatCurrency(cents?: number | null) {
  if (cents === null || cents === undefined) return "Não informado"
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

function formatRate(val?: number | null, suffix = "% a.m.") {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null
  return (
    Number(val).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + suffix
  )
}

function formatCpfCnpj(val?: string | null) {
  if (!val) return null
  const n = String(val).replace(/\D/g, "")
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
  return val
}

function formatPhoneDisplay(val?: string | null) {
  if (!val) return null
  const n = String(val).replace(/\D/g, "")
  if (n.length === 13 && n.startsWith("55")) {
    return n.replace(/^55(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
  }
  if (n.length === 11) return n.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
  if (n.length === 10) return n.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3")
  return val
}

function getWhatsAppUrl(val?: string | null) {
  if (!val) return null
  const n = String(val).replace(/\D/g, "")
  if (n.length < 10) return null
  const full = n.startsWith("55") ? n : `55${n}`
  return `https://wa.me/${full}`
}

function formatDateTime(iso?: string | null, fallback?: string | null) {
  if (iso) {
    try {
      return new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {}
  }
  return fallback || "-"
}

function todayYMD() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === "year")?.value
  const m = parts.find((p) => p.type === "month")?.value
  const d = parts.find((p) => p.type === "day")?.value
  return `${y}-${m}-${d}`
}

function daysAgoYMD(days: number) {
  const dt = new Date(Date.now() - days * 86400_000)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt)
  const y = parts.find((p) => p.type === "year")?.value
  const m = parts.find((p) => p.type === "month")?.value
  const d = parts.find((p) => p.type === "day")?.value
  return `${y}-${m}-${d}`
}

export default function Simulacoes2Page() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [storePendente, setStorePendente] = useState(false)
  const [clienteNome, setClienteNome] = useState("")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [simulations, setSimulations] = useState<ZinixSimItem[]>([])
  const [resumo, setResumo] = useState({
    total: 0,
    aprovadas: 0,
    reprovadas: 0,
    processando: 0,
  })

  // Paginação por cursor
  const [cursorStack, setCursorStack] = useState<(string | undefined)[]>([undefined])
  const [currentPageIdx, setCurrentPageIdx] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  // Filtros
  const [searchInput, setSearchInput] = useState("")
  const [appliedSearch, setAppliedSearch] = useState("")
  const [ofertaFilter, setOfertaFilter] = useState<"todos" | "aprovadas" | "reprovadas" | "processando">("todos")
  const [periodPreset, setPeriodPreset] = useState<"todos" | "hoje" | "7d" | "30d" | "custom">("todos")
  const [dataInicio, setDataInicio] = useState("")
  const [dataFim, setDataFim] = useState("")

  // Modal de detalhes
  const [selectedSim, setSelectedSim] = useState<ZinixSimItem | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [refreshingDetail, setRefreshingDetail] = useState(false)

  const fetchSimulations = useCallback(
    async (cursor?: string, isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setErrorMessage(null)

      try {
        const params = new URLSearchParams()
        params.set("limit", "15")
        if (cursor) params.set("cursor", cursor)
        if (appliedSearch.trim()) params.set("search", appliedSearch.trim())
        if (ofertaFilter !== "todos") params.set("oferta", ofertaFilter)
        if (dataInicio) params.set("from", dataInicio)
        if (dataFim) params.set("to", dataFim)

        const res = await fetch(`/api/zinix/simulacoes?${params.toString()}`, {
          cache: "no-store",
        })
        const data = await res.json()

        if (res.status === 403) {
          setEnabled(false)
          setErrorMessage(data.error || "Módulo Simulações 2 não habilitado.")
          return
        }

        if (data.pendente) {
          setEnabled(true)
          setStorePendente(true)
          setClienteNome(data.cliente_nome || "")
          return
        }

        if (!res.ok) {
          throw new Error(data.error || "Erro ao consultar simulações.")
        }

        setEnabled(true)
        setStorePendente(false)
        setClienteNome(data.cliente_nome || "")
        setSimulations(data.simulations || [])
        setHasMore(Boolean(data.pagination?.has_more))
        setNextCursor(data.pagination?.next_cursor || null)
        setResumo(
          data.resumo_pagina || {
            total: (data.simulations || []).length,
            aprovadas: 0,
            reprovadas: 0,
            processando: 0,
          }
        )
      } catch (err: any) {
        setErrorMessage(err?.message || "Erro ao carregar simulações.")
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [appliedSearch, ofertaFilter, dataInicio, dataFim]
  )

  useEffect(() => {
    setCursorStack([undefined])
    setCurrentPageIdx(0)
    fetchSimulations(undefined)
  }, [fetchSimulations])

  const handleApplyPeriod = (preset: "todos" | "hoje" | "7d" | "30d") => {
    setPeriodPreset(preset)
    if (preset === "todos") {
      setDataInicio("")
      setDataFim("")
    } else if (preset === "hoje") {
      const t = todayYMD()
      setDataInicio(t)
      setDataFim(t)
    } else if (preset === "7d") {
      setDataInicio(daysAgoYMD(7))
      setDataFim(todayYMD())
    } else if (preset === "30d") {
      setDataInicio(daysAgoYMD(30))
      setDataFim(todayYMD())
    }
  }

  const handleNextPage = () => {
    if (!hasMore || !nextCursor) return
    const nextStack = [...cursorStack.slice(0, currentPageIdx + 1), nextCursor]
    setCursorStack(nextStack)
    setCurrentPageIdx(nextStack.length - 1)
    fetchSimulations(nextCursor)
  }

  const handlePrevPage = () => {
    if (currentPageIdx <= 0) return
    const prevIdx = currentPageIdx - 1
    setCurrentPageIdx(prevIdx)
    fetchSimulations(cursorStack[prevIdx])
  }

  const handleRefreshSelectedDetail = async () => {
    if (!selectedSim) return
    setRefreshingDetail(true)
    try {
      const res = await fetch(`/api/zinix/simulacoes/${encodeURIComponent(selectedSim.id)}`, {
        cache: "no-store",
      })
      const data = await res.json()
      if (res.ok && data.simulation) {
        setSelectedSim((prev) =>
          prev
            ? {
                ...prev,
                status_zinix: data.simulation.status || prev.status_zinix,
                progress: data.simulation.progress || prev.progress,
                results: data.simulation.results || prev.results,
              }
            : prev
        )
      }
    } catch {}
    setRefreshingDetail(false)
  }

  const getMainStatusBadge = (status: ZinixSimItem["status_geral"]) => {
    if (status === "aprovado") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Com Oferta
        </span>
      )
    }
    if (status === "processando") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5" />
          Processando
        </span>
      )
    }
    if (status === "falha") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
          <AlertCircle className="w-3.5 h-3.5" />
          Precisa Ajuste
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
        <XCircle className="w-3.5 h-3.5" />
        Sem Oferta
      </span>
    )
  }

  if (!enabled) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-8 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
            <h2 className="text-lg font-bold text-gray-900">Módulo Simulações 2 Indisponível</h2>
            <p className="text-sm text-gray-600">{errorMessage}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (storePendente) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <Card className="border-indigo-200 bg-indigo-50/30">
          <CardContent className="p-8 text-center space-y-3">
            <Building2 className="w-10 h-10 text-indigo-600 mx-auto" />
            <h2 className="text-lg font-bold text-gray-900">Integração Bancária Pendente</h2>
            <p className="text-sm text-gray-600">
              A loja <strong>{clienteNome}</strong> ainda não possui o ID da loja bancária vinculado. Solicite ao administrador para vincular nas configurações do cliente.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-violet-600 text-white rounded-xl shadow-sm">
              <Calculator className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Simulações 2</h1>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 border border-violet-200">
              Zinix
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Histórico exclusivo de simulações bancárias de{" "}
            <strong className="text-gray-700">{clienteNome || "sua loja"}</strong>.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => fetchSimulations(cursorStack[currentPageIdx], true)}
          disabled={refreshing || loading}
          className="gap-2 bg-white cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setOfertaFilter("todos")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            ofertaFilter === "todos"
              ? "border-violet-500 ring-2 ring-violet-100"
              : "border-gray-200 hover:border-violet-300"
          }`}
        >
          <span className="text-xs font-semibold text-gray-500">Total (página)</span>
          <p className="text-2xl font-bold text-gray-900 mt-1.5">{resumo.total}</p>
          <p className="text-[11px] text-gray-400">Simulações listadas</p>
        </button>

        <button
          type="button"
          onClick={() => setOfertaFilter(ofertaFilter === "aprovadas" ? "todos" : "aprovadas")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            ofertaFilter === "aprovadas"
              ? "border-emerald-500 ring-2 ring-emerald-100"
              : "border-gray-200 hover:border-emerald-300"
          }`}
        >
          <span className="text-xs font-semibold text-gray-500">Com Oferta</span>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5">{resumo.aprovadas}</p>
          <p className="text-[11px] text-gray-400">Pelo menos 1 banco aprovou</p>
        </button>

        <button
          type="button"
          onClick={() => setOfertaFilter(ofertaFilter === "reprovadas" ? "todos" : "reprovadas")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            ofertaFilter === "reprovadas"
              ? "border-red-500 ring-2 ring-red-100"
              : "border-gray-200 hover:border-red-300"
          }`}
        >
          <span className="text-xs font-semibold text-gray-500">Sem Oferta</span>
          <p className="text-2xl font-bold text-red-600 mt-1.5">{resumo.reprovadas}</p>
          <p className="text-[11px] text-gray-400">Recusadas / sem condição</p>
        </button>

        <button
          type="button"
          onClick={() => setOfertaFilter(ofertaFilter === "processando" ? "todos" : "processando")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            ofertaFilter === "processando"
              ? "border-amber-500 ring-2 ring-amber-100"
              : "border-gray-200 hover:border-amber-300"
          }`}
        >
          <span className="text-xs font-semibold text-gray-500">Processando</span>
          <p className="text-2xl font-bold text-amber-600 mt-1.5">{resumo.processando}</p>
          <p className="text-[11px] text-gray-400">Aguardando bancos</p>
        </button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setAppliedSearch(searchInput)
            }}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por nome do cliente, CPF, telefone, veículo ou ID..."
                className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-100 outline-none"
              />
            </div>
            <Button type="submit" className="bg-violet-600 hover:bg-violet-700 text-white cursor-pointer">
              Buscar
            </Button>
            {appliedSearch && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchInput("")
                  setAppliedSearch("")
                }}
                className="cursor-pointer"
              >
                Limpar
              </Button>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: "Período Total" },
                { id: "hoje", label: "Hoje" },
                { id: "7d", label: "7 dias" },
                { id: "30d", label: "30 dias" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  periodPreset === p.id
                    ? "bg-violet-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-gray-500 font-medium">De:</span>
            <input
              type="date"
              value={dataInicio}
              onChange={(e) => {
                setPeriodPreset("custom")
                setDataInicio(e.target.value)
              }}
              className="rounded-md border border-gray-300 px-2 py-1 text-xs"
            />
            <span className="text-gray-500 font-medium">Até:</span>
            <input
              type="date"
              value={dataFim}
              onChange={(e) => {
                setPeriodPreset("custom")
                setDataFim(e.target.value)
              }}
              className="rounded-md border border-gray-300 px-2 py-1 text-xs"
            />
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Lista de Simulações */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 rounded-xl bg-white border border-gray-200 animate-pulse" />
          ))}
        </div>
      ) : simulations.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center space-y-2">
          <Calculator className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-sm font-semibold text-gray-700">Nenhuma simulação encontrada</p>
          <p className="text-xs text-gray-400">
            Ajuste os filtros de período/busca ou aguarde novas simulações desta loja.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {simulations.map((sim) => {
            const waUrl = getWhatsAppUrl(sim.telefone)
            return (
              <div
                key={sim.id}
                className="bg-white rounded-xl border border-gray-200 p-5 hover:border-violet-300 hover:shadow-sm transition-all"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Esquerda: Lead + Veículo + Metadados */}
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {getMainStatusBadge(sim.status_geral)}
                      <span className="text-xs text-gray-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDateTime(sim.created_at, sim.data_simulacao)}
                      </span>
                      <span className="text-[11px] font-mono text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                        #{sim.id.slice(0, 8)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <User className="w-4 h-4 text-violet-600 shrink-0" />
                        {sim.nome_cliente || "Cliente não identificado (simulação direta)"}
                      </h3>
                      {sim.cpf_cnpj && (
                        <span className="text-xs text-gray-500 flex items-center gap-1 font-mono">
                          <FileText className="w-3.5 h-3.5 text-gray-400" />
                          {formatCpfCnpj(sim.cpf_cnpj)}
                        </span>
                      )}
                      {sim.telefone && (
                        waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {formatPhoneDisplay(sim.telefone)}
                          </a>
                        ) : (
                          <span className="text-xs text-gray-500 flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-gray-400" />
                            {formatPhoneDisplay(sim.telefone)}
                          </span>
                        )
                      )}
                    </div>

                    {sim.veiculo && (
                      <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{sim.veiculo}</span>
                        {sim.placa && (
                          <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                            {sim.placa}
                          </span>
                        )}
                      </p>
                    )}

                    {/* Pills de bancos consultados */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {sim.bancos_resumo.map((b) => (
                        <span
                          key={b.code}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                            b.tem_oferta
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : b.status === "failed" || b.status === "timed_out"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-gray-50 text-gray-600 border-gray-200"
                          }`}
                        >
                          <Landmark className="w-3 h-3" />
                          {b.name}
                          {b.tem_oferta ? ` (${b.total_ofertas})` : " • Sem oferta"}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Direita: Melhor Oferta + Botão Detalhes */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[240px]">
                    {sim.melhor_parcela ? (
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-left lg:text-right w-full sm:w-auto lg:w-full">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                          Menor parcela • {sim.melhor_parcela.bank_name}
                        </span>
                        <span className="text-base font-extrabold text-emerald-900 block">
                          {sim.melhor_parcela.installments}x de{" "}
                          {formatCurrency(sim.melhor_parcela.installment_value_cents)}
                        </span>
                        <span className="text-[11px] text-emerald-700 block">
                          Entrada: {formatCurrency(sim.melhor_parcela.down_payment_cents)}
                          {sim.melhor_parcela.monthly_rate !== null
                            ? ` • ${formatRate(sim.melhor_parcela.monthly_rate)}`
                            : ""}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-left lg:text-right w-full sm:w-auto lg:w-full">
                        <span className="text-[11px] font-semibold text-gray-600 block">
                          {sim.total_bancos} banco(s) consultado(s)
                        </span>
                        {sim.valor_entrada_centavos !== null && (
                          <span className="text-[11px] text-gray-500 block">
                            Entrada informada: {formatCurrency(sim.valor_entrada_centavos)}
                          </span>
                        )}
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSelectedSim(sim)
                        setModalOpen(true)
                      }}
                      className="gap-1.5 text-xs font-semibold border-violet-200 text-violet-700 hover:bg-violet-50 cursor-pointer w-full sm:w-auto lg:w-full"
                    >
                      Ver Detalhes Completos
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}

          {/* Paginação por cursor */}
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={currentPageIdx === 0 || loading}
              onClick={handlePrevPage}
              className="gap-1.5 bg-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Página Anterior
            </Button>

            <span className="text-xs text-gray-500 font-medium">
              Página {currentPageIdx + 1}
            </span>

            <Button
              type="button"
              variant="outline"
              disabled={!hasMore || !nextCursor || loading}
              onClick={handleNextPage}
              className="gap-1.5 bg-white cursor-pointer"
            >
              Próxima Página
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Modal de Detalhes Completos da Simulação */}
      {modalOpen && selectedSim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Cabeçalho Modal */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-gray-900">
                    {selectedSim.nome_cliente || "Detalhes da Simulação"}
                  </h2>
                  {getMainStatusBadge(selectedSim.status_geral)}
                </div>
                <p className="text-xs text-gray-500 mt-0.5 font-mono">
                  ID: {selectedSim.id} • {formatDateTime(selectedSim.created_at, selectedSim.data_simulacao)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRefreshSelectedDetail}
                  disabled={refreshingDetail}
                  className="gap-1.5 text-xs cursor-pointer"
                >
                  {refreshingDetail ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Atualizar
                </Button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Conteúdo Modal */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Resumo Lead e Veículo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-gray-50 border border-gray-200/80 text-xs">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Cliente
                  </p>
                  <p className="font-bold text-gray-900 text-sm">
                    {selectedSim.nome_cliente || "Não informado no log local"}
                  </p>
                  {selectedSim.cpf_cnpj && (
                    <p className="text-gray-600 font-mono">
                      CPF/CNPJ: {formatCpfCnpj(selectedSim.cpf_cnpj)}
                    </p>
                  )}
                  {selectedSim.telefone && (
                    <div className="pt-0.5">
                      {getWhatsAppUrl(selectedSim.telefone) ? (
                        <a
                          href={getWhatsAppUrl(selectedSim.telefone)!}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {formatPhoneDisplay(selectedSim.telefone)} (Abrir WhatsApp)
                        </a>
                      ) : (
                        <span className="text-gray-600">{formatPhoneDisplay(selectedSim.telefone)}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Veículo e Valores
                  </p>
                  <p className="font-bold text-gray-900 text-sm">
                    {selectedSim.veiculo || "Veículo não registrado"}
                  </p>
                  {selectedSim.valor_veiculo_centavos !== null && (
                    <p className="text-gray-600">
                      Valor estimado:{" "}
                      <strong>{formatCurrency(selectedSim.valor_veiculo_centavos)}</strong>
                    </p>
                  )}
                  {selectedSim.valor_entrada_centavos !== null && (
                    <p className="text-gray-600">
                      Entrada:{" "}
                      <strong>{formatCurrency(selectedSim.valor_entrada_centavos)}</strong>
                    </p>
                  )}
                </div>
              </div>

              {/* Resultados por Banco */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Resultados por Banco ({selectedSim.results.length})
                </h3>

                {selectedSim.results.length === 0 ? (
                  <p className="text-sm text-gray-500 py-4 text-center">
                    Nenhum banco retornou resultado ainda para esta simulação.
                  </p>
                ) : (
                  selectedSim.results.map((bankRes) => {
                    const conds = (bankRes.conditions || []).filter(
                      (c) => c.installments && c.installment_value_cents > 0
                    )
                    const temOferta = conds.length > 0

                    // Agrupa parcelas por valor de entrada (regra oficial do SDK Zinix)
                    const gruposMap = new Map<
                      string,
                      {
                        entrada: number | null
                        financiado: number | null
                        parcelas: typeof conds
                      }
                    >()
                    for (const c of conds) {
                      const key = String(c.down_payment_cents ?? "none")
                      if (!gruposMap.has(key)) {
                        gruposMap.set(key, {
                          entrada: c.down_payment_cents ?? null,
                          financiado: c.financed_amount_cents ?? null,
                          parcelas: [],
                        })
                      }
                      gruposMap.get(key)!.parcelas.push(c)
                    }
                    const grupos = Array.from(gruposMap.values()).map((g) => ({
                      ...g,
                      parcelas: g.parcelas.sort((a, b) => a.installments - b.installments),
                    }))

                    const uniqueIssues = Array.from(
                      new Set((bankRes.issues || []).map((i) => i.message).filter(Boolean))
                    )

                    return (
                      <div
                        key={bankRes.bank}
                        className={`rounded-xl border p-4 space-y-3 ${
                          temOferta
                            ? "border-emerald-200 bg-emerald-50/20"
                            : "border-gray-200 bg-gray-50/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Landmark
                              className={`w-4 h-4 ${
                                temOferta ? "text-emerald-600" : "text-gray-400"
                              }`}
                            />
                            <h4 className="text-sm font-bold text-gray-900">
                              {getBankDisplayName(bankRes.bank)}
                            </h4>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                              temOferta
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-red-50 text-red-700 border-red-200"
                            }`}
                          >
                            {temOferta ? `${conds.length} opção(ões) aprovada(s)` : "Sem oferta"}
                          </span>
                        </div>

                        {temOferta ? (
                          <div className="space-y-3">
                            {grupos.map((g, gIdx) => (
                              <div
                                key={gIdx}
                                className="bg-white rounded-lg border border-emerald-100 p-3 space-y-2"
                              >
                                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 pb-2 border-b border-gray-100">
                                  <span>
                                    Entrada:{" "}
                                    <strong className="text-gray-900">
                                      {formatCurrency(g.entrada)}
                                    </strong>
                                  </span>
                                  <span>
                                    Valor Financiado:{" "}
                                    <strong className="text-gray-900">
                                      {formatCurrency(g.financiado)}
                                    </strong>
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {g.parcelas.map((p, pIdx) => {
                                    const fd = p.financial_details
                                    return (
                                      <div
                                        key={p.condition_id || pIdx}
                                        className="rounded-lg border border-gray-200/80 bg-gray-50/60 p-2.5 space-y-1"
                                      >
                                        <div className="flex items-center justify-between">
                                          <span className="text-sm font-extrabold text-emerald-800">
                                            {p.installments}x de{" "}
                                            {formatCurrency(p.installment_value_cents)}
                                          </span>
                                          {fd?.include_financial_protection_insurance && (
                                            <span
                                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded"
                                              title="Seguro prestamista incluso"
                                            >
                                              <ShieldCheck className="w-3 h-3" />
                                              Seguro
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                                          {p.monthly_rate !== null && (
                                            <span>
                                              Taxa: <strong>{formatRate(p.monthly_rate)}</strong>
                                              {p.monthly_rate_estimated ? " (est.)" : ""}
                                            </span>
                                          )}
                                          {fd?.cet_monthly !== null && fd?.cet_monthly !== undefined && (
                                            <span>
                                              CET: <strong>{formatRate(fd.cet_monthly)}</strong>
                                            </span>
                                          )}
                                          {fd?.cet_annually !== null && fd?.cet_annually !== undefined && (
                                            <span>
                                              CET anual: <strong>{formatRate(fd.cet_annually, "% a.a.")}</strong>
                                            </span>
                                          )}
                                          {fd?.credit_condition_return_percentage !== null &&
                                            fd?.credit_condition_return_percentage !== undefined && (
                                              <span>
                                                Retorno: <strong>{fd.credit_condition_return_percentage}%</strong>
                                              </span>
                                            )}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-gray-600 space-y-1">
                            {uniqueIssues.length > 0 ? (
                              uniqueIssues.map((msg, idx) => (
                                <p key={idx} className="flex items-start gap-1.5">
                                  <span className="text-red-500">•</span>
                                  <span>{msg}</span>
                                </p>
                              ))
                            ) : (
                              <p className="text-gray-500">
                                {bankRes.error?.message || "Nenhuma oferta retornada por este banco."}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
