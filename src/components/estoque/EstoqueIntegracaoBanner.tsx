"use client"

import { useEffect, useState } from "react"
import { RefreshCw, CheckCircle2, AlertCircle, Copy, Check, ExternalLink } from "lucide-react"
import { getSistemaEstoqueConfig, type SistemaEstoqueId } from "@/lib/estoque/sistemas-config"

interface Props {
  onExternalModeChange: (isExternal: boolean) => void
  onSyncComplete?: () => void
}

export function EstoqueIntegracaoBanner({ onExternalModeChange, onSyncComplete }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [provider, setProvider] = useState<SistemaEstoqueId>("crm_proprio")
  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [cnpj, setCnpj] = useState("")
  const [xmlUrl, setXmlUrl] = useState("")
  const [apiToken, setApiToken] = useState("")
  const [bndvCnpj, setBndvCnpj] = useState("")
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  useEffect(() => {
    fetch("/api/client/configuracoes")
      .then((r) => r.json())
      .then((data) => {
        const cfg = data?.estoque_sync_config || {}
        const prov = (cfg.provider || "crm_proprio") as SistemaEstoqueId
        setProvider(prov)
        setNomeEmpresa(data?.nome_empresa || "")
        setCnpj(data?.cnpj || "")
        setXmlUrl(cfg.xml_url || cfg.url || "")
        setApiToken(cfg.api_token || cfg.token || "")
        setBndvCnpj(cfg.bndv_cnpj || data?.cnpj || "")
        onExternalModeChange(prov !== "crm_proprio")
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [onExternalModeChange])

  if (loading || provider === "crm_proprio") return null

  const sis = getSistemaEstoqueConfig(provider)
  const emailBody = sis.emailTexto ? sis.emailTexto(nomeEmpresa || "[nome da loja]", cnpj || "[CNPJ da loja]") : ""

  const handleSaveAndSync = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const nextConfig: Record<string, any> = { provider }
      if (sis.tipoIntegracao === "xml") nextConfig.xml_url = xmlUrl.trim()
      if (provider === "bndv") {
        nextConfig.bndv_cnpj = bndvCnpj.trim()
        nextConfig.api_token = apiToken.trim()
      }
      if (provider === "loja_conectada") {
        nextConfig.api_token = apiToken.trim()
      }

      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estoque_sync_config: nextConfig }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao salvar integração")

      setMsg({ type: "ok", text: "Configuração salva! Sincronização solicitada com sucesso." })
      onSyncComplete?.()
    } catch (err: any) {
      setMsg({ type: "err", text: err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            Integração Externa Ativa
          </span>
          <h2 className="text-base font-bold text-slate-900">Sistema de Estoque: {sis.nome}</h2>
          <p className="text-xs text-slate-500">
            Com integração externa, o estoque é apenas visualizado aqui (não é possível adicionar ou editar veículos manualmente).
          </p>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
        <p className="font-bold text-slate-800">{sis.instrucoesTitulo}</p>
        <ul className="list-disc pl-4 space-y-1 text-slate-600 text-[11px]">
          {sis.instrucoesPassos.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>

        {sis.emailPara && (
          <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] space-y-1">
            <div><strong>Para:</strong> {sis.emailPara}</div>
            {sis.emailAssunto && <div><strong>Assunto:</strong> {sis.emailAssunto}</div>}
            {emailBody && (
              <div className="pt-1 space-y-1.5">
                <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                  {emailBody}
                </pre>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(emailBody)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold cursor-pointer hover:bg-indigo-100"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Texto copiado!" : "Copiar texto do e-mail"}
                </button>
              </div>
            )}
          </div>
        )}

        {sis.whatsappContato && (
          <a
            href={`https://wa.me/${sis.whatsappContato}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100"
          >
            Solicitar no WhatsApp
          </a>
        )}
      </div>

      {sis.tipoIntegracao === "xml" && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={xmlUrl}
            onChange={(e) => setXmlUrl(e.target.value)}
            placeholder="Cole aqui o link do XML do estoque (https://...)"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <button
            type="button"
            onClick={handleSaveAndSync}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Salvando..." : "Salvar e Sincronizar"}
          </button>
        </div>
      )}

      {sis.tipoIntegracao === "credenciais" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {provider === "bndv" && (
            <input
              type="text"
              value={bndvCnpj}
              onChange={(e) => setBndvCnpj(e.target.value)}
              placeholder="CNPJ da loja"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          )}
          <input
            type="text"
            value={apiToken}
            onChange={(e) => setApiToken(e.target.value)}
            placeholder="Token / Chave da API"
            className={`rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono ${provider === "bndv" ? "" : "sm:col-span-2"}`}
          />
          <button
            type="button"
            onClick={handleSaveAndSync}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Salvando..." : "Salvar e Sincronizar"}
          </button>
        </div>
      )}

      {sis.tipoIntegracao === "oauth_olx" && sis.oauthUrl && (
        <div>
          <a
            href={sis.oauthUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
          >
            <ExternalLink className="w-4 h-4" />
            Autorizar Integração OLX
          </a>
        </div>
      )}

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            msg.type === "ok"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}
        >
          {msg.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}
    </div>
  )
}
