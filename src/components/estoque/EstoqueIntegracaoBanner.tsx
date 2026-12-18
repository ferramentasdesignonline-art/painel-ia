"use client"

import { useEffect, useState } from "react"
import { RefreshCw, CheckCircle2, AlertCircle, Copy, Check, ExternalLink } from "lucide-react"
import {
  SISTEMAS_ESTOQUE,
  getSistemaEstoqueConfig,
  type SistemaEstoqueId,
} from "@/lib/estoque/sistemas-config"

interface Props {
  onExternalModeChange: (isExternal: boolean) => void
  onSyncComplete?: () => void
}

export function EstoqueIntegracaoBanner({ onExternalModeChange, onSyncComplete }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedProvider, setSavedProvider] = useState<SistemaEstoqueId | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<SistemaEstoqueId>("bndv")
  const [changingSystem, setChangingSystem] = useState(false)

  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [cnpj, setCnpj] = useState("")
  const [xmlUrl, setXmlUrl] = useState("")
  const [chave1, setChave1] = useState("")
  const [chave2, setChave2] = useState("")
  const [chave3, setChave3] = useState("")
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  useEffect(() => {
    fetch("/api/client/configuracoes")
      .then((r) => r.json())
      .then((data) => {
        const cfg = data?.estoque_sync_config || null
        const prov = cfg?.provider ? (cfg.provider as SistemaEstoqueId) : null
        setSavedProvider(prov)
        if (prov) setSelectedProvider(prov)
        setNomeEmpresa(data?.nome_empresa || "")
        setCnpj(data?.cnpj || "")
        setXmlUrl(
          cfg?.autoconf_url ||
            cfg?.boom_url ||
            cfg?.autocerto_xml_url ||
            cfg?.revenda_mais_url ||
            cfg?.xml_url ||
            cfg?.url ||
            ""
        )
        setChave1(
          cfg?.bndv_customer_key ||
            cfg?.loja_conectada_token ||
            cfg?.chave_1 ||
            cfg?.api_token ||
            cfg?.token ||
            ""
        )
        setChave2(cfg?.bndv_external_key || cfg?.chave_2 || cfg?.bndv_cnpj || "")
        setChave3(cfg?.bndv_password || cfg?.chave_3 || "")
        // Bloqueia cadastro manual se ainda não escolheu ou se usa integração externa
        onExternalModeChange(!prov || prov !== "crm_proprio")
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [onExternalModeChange])

  if (loading) return null
  if (savedProvider === "crm_proprio" && !changingSystem) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
        <div className="text-xs">
          <span className="font-bold text-slate-800">Estoque Manual (CRM)</span>
          <span className="text-slate-500 ml-2">Cadastro e edição manual ativados.</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setChangingSystem(true)
            setMsg(null)
          }}
          className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer shrink-0"
        >
          Alterar sistema
        </button>
      </div>
    )
  }

  const activeProvider = savedProvider && !changingSystem ? savedProvider : selectedProvider
  const sis = getSistemaEstoqueConfig(activeProvider)
  const emailBody = sis.emailTexto
    ? sis.emailTexto(nomeEmpresa || "[nome da loja]", cnpj || "[CNPJ da loja]")
    : ""

  const handleSave = async (providerToSave: SistemaEstoqueId) => {
    setSaving(true)
    setMsg(null)
    try {
      const targetSis = getSistemaEstoqueConfig(providerToSave)
      const nextConfig: Record<string, any> = { provider: providerToSave }
      if (targetSis.tipoIntegracao === "xml") {
        const cleanUrl = xmlUrl.trim()
        nextConfig.xml_url = cleanUrl
        nextConfig.url = cleanUrl
        if (providerToSave === "auto_conf") nextConfig.autoconf_url = cleanUrl
        if (providerToSave === "boom_sistemas") nextConfig.boom_url = cleanUrl
        if (providerToSave === "revenda_mais") nextConfig.revenda_mais_url = cleanUrl
        if (providerToSave === "auto_certo") {
          nextConfig.autocerto_modo = "xml"
          nextConfig.autocerto_xml_url = cleanUrl
        }
      } else if (targetSis.tipoIntegracao === "url_webmotors") {
        const cleanUrl = xmlUrl.trim()
        nextConfig.webmotors_url = cleanUrl
        nextConfig.url = cleanUrl
      } else if (targetSis.tipoIntegracao === "url_mobiauto") {
        const cleanUrl = xmlUrl.trim()
        nextConfig.mobiauto_url = cleanUrl
        nextConfig.url = cleanUrl
      }
      if (providerToSave === "bndv") {
        nextConfig.bndv_customer_key = chave1.trim()
        nextConfig.bndv_external_key = chave2.trim()
        nextConfig.bndv_password = chave3.trim()
      } else if (providerToSave === "loja_conectada") {
        nextConfig.loja_conectada_token = chave1.trim()
        nextConfig.api_token = chave1.trim()
        nextConfig.token = chave1.trim()
      }

      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estoque_sync_config: nextConfig }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao salvar integração")

      setSavedProvider(providerToSave)
      setChangingSystem(false)
      onExternalModeChange(providerToSave !== "crm_proprio")

      if (providerToSave !== "crm_proprio") {
        const syncRes = await fetch("/api/client/estoque/sync", { method: "POST" })
        const syncData = await syncRes.json().catch(() => ({}))
        if (!syncRes.ok) {
          throw new Error(syncData.error || "Configuração salva, mas houve erro ao sincronizar.")
        }
        setMsg({
          type: "ok",
          text: syncData?.async
            ? syncData.message ||
              "Sincronização iniciada em segundo plano! Isso leva alguns minutinhos."
            : `Estoque sincronizado com sucesso! (${syncData?.result?.total_ativos ?? 0} veículos ativos)`,
        })
      } else {
        setMsg({
          type: "ok",
          text: "Estoque manual do CRM ativado! Você já pode cadastrar veículos.",
        })
      }
      onSyncComplete?.()
    } catch (err: any) {
      setMsg({ type: "err", text: err.message })
    } finally {
      setSaving(false)
    }
  }

  if (savedProvider && !changingSystem) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-200 p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Conectado
              </span>
              <h2 className="text-base font-bold text-slate-900">Conectado com {sis.nome}</h2>
              <p className="text-xs text-slate-500">
                Estoque sincronizado automaticamente (apenas visualização).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savedProvider !== "olx" && (
              <button
                type="button"
                onClick={() => handleSave(savedProvider)}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
                {saving ? "Atualizando..." : "Atualizar Estoque"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setChangingSystem(true)
                setMsg(null)
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Alterar sistema
            </button>
          </div>
        </div>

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

  return (
    <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            {savedProvider && !changingSystem ? "Integração de Estoque Configurada" : "Configure seu Estoque"}
          </span>
          <h2 className="text-base font-bold text-slate-900">
            {savedProvider && !changingSystem
              ? `Sistema: ${sis.nome}`
              : "Escolha como deseja gerenciar seu estoque"}
          </h2>
          <p className="text-xs text-slate-500">
            {savedProvider && !changingSystem
              ? "Com integração externa, o estoque é apenas visualizado aqui (sem edição manual)."
              : "Selecione seu sistema de estoque abaixo (ou escolha Estoque Manual do CRM para cadastrar por aqui)."}
          </p>
        </div>

        {savedProvider && !changingSystem && (
          <button
            type="button"
            onClick={() => setChangingSystem(true)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer self-start sm:self-auto"
          >
            Alterar sistema
          </button>
        )}
      </div>

      {(!savedProvider || changingSystem) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SISTEMAS_ESTOQUE.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSelectedProvider(opt.id)
                setMsg(null)
              }}
              className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                selectedProvider === opt.id
                  ? "border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-500"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
            >
              {opt.id === "crm_proprio" ? "Estoque Manual (CRM)" : opt.nome}
            </button>
          ))}
        </div>
      )}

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

      {sis.tipoIntegracao === "manual" && (
        <div>
          <button
            type="button"
            onClick={() => handleSave("crm_proprio")}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Ativando..." : "Usar Estoque Manual do CRM"}
          </button>
        </div>
      )}

      {(sis.tipoIntegracao === "xml" ||
        sis.tipoIntegracao === "url_webmotors" ||
        sis.tipoIntegracao === "url_mobiauto") && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={xmlUrl}
            onChange={(e) => setXmlUrl(e.target.value)}
            placeholder={
              sis.tipoIntegracao === "url_webmotors"
                ? "Cole aqui o link da sua loja na Webmotors (https://...)"
                : sis.tipoIntegracao === "url_mobiauto"
                  ? "Cole aqui o link da sua loja no Mobiauto (https://...)"
                  : "Cole aqui o link do XML do estoque (https://...)"
            }
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => handleSave(activeProvider)}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Salvando..." : "Salvar e Sincronizar"}
          </button>
        </div>
      )}

      {sis.tipoIntegracao === "credenciais" && (
        <div className="space-y-2">
          {activeProvider === "bndv" ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={chave1}
                onChange={(e) => setChave1(e.target.value)}
                placeholder="Customer Key"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                value={chave2}
                onChange={(e) => setChave2(e.target.value)}
                placeholder="External Key"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                value={chave3}
                onChange={(e) => setChave3(e.target.value)}
                placeholder="Password"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
          ) : (
            <div>
              <input
                type="text"
                value={chave1}
                onChange={(e) => setChave1(e.target.value)}
                placeholder="Token de Autorização"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => handleSave(activeProvider)}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Salvando..." : "Salvar e Sincronizar"}
          </button>
        </div>
      )}

      {sis.tipoIntegracao === "oauth_olx" && sis.oauthUrl && (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={sis.oauthUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
          >
            <ExternalLink className="w-4 h-4" />
            Autorizar Integração OLX
          </a>
          {(!savedProvider || changingSystem) && (
            <button
              type="button"
              onClick={() => handleSave("olx")}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Já autorizei, salvar OLX"}
            </button>
          )}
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
