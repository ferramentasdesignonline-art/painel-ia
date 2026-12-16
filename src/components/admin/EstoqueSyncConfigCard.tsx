"use client"

import { useState } from "react"
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Database,
  Eye,
  EyeOff,
  Clock,
  Layers,
} from "lucide-react"
import {
  ESTOQUE_PROVIDERS,
  type EstoqueSyncConfig,
  type EstoqueSyncProvider,
} from "@/lib/estoque/connectors/types"

interface EstoqueSyncConfigCardProps {
  value: EstoqueSyncConfig
  onChange: (next: EstoqueSyncConfig) => void
  /** Opcional: na tela de edição, permite disparar a sincronização imediatamente */
  clienteId?: string | number
  instanciaNome?: string
}

export function EstoqueSyncConfigCard({
  value,
  onChange,
  clienteId,
  instanciaNome,
}: EstoqueSyncConfigCardProps) {
  const [syncing, setSyncing] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)
  const [showSecrets, setShowSecrets] = useState(false)

  const provider = value.provider || "crm"
  const isExternal = provider !== "crm"
  const selectedMeta = ESTOQUE_PROVIDERS.find((p) => p.value === provider)

  const updateField = (patch: Partial<EstoqueSyncConfig>) => {
    onChange({ ...value, ...patch })
  }

  const handleProviderChange = (nextProvider: EstoqueSyncProvider) => {
    setSyncFeedback(null)
    onChange({
      ...value,
      provider: nextProvider,
      ativo: nextProvider !== "crm" ? true : false,
      autocerto_modo:
        nextProvider === "autocerto" ? value.autocerto_modo || "xml" : value.autocerto_modo,
    })
  }

  const handleSyncNow = async () => {
    if (!clienteId) return
    if (!instanciaNome || !instanciaNome.trim()) {
      setSyncFeedback({
        type: "error",
        message: "Informe o Nome da Instância WhatsApp do cliente antes de sincronizar o estoque.",
      })
      return
    }

    setSyncing(true)
    setSyncFeedback(null)

    try {
      const res = await fetch("/api/cron/estoque-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente_id: clienteId,
          estoque_sync_config: value,
          salvar_config: true,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        const errMsg = data.error || "Falha ao sincronizar estoque."
        setSyncFeedback({ type: "error", message: errMsg })
        onChange({
          ...value,
          ultima_sync_em: new Date().toISOString(),
          ultimo_status: "erro",
          ultimo_erro: errMsg,
        })
        return
      }

      if (data.async) {
        setSyncFeedback({
          type: "success",
          message:
            data.message ||
            "Sincronização disparada em segundo plano! O n8n enviará o estoque automaticamente ao finalizar.",
        })
        onChange({
          ...value,
          ultima_sync_em: new Date().toISOString(),
          ultimo_status: "processando",
          ultimo_erro: null,
        })
        return
      }

      const r = data.resumo
      setSyncFeedback({
        type: "success",
        message: `Estoque sincronizado com sucesso! ${r.ativos} ativos (${r.novos} novos, ${r.atualizados} atualizados, ${r.inalterados} inalterados, ${r.inativados} inativados) em ${((r.duracao_ms || 0) / 1000).toFixed(1)}s.`,
      })
      onChange({
        ...value,
        ultima_sync_em: new Date().toISOString(),
        ultimo_status: "sucesso",
        ultimo_erro: null,
        ultimo_resumo: r,
      })
    } catch (err: any) {
      setSyncFeedback({
        type: "error",
        message: err?.message || "Erro de rede ao sincronizar estoque.",
      })
    } finally {
      setSyncing(false)
    }
  }

  const formatDatePt = (iso?: string | null) => {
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
      return iso
    }
  }

  return (
    <div className="bg-white rounded-xl p-4 sm:p-5 border border-indigo-200/80 shadow-2xs space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Sincronização Automática de Estoque (Tabela Unificada IA)
            </h3>
            <p className="text-[11px] text-gray-500">
              Escolha o sistema de estoque do cliente para alimentar automaticamente a tabela{" "}
              <code className="text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded font-mono text-[10px]">
                ia_concessionarias_estoque
              </code>{" "}
              com fotos diretas da origem.
            </p>
          </div>
        </div>

        {isExternal && (
          <div className="flex items-center gap-2 self-start sm:self-auto bg-gray-50 border border-gray-200/80 px-3 py-1.5 rounded-lg shrink-0">
            <span
              className={`text-[11px] font-semibold ${
                value.ativo ? "text-emerald-700" : "text-gray-500"
              }`}
            >
              {value.ativo ? "Sync Diária Ativa" : "Sync Diária Pausada"}
            </span>
            <button
              type="button"
              onClick={() => updateField({ ativo: !value.ativo })}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                value.ativo ? "bg-emerald-600" : "bg-gray-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  value.ativo ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Seletor de Sistema / Provedor */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-gray-800">
          Sistema de Origem do Estoque
        </label>
        <select
          value={provider}
          onChange={(e) => handleProviderChange(e.target.value as EstoqueSyncProvider)}
          className="block w-full rounded-lg border-gray-300 text-xs sm:text-sm p-2.5 border bg-white focus:ring-2 focus:ring-indigo-500 font-medium text-gray-900"
        >
          {ESTOQUE_PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {selectedMeta && (
          <p className="text-[11px] text-gray-500">{selectedMeta.description}</p>
        )}
      </div>

      {/* Campos Dinâmicos conforme o Sistema Selecionado */}
      {isExternal && (
        <div className="bg-indigo-50/30 border border-indigo-100 rounded-lg p-3.5 space-y-3">
          {/* 1. BNDV */}
          {provider === "bndv" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  External Key (Login) *
                </label>
                <input
                  type="text"
                  value={value.bndv_external_key || ""}
                  onChange={(e) => updateField({ bndv_external_key: e.target.value })}
                  placeholder="Chave externa de login BNDV"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Senha (Password) *
                </label>
                <div className="relative">
                  <input
                    type={showSecrets ? "text" : "password"}
                    value={value.bndv_password || ""}
                    onChange={(e) => updateField({ bndv_password: e.target.value })}
                    placeholder="Senha da API BNDV"
                    className="block w-full rounded-md border-gray-300 text-xs p-2 pr-8 border bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecrets(!showSecrets)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Customer Key (Loja) *
                </label>
                <input
                  type="text"
                  value={value.bndv_customer_key || ""}
                  onChange={(e) => updateField({ bndv_customer_key: e.target.value })}
                  placeholder="Chave da loja no GraphQL"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
            </div>
          )}

          {/* 2. AutoCerto */}
          {provider === "autocerto" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-gray-700">Modo de Conexão:</span>
                <div className="inline-flex rounded-md p-0.5 bg-white border border-gray-200 text-xs">
                  <button
                    type="button"
                    onClick={() => updateField({ autocerto_modo: "xml" })}
                    className={`px-3 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                      (value.autocerto_modo || "xml") === "xml"
                        ? "bg-indigo-600 text-white shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    URL Pública XML
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField({ autocerto_modo: "api" })}
                    className={`px-3 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                      value.autocerto_modo === "api"
                        ? "bg-indigo-600 text-white shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    API REST (OAuth2)
                  </button>
                </div>
              </div>

              {(value.autocerto_modo || "xml") === "xml" ? (
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    URL do XML AutoCerto *
                  </label>
                  <input
                    type="url"
                    value={value.autocerto_xml_url || ""}
                    onChange={(e) => updateField({ autocerto_xml_url: e.target.value })}
                    placeholder="https://sistema.autocerto.com/xml/Anuncios?idcliente=...&cnpj=...&chave=..."
                    className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Usuário API AutoCerto *
                    </label>
                    <input
                      type="text"
                      value={value.autocerto_username || ""}
                      onChange={(e) => updateField({ autocerto_username: e.target.value })}
                      placeholder="apiloja@autocerto.com"
                      className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Senha API AutoCerto *
                    </label>
                    <div className="relative">
                      <input
                        type={showSecrets ? "text" : "password"}
                        value={value.autocerto_password || ""}
                        onChange={(e) => updateField({ autocerto_password: e.target.value })}
                        placeholder="Senha de integração"
                        className="block w-full rounded-md border-gray-300 text-xs p-2 pr-8 border bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecrets(!showSecrets)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Revenda Mais */}
          {provider === "revenda_mais" && (
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                URL do Feed XML Revenda Mais *
              </label>
              <input
                type="url"
                value={value.revenda_mais_url || ""}
                onChange={(e) => updateField({ revenda_mais_url: e.target.value })}
                placeholder="https://... (XML direto ou webhook intermediário)"
                className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
              />
            </div>
          )}

          {/* 4. AutoConf */}
          {provider === "autoconf" && (
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                URL do Feed XML AutoConf *
              </label>
              <input
                type="url"
                value={value.autoconf_url || ""}
                onChange={(e) => updateField({ autoconf_url: e.target.value })}
                placeholder="https://... (XML padrão AutoConf <ADS><AD>)"
                className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
              />
            </div>
          )}

          {/* 5. Boom Sistemas */}
          {provider === "boom" && (
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                URL do Feed Boom Sistemas (JSON ou XML) *
              </label>
              <input
                type="url"
                value={value.boom_url || ""}
                onChange={(e) => updateField({ boom_url: e.target.value })}
                placeholder="https://... (URL direta XML ou JSON da Boom)"
                className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
              />
            </div>
          )}

          {/* 6. Loja Conectada */}
          {provider === "loja_conectada" && (
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                Token de API Loja Conectada *
              </label>
              <div className="relative">
                <input
                  type={showSecrets ? "text" : "password"}
                  value={value.loja_conectada_token || ""}
                  onChange={(e) => updateField({ loja_conectada_token: e.target.value })}
                  placeholder="Token gerado no painel Loja Conectada (sem o prefixo 'Token ')"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 pr-8 border bg-white font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowSecrets(!showSecrets)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {/* 7. NocoDB Externo */}
          {provider === "nocodb" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  ID ou Nome da Base/Projeto NocoDB *
                </label>
                <input
                  type="text"
                  value={value.nocodb_base_id || ""}
                  onChange={(e) => updateField({ nocodb_base_id: e.target.value })}
                  placeholder="Ex: pxxxxxxxxxxxx ou Nome do Projeto"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Tabela(s) ou Prefixo (Opcional)
                </label>
                <input
                  type="text"
                  value={value.nocodb_tabelas || ""}
                  onChange={(e) => updateField({ nocodb_tabelas: e.target.value })}
                  placeholder="Se vazio, busca qualquer tabela com 'estoque'"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Host NocoDB (Opcional)
                </label>
                <input
                  type="url"
                  value={value.nocodb_host || ""}
                  onChange={(e) => updateField({ nocodb_host: e.target.value })}
                  placeholder="Padrão: servidor NocoDB principal"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Token xc-token (Opcional)
                </label>
                <input
                  type={showSecrets ? "text" : "password"}
                  value={value.nocodb_token || ""}
                  onChange={(e) => updateField({ nocodb_token: e.target.value })}
                  placeholder="Padrão: token do servidor principal"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
            </div>
          )}

          {/* 8. WebMotors */}
          {provider === "webmotors" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  URL da Loja na WebMotors *
                </label>
                <input
                  type="url"
                  value={value.webmotors_url || ""}
                  onChange={(e) => updateField({ webmotors_url: e.target.value })}
                  placeholder="https://www.webmotors.com.br/carros/estoque?..."
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Webhook n8n Customizado (Opcional)
                </label>
                <input
                  type="url"
                  value={value.webmotors_webhook_url || ""}
                  onChange={(e) => updateField({ webmotors_webhook_url: e.target.value })}
                  placeholder="Padrão: .../webhook/estoque-api-webmotors"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
            </div>
          )}

          {/* 9. OLX */}
          {provider === "olx" && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-gray-700">
                    Auth (Token OLX — apenas o valor, sem &quot;Bearer&quot;) *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSecrets((v) => !v)}
                    className="text-[10px] text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showSecrets ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showSecrets ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
                <input
                  type={showSecrets ? "text" : "password"}
                  value={value.olx_auth || ""}
                  onChange={(e) =>
                    updateField({ olx_auth: e.target.value.replace(/^Bearer\s+/i, "") })
                  }
                  placeholder="Cole apenas o valor do token (sem 'Bearer')"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Webhook n8n (Fixa — POST automático)
                </label>
                <input
                  type="url"
                  readOnly
                  value="https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-olx"
                  className="block w-full rounded-md border-gray-200 text-xs p-2 border bg-gray-100 text-gray-600 font-mono cursor-not-allowed"
                />
                <p className="text-[10px] text-gray-500 mt-1">
                  Modo assíncrono (sem timeout): ao clicar em <strong>Sincronizar Estoque Agora</strong> ou no cron noturno, o CRM envia{" "}
                  <code className="font-mono text-indigo-700">POST</code> com{" "}
                  <code className="font-mono">{`{ cliente_id, instancia, auth, callback_url }`}</code>. O n8n responde na hora e, ao terminar (~7–8 min), faz um <code className="font-mono">POST</code> na <code className="font-mono text-indigo-700">callback_url</code> devolvendo os veículos.
                </p>
              </div>
            </div>
          )}

          {/* 10. ICE Sistemas (Site Próprio) */}
          {provider === "ice_sistemas" && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    URL do Site da Loja (ICE Sistemas) *
                  </label>
                  <input
                    type="url"
                    value={value.ice_sistemas_url || ""}
                    onChange={(e) => updateField({ ice_sistemas_url: e.target.value })}
                    placeholder="https://dominemotors.com.br"
                    className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Webhook n8n (Opcional — se o site bloquear IP da Vercel)
                  </label>
                  <input
                    type="url"
                    value={value.ice_sistemas_webhook_url || ""}
                    onChange={(e) => updateField({ ice_sistemas_webhook_url: e.target.value })}
                    placeholder="Deixe vazio para buscar direto do site"
                    className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                  />
                </div>
              </div>
              <p className="text-[10px] text-gray-500">
                Basta colar a URL do site (ex: <code className="font-mono">https://dominemotors.com.br</code>). O motor percorre automaticamente <code className="font-mono">/Anuncio/Busca</code> e extrai ficha técnica, fotos, opcionais e subcategoria.
              </p>
            </div>
          )}

          {/* 11. Rota 10 Motos (API /api/v1/motorcycles) */}
          {provider === "rota10_motos" && (
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  URL do Site ou API (/api/v1/motorcycles) *
                </label>
                <input
                  type="url"
                  value={value.rota10_motos_url || ""}
                  onChange={(e) => updateField({ rota10_motos_url: e.target.value })}
                  placeholder="https://rota10motos.com.br"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <p className="text-[10px] text-gray-500">
                Cole a URL do site (ex: <code className="font-mono">https://rota10motos.com.br</code>) ou da API. Busca automaticamente em lotes de 50 motos (com paginação automática até 500 motos), já marcando todas como tipo <strong>Moto</strong> com fotos e ficha técnica.
              </p>
            </div>
          )}

          {/* 12. XML Próprio (/estoque.xml — Site / Fecho) */}
          {provider === "xml_proprio" && (
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  URL do Feed XML (/estoque.xml) *
                </label>
                <input
                  type="url"
                  value={value.xml_proprio_url || ""}
                  onChange={(e) => updateField({ xml_proprio_url: e.target.value })}
                  placeholder="https://prosperitacollection.com.br/estoque.xml"
                  className="block w-full rounded-md border-gray-300 text-xs p-2 border bg-white font-mono"
                />
              </div>
              <p className="text-[10px] text-gray-500">
                Cole a URL do feed XML no padrão <code className="font-mono">&lt;estoque&gt;&lt;veiculo&gt;</code>. Extrai automaticamente veículos disponíveis, fotos, preço, km, ano, cor, combustível e tipo (Carro/Moto/Caminhonete).
              </p>
            </div>
          )}

          {/* Rodapé: Status da última sync + Botão Sincronizar Agora (na tela de edição) */}
          <div className="pt-2 border-t border-indigo-100/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[11px] text-gray-600 space-y-0.5">
              {value.ultima_sync_em ? (
                <>
                  <div className="flex items-center gap-1.5 font-medium">
                    <Clock className="w-3.5 h-3.5 text-gray-400" />
                    <span>Última sync: {formatDatePt(value.ultima_sync_em)}</span>
                    {value.ultimo_status === "sucesso" ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Sucesso
                      </span>
                    ) : value.ultimo_status === "processando" ? (
                      <span className="inline-flex items-center gap-0.5 text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                        <RefreshCw className="w-3 h-3 animate-spin" /> Processando no n8n...
                      </span>
                    ) : value.ultimo_status === "erro" ? (
                      <span className="inline-flex items-center gap-0.5 text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                        <AlertCircle className="w-3 h-3" /> Erro
                      </span>
                    ) : null}
                  </div>
                  {value.ultimo_resumo && value.ultimo_status === "sucesso" && (
                    <p className="text-[10px] text-gray-500">
                      {value.ultimo_resumo.ativos} ativos • {value.ultimo_resumo.novos} novos •{" "}
                      {value.ultimo_resumo.atualizados} atualizados •{" "}
                      {value.ultimo_resumo.inativados} inativados
                    </p>
                  )}
                  {value.ultimo_erro && value.ultimo_status === "erro" && (
                    <p className="text-[10px] text-red-600">{value.ultimo_erro}</p>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-1.5 text-gray-500">
                  <Database className="w-3.5 h-3.5 text-gray-400" />
                  <span>
                    {clienteId
                      ? "Nenhuma sincronização executada ainda. Clique ao lado para montar o estoque."
                      : "Salve o cliente para habilitar o botão de primeira sincronização."}
                  </span>
                </div>
              )}
            </div>

            {clienteId && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-xs cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Sincronizando Estoque..." : "Sincronizar Estoque Agora"}
              </button>
            )}
          </div>

          {syncFeedback && (
            <div
              className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                syncFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {syncFeedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{syncFeedback.message}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
