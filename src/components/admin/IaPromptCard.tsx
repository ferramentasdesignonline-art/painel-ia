"use client"

import { useMemo, useState } from "react"
import {
  FileText,
  Copy,
  Check,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Pencil,
  RefreshCw,
  Loader2,
  Car,
} from "lucide-react"
import {
  buildClientPrompt,
  countVehiclesInPrompt,
} from "@/lib/ia/prompt-formatter"

interface IaPromptCardProps {
  clienteId?: string | number
  mode: "padrao" | "personalizado"
  onChangeMode: (mode: "padrao" | "personalizado") => void
  promptValue: string
  onChangePromptValue: (val: string) => void
  clientPreviewData: {
    nome: string
    ia_nome: string
    ia_site: string
    ia_instagram: string
    ia_endereco: any
    ia_horarios: any
    ia_falar_assistente_virtual: boolean
  }
}

export function IaPromptCard({
  clienteId,
  mode,
  onChangeMode,
  promptValue,
  onChangePromptValue,
  clientPreviewData,
}: IaPromptCardProps) {
  const [showPreview, setShowPreview] = useState(false)
  const [copied, setCopied] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  const liveDefaultPreview = useMemo(() => {
    // Se já temos prompt salvo com veículos, extrai o JSON atual para mostrar uma prévia fiel
    let currentVehicles: any[] = []
    if (promptValue) {
      const m = promptValue.match(/<dados>([\s\S]*?)<\/dados>/)
      if (m) {
        try {
          const parsed = JSON.parse(m[1].trim())
          if (Array.isArray(parsed)) currentVehicles = parsed
        } catch {}
      }
    }
    return buildClientPrompt(clientPreviewData, currentVehicles)
  }, [clientPreviewData, promptValue])

  const activePrompt = mode === "padrao" ? liveDefaultPreview : (promptValue || liveDefaultPreview)
  const vehicleCount = useMemo(() => countVehiclesInPrompt(activePrompt), [activePrompt])
  const lineCount = activePrompt ? activePrompt.split("\n").length : 0

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activePrompt)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handleSwitchToPersonalizado = () => {
    if (!promptValue.trim()) {
      onChangePromptValue(liveDefaultPreview)
    }
    onChangeMode("personalizado")
  }

  const handleResetToDefault = () => {
    if (
      promptValue.trim() &&
      !window.confirm("Substituir o prompt personalizado pelo Prompt Padrão preenchido com os dados atuais deste cliente?")
    ) {
      return
    }
    onChangePromptValue(liveDefaultPreview)
  }

  const handleSyncWithStockNow = async () => {
    if (!clienteId) return
    setSyncing(true)
    setSyncMsg(null)
    try {
      const res = await fetch(`/api/admin/clientes/${clienteId}/prompt-sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...clientPreviewData,
          ia_prompt_modo: mode,
          ia_prompt: mode === "personalizado" ? promptValue : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Falha ao sincronizar prompt com estoque.")
      }
      if (data.ia_prompt) {
        onChangePromptValue(data.ia_prompt)
      }
      setSyncMsg({
        type: "ok",
        text: `Prompt atualizado e salvo no banco com ${data.total_veiculos ?? 0} veículo(s) ativos deste cliente!`,
      })
    } catch (err: any) {
      setSyncMsg({
        type: "err",
        text: err?.message || "Erro ao atualizar prompt.",
      })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="bg-white rounded-xl p-4 border border-indigo-200/80 shadow-2xs space-y-3.5">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="p-2 bg-indigo-600 text-white rounded-lg shrink-0 mt-0.5">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                Prompt Oficial da IA (Salvo por Cliente)
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  mode === "padrao"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {mode === "padrao" ? "Automático (Padrão)" : "Personalizado"}
              </span>
              {vehicleCount !== null && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Car className="w-3 h-3" />
                  {vehicleCount} veículo{vehicleCount === 1 ? "" : "s"} no prompt
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Salvo na coluna <code className="font-mono text-indigo-600">ia_prompt</code>. Preenche automaticamente nome da loja, agente, site, Instagram, endereço, horários, regra de assistente virtual e o estoque exclusivo deste cliente (mantendo as variáveis de data/hora do n8n intactas).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {clienteId && (
            <button
              type="button"
              onClick={handleSyncWithStockNow}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 shadow-2xs cursor-pointer"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Atualizar Estoque no Prompt
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 shadow-2xs cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-gray-500" />
                Copiar Prompt
              </>
            )}
          </button>
        </div>
      </div>

      {syncMsg && (
        <div
          className={`text-xs px-3 py-2 rounded-lg border ${
            syncMsg.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-700 border-red-200"
          }`}
        >
          {syncMsg.text}
        </div>
      )}

      {/* Seletor de Modo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onChangeMode("padrao")}
          className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
            mode === "padrao"
              ? "bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-300 shadow-2xs"
              : "bg-white border-gray-200 hover:border-gray-300"
          }`}
        >
          <Sparkles
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              mode === "padrao" ? "text-indigo-600" : "text-gray-400"
            }`}
          />
          <div>
            <span className="text-xs font-bold text-gray-900 block">Prompt Padrão (Automático)</span>
            <span className="text-[11px] text-gray-500 block mt-0.5">
              Regenera dados cadastrais + estoque automaticamente a cada edição ou sync de estoque.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={handleSwitchToPersonalizado}
          className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
            mode === "personalizado"
              ? "bg-amber-50/70 border-amber-400 ring-1 ring-amber-300 shadow-2xs"
              : "bg-white border-gray-200 hover:border-gray-300"
          }`}
        >
          <Pencil
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              mode === "personalizado" ? "text-amber-600" : "text-gray-400"
            }`}
          />
          <div>
            <span className="text-xs font-bold text-gray-900 block">Prompt Personalizado</span>
            <span className="text-[11px] text-gray-500 block mt-0.5">
              Edite regras específicas deste cliente. O bloco <code className="font-mono">&lt;dados&gt;</code> do estoque continua atualizando sozinho.
            </span>
          </div>
        </button>
      </div>

      {/* Preview / Editor */}
      {mode === "padrao" ? (
        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-gray-600">
              Ao salvar ou sincronizar o estoque deste cliente, o <strong>prompt completo ({lineCount} linhas)</strong> é gravado automaticamente em{" "}
              <code className="font-mono text-indigo-600">ia_prompt</code>.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 cursor-pointer"
              >
                {showPreview ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Ocultar Prompt
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Visualizar Prompt
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangePromptValue(liveDefaultPreview)
                  onChangeMode("personalizado")
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Personalizar
              </button>
            </div>
          </div>

          {showPreview && (
            <pre className="w-full max-h-96 overflow-auto rounded-lg bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono leading-relaxed border border-slate-800 whitespace-pre-wrap">
              {liveDefaultPreview}
            </pre>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-gray-600">
              Editor do Prompt ({lineCount} linha{lineCount !== 1 ? "s" : ""})
            </span>
            <button
              type="button"
              onClick={handleResetToDefault}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-gray-600 hover:text-indigo-700 hover:bg-indigo-50 border border-gray-200 bg-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restaurar Padrão Preenchido
            </button>
          </div>
          <textarea
            value={promptValue}
            onChange={(e) => onChangePromptValue(e.target.value)}
            rows={16}
            spellCheck={false}
            placeholder="Cole ou edite o prompt personalizado..."
            className="w-full rounded-xl bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono leading-relaxed border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
          />
          <p className="text-[11px] text-amber-700">
            Mantenha as tags <code className="font-mono">&lt;dados&gt;...&lt;/dados&gt;</code> dentro de <code className="font-mono">&lt;estoque_atual&gt;</code> para que as atualizações diárias de estoque continuem renovando apenas a lista de veículos automaticamente.
          </p>
        </div>
      )}
    </div>
  )
}
