"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import {
  Landmark,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldAlert,
  KeyRound,
  Eye,
  EyeOff,
  Info,
  X,
  Lock,
  ArrowRight,
  Loader2,
  Building2,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type {
  ZinixBankUnified,
  ZinixBankConfigurationField,
} from "@/lib/zinix/api"

type StatusFilter = "todos" | "conectados" | "com_erro" | "em_validacao" | "disponiveis"

// Bancos que operam de forma simplificada (apenas credenciais principais + retorno opcional)
const SIMPLIFIED_BANK_PRIMARY_KEYS: Record<string, string[]> = {
  pan: ["usuario", "senha", "retorno_percentual"],
  bradesco: ["login", "senha", "retorno_percentual"],
  bv: ["login", "cpf_agente", "senha"],
}

interface ZinixBanksResumo {
  total: number
  conectados: number
  com_erro: number
  em_validacao: number
  desativados: number
  disponiveis: number
}

export default function Bancos2Page() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [storePendente, setStorePendente] = useState(false)
  const [clienteNome, setClienteNome] = useState("")
  const [lojaInfo, setLojaInfo] = useState<{
    legal_name?: string
    trade_name?: string | null
    cnpj?: string
  } | null>(null)
  const [bancos, setBancos] = useState<ZinixBankUnified[]>([])
  const [resumo, setResumo] = useState<ZinixBanksResumo>({
    total: 0,
    conectados: 0,
    com_erro: 0,
    em_validacao: 0,
    desativados: 0,
    disponiveis: 0,
  })
  const [ultimaSync, setUltimaSync] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos")

  // Modal de conexão / edição
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedBank, setSelectedBank] = useState<ZinixBankUnified | null>(null)
  const [fieldsLoading, setFieldsLoading] = useState(false)
  const [fields, setFields] = useState<ZinixBankConfigurationField[]>([])
  const [configuredSecrets, setConfiguredSecrets] = useState<string[]>([])
  const [formValues, setFormValues] = useState<Record<string, string>>({})
  const [showSecret, setShowSecret] = useState<Record<string, boolean>>({})
  const [showAdvancedFields, setShowAdvancedFields] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const { primaryFields, advancedFields } = useMemo(() => {
    const bankCode = selectedBank?.code?.toLowerCase() || ""
    const simplifiedKeys = SIMPLIFIED_BANK_PRIMARY_KEYS[bankCode]
    if (!simplifiedKeys) {
      return { primaryFields: fields, advancedFields: [] as ZinixBankConfigurationField[] }
    }
    const primary: ZinixBankConfigurationField[] = []
    for (const k of simplifiedKeys) {
      const found = fields.find((f) => f.key === k)
      if (found) primary.push(found)
    }
    const advanced = fields
      .filter((f) => !simplifiedKeys.includes(f.key))
      .map((f) => ({ ...f, optional: true }))
    return {
      primaryFields: primary.length > 0 ? primary : fields,
      advancedFields: primary.length > 0 ? advanced : [],
    }
  }, [fields, selectedBank])

  const fetchBancos = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setErrorMessage(null)

    try {
      const res = await fetch("/api/zinix/bancos", { cache: "no-store" })
      const data = await res.json()

      if (res.status === 403) {
        setEnabled(false)
        setErrorMessage(data.error || "Módulo Bancos 2 não habilitado para esta loja.")
        return
      }

      if (data.pendente) {
        setEnabled(true)
        setStorePendente(true)
        setClienteNome(data.cliente_nome || "")
        return
      }

      if (!res.ok) {
        throw new Error(data.error || "Erro ao consultar bancos.")
      }

      setEnabled(true)
      setStorePendente(false)
      setClienteNome(data.cliente_nome || "")
      setLojaInfo(data.loja || null)
      setBancos(data.bancos || [])
      setResumo(
        data.resumo || {
          total: (data.bancos || []).length,
          conectados: 0,
          com_erro: 0,
          em_validacao: 0,
          desativados: 0,
          disponiveis: 0,
        }
      )
      setUltimaSync(data.ultima_sincronizacao || new Date().toISOString())
    } catch (err: any) {
      setErrorMessage(err?.message || "Não foi possível carregar os bancos.")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchBancos()
  }, [fetchBancos])

  const openBankModal = async (bank: ZinixBankUnified) => {
    setSelectedBank(bank)
    setModalOpen(true)
    setFieldsLoading(true)
    setFields([])
    setConfiguredSecrets(bank.configured_secret_fields || [])
    setFormValues({})
    setShowSecret({})
    setShowAdvancedFields(false)
    setSaveSuccess(null)
    setSaveError(null)

    try {
      const res = await fetch(`/api/zinix/bancos/${encodeURIComponent(bank.code)}/fields`, {
        cache: "no-store",
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Erro ao carregar formulário do banco.")
      }
      const schemaFields: ZinixBankConfigurationField[] = data.fields || []
      setFields(schemaFields)
      setConfiguredSecrets(data.configured_secret_fields || bank.configured_secret_fields || [])

      const initial: Record<string, string> = {}
      const savedConfig = data.current_configuration || bank.configuration || {}
      for (const f of schemaFields) {
        if (!f.sensitive && savedConfig[f.key] !== undefined && savedConfig[f.key] !== null) {
          initial[f.key] = String(savedConfig[f.key])
        } else {
          initial[f.key] = ""
        }
      }
      setFormValues(initial)
    } catch (err: any) {
      setSaveError(err?.message || "Não foi possível carregar os campos deste banco.")
    } finally {
      setFieldsLoading(false)
    }
  }

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBank) return

    // Validação amigável apenas dos campos principais obrigatórios (quando ainda não salvos)
    const missing: string[] = []
    for (const f of primaryFields) {
      if (f.optional) continue
      const val = (formValues[f.key] || "").trim()
      const alreadySavedSecret = f.sensitive && configuredSecrets.includes(f.key)
      if (!val && !alreadySavedSecret) {
        missing.push(f.label)
      }
    }
    if (missing.length > 0) {
      setSaveError(`Preencha os campos obrigatórios: ${missing.join(", ")}`)
      return
    }

    setSaving(true)
    setSaveError(null)
    setSaveSuccess(null)

    try {
      const res = await fetch(
        `/api/zinix/bancos/${encodeURIComponent(selectedBank.code)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requested: true,
            values: formValues,
          }),
        }
      )
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erro ao salvar credenciais do banco.")
      }

      setSaveSuccess(data.message || "Credenciais salvas com sucesso!")
      await fetchBancos(true)
    } catch (err: any) {
      setSaveError(err?.message || "Não foi possível salvar os dados do banco.")
    } finally {
      setSaving(false)
    }
  }

  const filteredBancos = useMemo(() => {
    return bancos.filter((b) => {
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase()
        if (!b.name.toLowerCase().includes(q) && !b.code.toLowerCase().includes(q)) {
          return false
        }
      }
      if (statusFilter === "conectados") {
        return b.status === "active" && b.enabled_for_simulation
      }
      if (statusFilter === "com_erro") {
        return b.status === "error" || b.health === "credential_error"
      }
      if (statusFilter === "em_validacao") {
        return b.status === "pending" || b.status === "validating"
      }
      if (statusFilter === "disponiveis") {
        return b.status === "not_configured" || !b.configured || b.status === "disabled"
      }
      return true
    })
  }, [bancos, searchTerm, statusFilter])

  const getStatusBadge = (b: ZinixBankUnified) => {
    if (b.status === "active" && b.enabled_for_simulation) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Conectado
        </span>
      )
    }
    if (b.status === "error" || b.health === "credential_error") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
          <XCircle className="w-3.5 h-3.5" />
          Erro de Credencial
        </span>
      )
    }
    if (b.status === "validating" || b.status === "pending") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5" />
          {b.status === "validating" ? "Em Validação" : "Pendente"}
        </span>
      )
    }
    if (b.status === "disabled") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
          Desativado
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
        Não Conectado
      </span>
    )
  }

  const formatDate = (iso?: string | null) => {
    if (!iso) return null
    try {
      return new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return null
    }
  }

  if (!enabled) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-8 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
            <h2 className="text-lg font-bold text-gray-900">Módulo Bancos 2 Indisponível</h2>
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
              <Landmark className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Bancos 2</h1>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Gerencie os bancos conectados e credenciais de financiamento de{" "}
            <strong className="text-gray-700">
              {lojaInfo?.trade_name || lojaInfo?.legal_name || clienteNome}
            </strong>
            {lojaInfo?.cnpj ? ` • CNPJ ${lojaInfo.cnpj}` : ""}.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {ultimaSync && (
            <span className="text-xs text-gray-400 hidden md:inline">
              Atualizado às {new Date(ultimaSync).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          <Button
            variant="outline"
            onClick={() => fetchBancos(true)}
            disabled={refreshing || loading}
            className="gap-2 bg-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "conectados" ? "todos" : "conectados")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            statusFilter === "conectados"
              ? "border-emerald-500 ring-2 ring-emerald-100"
              : "border-gray-200 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Conectados</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2">{resumo.conectados}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Ativos para simulação</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "com_erro" ? "todos" : "com_erro")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            statusFilter === "com_erro"
              ? "border-red-500 ring-2 ring-red-100"
              : "border-gray-200 hover:border-red-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Com Erro</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold text-red-600 mt-2">{resumo.com_erro}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Precisam reconectar</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "em_validacao" ? "todos" : "em_validacao")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            statusFilter === "em_validacao"
              ? "border-amber-500 ring-2 ring-amber-100"
              : "border-gray-200 hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Em Validação</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-2">{resumo.em_validacao}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Aguardando ativação</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "disponiveis" ? "todos" : "disponiveis")}
          className={`text-left p-4 rounded-xl border bg-white transition-all cursor-pointer ${
            statusFilter === "disponiveis"
              ? "border-violet-500 ring-2 ring-violet-100"
              : "border-gray-200 hover:border-violet-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Não Conectados</span>
            <KeyRound className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-gray-800 mt-2">{resumo.disponiveis}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Disponíveis para conectar</p>
        </button>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-gray-200">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar banco (ex: BV, C6, Santander, Pan)..."
            className="pl-9 bg-gray-50/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "todos", label: `Todos (${resumo.total})` },
              { id: "conectados", label: `Conectados (${resumo.conectados})` },
              { id: "com_erro", label: `Com Erro (${resumo.com_erro})` },
              { id: "em_validacao", label: `Em Validação (${resumo.em_validacao})` },
              { id: "disponiveis", label: `Disponíveis (${resumo.disponiveis})` },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-violet-600 text-white shadow-xs"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Grid de Bancos */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 rounded-xl bg-white border border-gray-200 animate-pulse p-5" />
          ))}
        </div>
      ) : filteredBancos.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500 text-sm">
          Nenhum banco encontrado para o filtro selecionado.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBancos.map((bank) => {
            const isConnected = bank.status === "active" && bank.enabled_for_simulation
            const isError = bank.status === "error" || bank.health === "credential_error"
            const retorno = bank.configuration?.retorno_percentual

            return (
              <div
                key={bank.code}
                className={`rounded-xl border bg-white p-5 flex flex-col justify-between gap-4 transition-all hover:shadow-md ${
                  isError
                    ? "border-red-200 bg-red-50/10"
                    : isConnected
                    ? "border-emerald-200/80"
                    : "border-gray-200"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                          isConnected
                            ? "bg-emerald-100 text-emerald-700"
                            : isError
                            ? "bg-red-100 text-red-700"
                            : "bg-violet-50 text-violet-700"
                        }`}
                      >
                        {bank.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-gray-900">{bank.name}</h3>
                        <span className="text-[11px] font-mono text-gray-400">{bank.code}</span>
                      </div>
                    </div>
                    {getStatusBadge(bank)}
                  </div>

                  {/* Alerta de erro de credencial */}
                  {isError && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200/80 text-[11px] text-red-700 leading-relaxed">
                      {bank.message || "Falha de credencial bancária. Atualize o login e senha deste banco."}
                    </div>
                  )}

                  {/* Metadados do banco conectado / configurado */}
                  {bank.configured && !isError && (
                    <div className="space-y-1 text-xs text-gray-500">
                      {retorno && (
                        <p>
                          Retorno comercial:{" "}
                          <strong className="text-gray-800">{retorno}%</strong>
                        </p>
                      )}
                      {bank.configured_secret_fields.length > 0 && (
                        <p className="text-[11px] text-gray-400">
                          Credenciais salvas: {bank.configured_secret_fields.join(", ")}
                        </p>
                      )}
                      {bank.last_observed_at && (
                        <p className="text-[11px] text-gray-400">
                          Última simulação: {formatDate(bank.last_observed_at)}
                        </p>
                      )}
                    </div>
                  )}

                  {!bank.configured && (
                    <p className="text-xs text-gray-400 leading-relaxed">
                      Banco disponível para integração. Informe as credenciais do portal bancário da loja para habilitar.
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={() => openBankModal(bank)}
                  variant={isError ? "destructive" : isConnected ? "outline" : "default"}
                  className={`w-full gap-2 text-xs font-semibold cursor-pointer ${
                    !isError && !isConnected ? "bg-violet-600 hover:bg-violet-700 text-white" : ""
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {isError
                    ? "Corrigir Credenciais"
                    : bank.configured
                    ? "Editar Credenciais / Retorno"
                    : "Conectar Banco"}
                  <ArrowRight className="w-3.5 h-3.5 ml-auto" />
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Dinâmico de Conexão / Edição de Banco */}
      {modalOpen && selectedBank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            {/* Topo do modal */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-100 text-violet-700 rounded-xl">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    {selectedBank.configured ? `Configurar ${selectedBank.name}` : `Conectar ${selectedBank.name}`}
                  </h2>
                  <p className="text-xs text-gray-500">
                    Campos oficiais exigidos pela instituição ({selectedBank.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Corpo do modal */}
            <form onSubmit={handleSaveBank} className="flex-1 overflow-y-auto p-6 space-y-4">
              {fieldsLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
                  <span>Carregando campos exigidos pelo {selectedBank.name}...</span>
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-violet-50/70 border border-violet-200/70 text-xs text-violet-900 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 leading-relaxed">
                      <p>
                        Ao cadastrar ou alterar credenciais (login/senha), o banco entra em{" "}
                        <strong>validação</strong> até ser ativado para simulações.
                      </p>
                      {selectedBank.configured && (
                        <p className="text-violet-700">
                          Campos já salvos podem ficar em branco se você quiser alterar apenas o{" "}
                          <strong>Retorno em %</strong> sem perder a validação atual.
                        </p>
                      )}
                    </div>
                  </div>

                  {(showAdvancedFields ? [...primaryFields, ...advancedFields] : primaryFields).map((field) => {
                    const isSavedSecret =
                      field.sensitive && configuredSecrets.includes(field.key)
                    const isPasswordInput =
                      field.type === "password" ||
                      field.key.toLowerCase().includes("senha") ||
                      field.key.toLowerCase().includes("password")
                    const revealed = Boolean(showSecret[field.key])

                    return (
                      <div key={field.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-gray-800 flex items-center gap-1.5">
                            {field.sensitive && <Lock className="w-3 h-3 text-amber-600" />}
                            {field.label}
                            {!field.optional && !isSavedSecret && (
                              <span className="text-red-500">*</span>
                            )}
                          </label>
                          <div className="flex items-center gap-1.5">
                            {isSavedSecret && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Já salvo
                              </span>
                            )}
                            {field.optional && (
                              <span className="text-[10px] text-gray-400 font-medium">Opcional</span>
                            )}
                          </div>
                        </div>

                        <div className="relative">
                          <input
                            type={isPasswordInput && !revealed ? "password" : "text"}
                            value={formValues[field.key] || ""}
                            onChange={(e) =>
                              setFormValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={
                              isSavedSecret
                                ? "•••••••• (deixe em branco para manter o salvo)"
                                : field.placeholder || `Informe ${field.label.toLowerCase()}`
                            }
                            className="block w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100 outline-none pr-10"
                          />
                          {isPasswordInput && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowSecret((prev) => ({
                                  ...prev,
                                  [field.key]: !prev[field.key],
                                }))
                              }
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                            >
                              {revealed ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}

                  {advancedFields.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAdvancedFields((v) => !v)}
                        className="text-xs font-semibold text-violet-600 hover:text-violet-800 hover:underline cursor-pointer"
                      >
                        {showAdvancedFields
                          ? "Ocultar campos avançados"
                          : `Mostrar campos avançados opcionais (${advancedFields.length})`}
                      </button>
                    </div>
                  )}

                  {saveError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{saveError}</span>
                    </div>
                  )}

                  {saveSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{saveSuccess}</span>
                    </div>
                  )}
                </>
              )}

              {/* Rodapé */}
              <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="cursor-pointer"
                >
                  Fechar
                </Button>
                <Button
                  type="submit"
                  disabled={saving || fieldsLoading || fields.length === 0}
                  className="bg-violet-600 hover:bg-violet-700 text-white gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Salvar Credenciais
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
