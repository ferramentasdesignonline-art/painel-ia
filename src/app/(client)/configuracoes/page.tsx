"use client"

import { useEffect, useState } from "react"
import {
  Sparkles,
  MapPin,
  Clock,
  Globe,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react"

type DiaChave = "segunda" | "terca" | "quarta" | "quinta" | "sexta" | "sabado" | "domingo"

interface DiaConfig {
  modo: "24h" | "horario" | "desativado"
  inicio: string
  fim: string
}

const DIAS_SEMANA: { chave: DiaChave; label: string; proximo: string }[] = [
  { chave: "segunda", label: "Segunda-feira", proximo: "Terça-feira" },
  { chave: "terca", label: "Terça-feira", proximo: "Quarta-feira" },
  { chave: "quarta", label: "Quarta-feira", proximo: "Quinta-feira" },
  { chave: "quinta", label: "Quinta-feira", proximo: "Sexta-feira" },
  { chave: "sexta", label: "Sexta-feira", proximo: "Sábado" },
  { chave: "sabado", label: "Sábado", proximo: "Domingo" },
  { chave: "domingo", label: "Domingo", proximo: "Segunda-feira" },
]

const DEFAULT_DIAS_RESPOSTA: Record<DiaChave, DiaConfig> = {
  segunda: { modo: "horario", inicio: "18:00", fim: "08:00" },
  terca: { modo: "horario", inicio: "18:00", fim: "08:00" },
  quarta: { modo: "horario", inicio: "18:00", fim: "08:00" },
  quinta: { modo: "horario", inicio: "18:00", fim: "08:00" },
  sexta: { modo: "horario", inicio: "18:00", fim: "08:00" },
  sabado: { modo: "horario", inicio: "14:00", fim: "23:59" },
  domingo: { modo: "24h", inicio: "00:00", fim: "08:00" },
}

function parseDiasResposta(raw: any): Record<DiaChave, DiaConfig> {
  if (!raw) return DEFAULT_DIAS_RESPOSTA
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw
    if (!obj || typeof obj !== "object") return DEFAULT_DIAS_RESPOSTA
    const result = { ...DEFAULT_DIAS_RESPOSTA }
    for (const d of DIAS_SEMANA) {
      if (obj[d.chave] && typeof obj[d.chave] === "object") {
        result[d.chave] = {
          modo: obj[d.chave].modo || "horario",
          inicio: obj[d.chave].inicio || "18:00",
          fim: obj[d.chave].fim || "08:00",
        }
      }
    }
    return result
  } catch {
    return DEFAULT_DIAS_RESPOSTA
  }
}

export default function ConfiguracoesPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [savedMsg, setSavedMsg] = useState("")

  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [nomeAgente, setNomeAgente] = useState("")
  const [identificarComoIa, setIdentificarComoIa] = useState(true)
  const [instagram, setInstagram] = useState("")
  const [site, setSite] = useState("")
  const [endereco, setEndereco] = useState("")
  const [horarioFuncionamento, setHorarioFuncionamento] = useState("")
  const [iaDiasResposta, setIaDiasResposta] = useState<Record<DiaChave, DiaConfig>>(DEFAULT_DIAS_RESPOSTA)

  useEffect(() => {
    fetch("/api/client/configuracoes")
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Erro ao carregar configurações")
        setNomeEmpresa(data.nome_empresa || "")
        setNomeAgente(data.nome_agente || "")
        setIdentificarComoIa(data.identificar_como_ia !== false)
        setInstagram(data.instagram || "")
        setSite(data.site || "")
        setEndereco(data.endereco || "")
        setHorarioFuncionamento(data.horario_funcionamento || "")
        setIaDiasResposta(parseDiasResposta(data.ia_dias_resposta))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setSavedMsg("")

    if (!nomeAgente.trim()) {
      setError("Informe o nome da atendente IA.")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome_agente: nomeAgente.trim(),
          identificar_como_ia: identificarComoIa,
          instagram: instagram.trim(),
          site: site.trim(),
          endereco: endereco.trim(),
          horario_funcionamento: horarioFuncionamento.trim(),
          ia_dias_resposta: iaDiasResposta,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao salvar configurações")
      setSavedMsg("Configurações salvas e prompt da IA atualizado com sucesso!")
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[50vh] text-slate-500 text-sm gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
        Carregando configurações...
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Configurações da IA & Loja</h1>
          <p className="text-xs text-slate-500">
            Ajuste os dados da {nomeEmpresa || "sua concessionária"} e o comportamento da sua atendente virtual.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identidade da IA */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Identidade da Atendente IA</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da IA *</label>
              <input
                type="text"
                value={nomeAgente}
                onChange={(e) => setNomeAgente(e.target.value)}
                placeholder="Ex: Sofia, Ana, Carlos..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="pr-3">
                <p className="text-xs font-bold text-slate-800">Identificar-se como Assistente Virtual</p>
                <p className="text-[11px] text-slate-500">
                  {identificarComoIa
                    ? "Ativado: a IA pode informar que é uma assistente virtual."
                    : "Desativado: a IA atende de forma natural sem dizer que é robô."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIdentificarComoIa((v) => !v)}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                  identificarComoIa ? "bg-indigo-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`block w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                    identificarComoIa ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Dados da Loja */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin className="w-4 h-4 text-indigo-600" />
            <span>Informações da Loja</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Instagram</label>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@sualoja"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Site (opcional)</label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="https://www.sualoja.com.br"
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Endereço Completo</label>
              <input
                type="text"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, número, complemento, bairro, cidade - UF"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Horário de Funcionamento da Loja</label>
              <input
                type="text"
                value={horarioFuncionamento}
                onChange={(e) => setHorarioFuncionamento(e.target.value)}
                placeholder="Ex: Segunda a Sexta das 08h às 18h, Sábado das 08h às 14h"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Horários da IA */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>Horários que a IA Responde no WhatsApp</span>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Como funciona:</strong> se você colocar <strong>18:00 até 08:00</strong> na Segunda-feira, a IA assume das <strong>18h de Segunda até as 08h da manhã de Terça</strong> (fora do expediente da loja).
            </div>
          </div>

          <div className="space-y-2">
            {DIAS_SEMANA.map((dia) => {
              const cfg = iaDiasResposta[dia.chave]
              return (
                <div
                  key={dia.chave}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <span className="text-xs font-bold text-slate-800 w-32 shrink-0">{dia.label}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={cfg.modo}
                      onChange={(e) =>
                        setIaDiasResposta((p) => ({
                          ...p,
                          [dia.chave]: { ...p[dia.chave], modo: e.target.value as DiaConfig["modo"] },
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      <option value="horario">Horário específico</option>
                      <option value="24h">24 horas</option>
                      <option value="desativado">Não atender</option>
                    </select>

                    {cfg.modo === "horario" && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <span>das</span>
                        <input
                          type="time"
                          value={cfg.inicio}
                          onChange={(e) =>
                            setIaDiasResposta((p) => ({
                              ...p,
                              [dia.chave]: { ...p[dia.chave], inicio: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                        />
                        <span>às</span>
                        <input
                          type="time"
                          value={cfg.fim}
                          onChange={(e) =>
                            setIaDiasResposta((p) => ({
                              ...p,
                              [dia.chave]: { ...p[dia.chave], fim: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                        />
                        {cfg.fim < cfg.inicio && (
                          <span className="text-[10px] text-indigo-600 font-medium">
                            (até {dia.proximo})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? "Salvando..." : "Salvar Configurações"}
          </button>
        </div>
      </form>
    </div>
  )
}
