"use client"

import { useState } from "react"
import { Code2, Copy, Check, Eye, EyeOff, RotateCcw, Sparkles, Pencil } from "lucide-react"
import { DEFAULT_JS_SIMULACAO_ZINIX } from "@/lib/zinix/js-simulacao-template"

interface JsSimulacaoZinixCardProps {
  mode: "padrao" | "personalizado"
  onChangeMode: (mode: "padrao" | "personalizado") => void
  customCode: string
  onChangeCustomCode: (code: string) => void
}

export function JsSimulacaoZinixCard({
  mode,
  onChangeMode,
  customCode,
  onChangeCustomCode,
}: JsSimulacaoZinixCardProps) {
  const [showDefaultPreview, setShowDefaultPreview] = useState(false)
  const [copied, setCopied] = useState(false)

  const activeCode = mode === "padrao" ? DEFAULT_JS_SIMULACAO_ZINIX : customCode
  const lineCount = activeCode ? activeCode.split("\n").length : 0

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode || DEFAULT_JS_SIMULACAO_ZINIX)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  const handleCustomizeFromDefault = () => {
    if (!customCode.trim()) {
      onChangeCustomCode(DEFAULT_JS_SIMULACAO_ZINIX)
    }
    onChangeMode("personalizado")
  }

  const handleResetToDefaultInEditor = () => {
    if (
      customCode.trim() &&
      customCode.trim() !== DEFAULT_JS_SIMULACAO_ZINIX.trim() &&
      !window.confirm("Substituir o código atual pelo Código Padrão da simulação Zinix?")
    ) {
      return
    }
    onChangeCustomCode(DEFAULT_JS_SIMULACAO_ZINIX)
  }

  return (
    <div className="mt-4 pt-4 border-t border-gray-200 space-y-3">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="p-1.5 bg-slate-900 text-violet-400 rounded-lg shrink-0 mt-0.5">
            <Code2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                JavaScript Simulação Zinix
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  mode === "padrao"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {mode === "padrao" ? "Código Padrão" : "Código Personalizado"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Script do Code Node (n8n) salvo na coluna{" "}
              <code className="font-mono text-violet-600">js_simulacao_zinix</code>. Escolha usar o código padrão ou edite conforme o cliente.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 shadow-2xs cursor-pointer self-start sm:self-auto shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Copiado!
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-gray-500" />
              Copiar JS
            </>
          )}
        </button>
      </div>

      {/* Seletor de Modo: Código Padrão vs Código Personalizado */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onChangeMode("padrao")}
          className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
            mode === "padrao"
              ? "bg-violet-50/70 border-violet-400 ring-1 ring-violet-300 shadow-2xs"
              : "bg-white border-gray-200 hover:border-gray-300"
          }`}
        >
          <Sparkles
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              mode === "padrao" ? "text-violet-600" : "text-gray-400"
            }`}
          />
          <div>
            <span className="text-xs font-bold text-gray-900 block">Usar Código Padrão</span>
            <span className="text-[11px] text-gray-500 block mt-0.5">
              Salva automaticamente a versão padrão oficial da Zinix no banco de dados.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={handleCustomizeFromDefault}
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
            <span className="text-xs font-bold text-gray-900 block">Usar Código Personalizado</span>
            <span className="text-[11px] text-gray-500 block mt-0.5">
              Edite ou cole sua versão personalizada para este cliente.
            </span>
          </div>
        </button>
      </div>

      {/* Conteúdo conforme o modo escolhido */}
      {mode === "padrao" ? (
        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-gray-600">
              Ao salvar este cliente, o <strong>código JavaScript padrão Zinix ({lineCount} linhas)</strong> será gravado em{" "}
              <code className="font-mono text-violet-600">js_simulacao_zinix</code>.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDefaultPreview((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-violet-700 bg-white hover:bg-violet-50 border border-violet-200 cursor-pointer"
              >
                {showDefaultPreview ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Ocultar Código
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Visualizar Padrão
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeCustomCode(DEFAULT_JS_SIMULACAO_ZINIX)
                  onChangeMode("personalizado")
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Personalizar este Código
              </button>
            </div>
          </div>

          {showDefaultPreview && (
            <pre className="w-full max-h-80 overflow-auto rounded-lg bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono leading-relaxed border border-slate-800">
              {DEFAULT_JS_SIMULACAO_ZINIX}
            </pre>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-gray-600">
              Editor JavaScript Zinix ({lineCount} linha{lineCount !== 1 ? "s" : ""})
            </span>
            <button
              type="button"
              onClick={handleResetToDefaultInEditor}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-gray-600 hover:text-violet-700 hover:bg-violet-50 border border-gray-200 bg-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restaurar Padrão
            </button>
          </div>
          <textarea
            value={customCode}
            onChange={(e) => onChangeCustomCode(e.target.value)}
            rows={14}
            spellCheck={false}
            placeholder="Cole ou edite aqui o código JavaScript de simulação Zinix..."
            className="w-full rounded-xl bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono leading-relaxed border border-slate-800 focus:border-violet-500 focus:ring-1 focus:ring-violet-500 outline-none"
          />
          <p className="text-[11px] text-gray-500">
            Este código personalizado será salvo diretamente na coluna{" "}
            <code className="font-mono text-violet-600">js_simulacao_zinix</code> deste cliente.
          </p>
        </div>
      )}
    </div>
  )
}
