"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { DatasEspeciaisEditor } from "@/components/configuracoes/DatasEspeciaisEditor"
import { parseDatasEspeciais, type DataEspecial } from "@/lib/ia/datas-especiais"
import {
  Sparkles,
  MapPin,
  Clock,
  Globe,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Phone,
  Users,
  Plus,
  Trash2,
  Zap,
  Moon,
  Power,
} from "lucide-react"

type DiaChave = "segunda" | "terca" | "quarta" | "quinta" | "sexta" | "sabado" | "domingo"

interface DiaConfig {
  modo: "24h" | "horario" | "desativado"
  inicio: string
  fim: string
}

const DIAS_SEMANA: { chave: DiaChave; label: string }[] = [
  { chave: "segunda", label: "Segunda-feira" },
  { chave: "terca", label: "Terça-feira" },
  { chave: "quarta", label: "Quarta-feira" },
  { chave: "quinta", label: "Quinta-feira" },
  { chave: "sexta", label: "Sexta-feira" },
  { chave: "sabado", label: "Sábado" },
  { chave: "domingo", label: "Domingo" },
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

interface FollowupEtapa {
  id: string
  ordem: number
  tempo_valor: number
  tempo_unidade: "minutos" | "horas" | "dias"
  tipo_mensagem: "ia_contextual" | "texto_fixo"
  instrucao_ia: string
  mensagem_fixa: string
}

const DEFAULT_FOLLOWUP_ETAPAS: FollowupEtapa[] = [
  { id: "1", ordem: 1, tempo_valor: 1, tempo_unidade: "horas", tipo_mensagem: "ia_contextual", instrucao_ia: "Reengajamento suave e amigável perguntando se conseguiu ver as informações anteriores e se restou alguma dúvida.", mensagem_fixa: "" },
  { id: "2", ordem: 2, tempo_valor: 5, tempo_unidade: "horas", tipo_mensagem: "ia_contextual", instrucao_ia: "Gatilho de oportunidade e escassez, lembrando que o veículo tem alta procura e convidando para conhecer pessoalmente.", mensagem_fixa: "" },
  { id: "3", ordem: 3, tempo_valor: 1, tempo_unidade: "dias", tipo_mensagem: "ia_contextual", instrucao_ia: "Condições facilitadas de entrada/financiamento ou oferta de opções semelhantes no estoque da loja.", mensagem_fixa: "" },
  { id: "4", ordem: 4, tempo_valor: 3, tempo_unidade: "dias", tipo_mensagem: "ia_contextual", instrucao_ia: "Fechamento respeitoso, avisando que vai pausar o contato para não incomodar, mas permanecendo à disposição.", mensagem_fixa: "" },
  { id: "5", ordem: 5, tempo_valor: 5, tempo_unidade: "dias", tipo_mensagem: "ia_contextual", instrucao_ia: "Reengajamento final com abordagem consultiva e convidando para conhecer a loja ou simular condições.", mensagem_fixa: "" },
]

function maskCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ""
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`
}

function parseIntervalo(raw: string, defInicio: string, defFim: string) {
  const txt = String(raw || "").trim()
  if (!txt || /fechado/i.test(txt)) {
    return { fechado: true, inicio: defInicio, fim: defFim }
  }
  const match = txt.match(/(\d{1,2}:\d{2})\D+(\d{1,2}:\d{2})/)
  if (match) {
    return {
      fechado: false,
      inicio: match[1].padStart(5, "0"),
      fim: match[2].padStart(5, "0"),
    }
  }
  return { fechado: false, inicio: defInicio, fim: defFim }
}

function formatIntervalo(fechado: boolean, inicio: string, fim: string) {
  return fechado ? "Fechado" : `${inicio || "08:00"} às ${fim || "18:00"}`
}

function parseHorarioLoja(raw: string) {
  const segSexMatch = raw.match(/Segunda a Sexta:\s*([^|]+)/i)
  const sabMatch = raw.match(/S[áa]bado:\s*([^|]+)/i)
  const domMatch = raw.match(/Domingo(?: e Feriados)?:\s*([^|]+)/i)
  return {
    segSex: segSexMatch ? segSexMatch[1].trim() : raw || "08:00 às 18:00",
    sabado: sabMatch ? sabMatch[1].trim() : "08:00 às 13:00",
    domingo: domMatch ? domMatch[1].trim() : "Fechado",
  }
}

function parseDiasResposta(raw: any): Record<DiaChave, DiaConfig> {
  if (!raw || typeof raw !== "object") return DEFAULT_DIAS_RESPOSTA
  const result = { ...DEFAULT_DIAS_RESPOSTA }
  for (const d of DIAS_SEMANA) {
    if (raw[d.chave] && typeof raw[d.chave] === "object") {
      result[d.chave] = {
        modo: raw[d.chave].modo || "horario",
        inicio: raw[d.chave].inicio || "18:00",
        fim: raw[d.chave].fim || "08:00",
      }
    }
  }
  return result
}

export default function ConfiguracoesPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [togglingIa, setTogglingIa] = useState(false)
  const [error, setError] = useState("")
  const [savedMsg, setSavedMsg] = useState("")

  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [iaAtiva, setIaAtiva] = useState(false)
  const [iaAutorizada, setIaAutorizada] = useState(true)
  const [iaAtivacaoSolicitada, setIaAtivacaoSolicitada] = useState(false)
  const [solicitandoAtivacao, setSolicitandoAtivacao] = useState(false)
  const [nomeAgente, setNomeAgente] = useState("")
  const [identificarComoIa, setIdentificarComoIa] = useState(true)
  const [instagram, setInstagram] = useState("")
  const [site, setSite] = useState("")

  const [horarioSegSex, setHorarioSegSex] = useState("08:00 às 18:00")
  const [horarioSabado, setHorarioSabado] = useState("08:00 às 13:00")
  const [horarioDomingo, setHorarioDomingo] = useState("Fechado")
  const [datasEspeciais, setDatasEspeciais] = useState<DataEspecial[]>([])

  const [iaDiasResposta, setIaDiasResposta] = useState<Record<DiaChave, DiaConfig>>(DEFAULT_DIAS_RESPOSTA)

  const [buscandoCep, setBuscandoCep] = useState(false)
  const [endereco, setEndereco] = useState({
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    estado: "",
  })

  const [avisoModo, setAvisoModo] = useState<"fixo" | "roleta" | "instancia_fixa">("fixo")
  const [whatsappConectadoNumero, setWhatsappConectadoNumero] = useState("")
  const [avisoNumeros, setAvisoNumeros] = useState<string[]>([""])
  const [roletaVendedores, setRoletaVendedores] = useState<{ nome: string; whatsapp: string }[]>([
    { nome: "", whatsapp: "" },
  ])

  const [followupAtivo, setFollowupAtivo] = useState(true)
  const [followupNaoMadrugada, setFollowupNaoMadrugada] = useState(true)
  const [followupEtapas, setFollowupEtapas] = useState<FollowupEtapa[]>(DEFAULT_FOLLOWUP_ETAPAS)
  const [iaNumerosTeste, setIaNumerosTeste] = useState<string[]>(["(11) 93915-1925"])
  const [novoNumeroTeste, setNovoNumeroTeste] = useState("")
  const [simulacaoAtiva, setSimulacaoAtiva] = useState(false)
  const [simulacaoRespostaCliente, setSimulacaoRespostaCliente] = useState<
    "bancos_aprovados" | "vendedor_contato" | "aprovada_todas"
  >("bancos_aprovados")

  useEffect(() => {
    fetch("/api/client/configuracoes")
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Erro ao carregar configurações")
        setNomeEmpresa(data.nome_empresa || "")
        setWhatsappConectadoNumero(String(data.whatsapp_conectado_numero || "").replace(/\D/g, ""))
        setIaAtiva(Boolean(data.ia_ativa))
        setIaAutorizada(data.ia_autorizada !== false)
        setIaAtivacaoSolicitada(Boolean(data.ia_ativacao_solicitada))
        setNomeAgente(data.nome_agente || "")
        setIdentificarComoIa(data.identificar_como_ia !== false)
        setInstagram(data.instagram || "")
        setSite(data.site || "")

        if (data.ia_horarios && typeof data.ia_horarios === "object") {
          setHorarioSegSex(data.ia_horarios.seg_sex || "08:00 às 18:00")
          setHorarioSabado(data.ia_horarios.sabado || "08:00 às 13:00")
          setHorarioDomingo(data.ia_horarios.domingo || "Fechado")
        } else {
          const h = parseHorarioLoja(data.horario_funcionamento || "")
          setHorarioSegSex(h.segSex)
          setHorarioSabado(h.sabado)
          setHorarioDomingo(h.domingo)
        }

        setIaDiasResposta(parseDiasResposta(data.ia_dias_resposta))
        setDatasEspeciais(parseDatasEspeciais(data.datas_especiais))

        if (data.endereco_estruturado) {
          setEndereco({
            cep: data.endereco_estruturado.cep || "",
            rua: data.endereco_estruturado.rua || "",
            numero: data.endereco_estruturado.numero || "",
            complemento: data.endereco_estruturado.complemento || "",
            bairro: data.endereco_estruturado.bairro || "",
            cidade: data.endereco_estruturado.cidade || "",
            estado: data.endereco_estruturado.estado || "",
          })
        } else if (data.endereco) {
          setEndereco((p) => ({ ...p, rua: data.endereco }))
        }

        setAvisoModo(
          data.aviso_modo === "roleta"
            ? "roleta"
            : data.aviso_modo === "instancia_fixa"
            ? "instancia_fixa"
            : "fixo"
        )
        if (Array.isArray(data.aviso_numeros) && data.aviso_numeros.length > 0) {
          setAvisoNumeros(data.aviso_numeros.map((n: string) => maskPhone(String(n))))
        } else if (data.numero_aviso) {
          setAvisoNumeros([maskPhone(String(data.numero_aviso))])
        }

        if (Array.isArray(data.roleta_vendedores) && data.roleta_vendedores.length > 0) {
          setRoletaVendedores(
            data.roleta_vendedores.map((v: any) => ({
              nome: v.nome || "",
              whatsapp: maskPhone(String(v.whatsapp || "")),
            }))
          )
        }

        if (data.followup_config) {
          setFollowupAtivo(data.followup_config.ativo !== false)
          setFollowupNaoMadrugada(data.followup_config.nao_enviar_madrugada !== false)
          if (Array.isArray(data.followup_config.etapas) && data.followup_config.etapas.length > 0) {
            setFollowupEtapas(data.followup_config.etapas.slice(0, 5))
          }
        }

        if (Array.isArray(data.ia_numeros_teste) && data.ia_numeros_teste.length > 0) {
          const formatted = data.ia_numeros_teste.map((n: string) => maskPhone(String(n)))
          if (!formatted.some((n: string) => n.replace(/\D/g, "") === "11939151925")) {
            formatted.unshift("(11) 93915-1925")
          }
          setIaNumerosTeste(formatted)
        }

        setSimulacaoAtiva(Boolean(data.simulacao_ativa))
        if (
          data.simulacao_resposta_cliente === "vendedor_contato" ||
          data.simulacao_resposta_cliente === "aprovada_todas" ||
          data.simulacao_resposta_cliente === "bancos_aprovados"
        ) {
          setSimulacaoRespostaCliente(data.simulacao_resposta_cliente)
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const handleSolicitarAtivacao = async () => {
    setSolicitandoAtivacao(true)
    setError("")
    try {
      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solicitar_ativacao_ia: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao solicitar ativação")
      setIaAtivacaoSolicitada(true)
      setSavedMsg("Solicitação de ativação enviada! Nossa equipe irá revisar e liberar sua IA em breve.")
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSolicitandoAtivacao(false)
    }
  }

  const handleToggleIaAtiva = async () => {
    const next = !iaAtiva
    setTogglingIa(true)
    setError("")
    try {
      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ia_ativa: next }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao alterar status da IA")
      setIaAtiva(next)
    } catch (err: any) {
      setError(err.message)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setTogglingIa(false)
    }
  }

  const handleCepChange = async (val: string) => {
    const masked = maskCep(val)
    setEndereco((p) => ({ ...p, cep: masked }))
    const digits = masked.replace(/\D/g, "")
    if (digits.length === 8) {
      setBuscandoCep(true)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
        const data = await res.json()
        if (!data.erro) {
          setEndereco((p) => ({
            ...p,
            rua: data.logradouro || p.rua,
            bairro: data.bairro || p.bairro,
            cidade: data.localidade || p.cidade,
            estado: data.uf || p.estado,
          }))
        }
      } catch {}
      setBuscandoCep(false)
    }
  }

  const aplicarAtalhoHorarios = (tipo: "fora_expediente" | "24h") => {
    if (tipo === "24h") {
      const next: any = {}
      DIAS_SEMANA.forEach((d) => {
        next[d.chave] = { modo: "24h", inicio: "00:00", fim: "23:59" }
      })
      setIaDiasResposta(next)
    } else {
      setIaDiasResposta(DEFAULT_DIAS_RESPOSTA)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setSavedMsg("")

    if (!nomeAgente.trim()) {
      setError("Informe o nome da atendente IA.")
      return
    }

    const horarioTexto = `Segunda a Sexta: ${horarioSegSex} | Sábado: ${horarioSabado} | Domingo e Feriados: ${horarioDomingo}`
    const enderecoFormatado = `${endereco.rua}${endereco.numero ? `, ${endereco.numero}` : ""}${endereco.complemento ? ` (${endereco.complemento})` : ""}${endereco.bairro ? ` - ${endereco.bairro}` : ""}${endereco.cidade ? `, ${endereco.cidade}` : ""}${endereco.estado ? ` - ${endereco.estado}` : ""}${endereco.cep ? ` - CEP: ${endereco.cep}` : ""}`

    const cleanAvisoNums = avisoNumeros.map((n) => n.replace(/\D/g, "")).filter((n) => n.length >= 10)
    const cleanRoleta = roletaVendedores
      .filter((v) => v.nome.trim() && v.whatsapp.replace(/\D/g, "").length >= 10)
      .map((v) => ({ nome: v.nome.trim(), whatsapp: v.whatsapp.replace(/\D/g, "") }))

    if (whatsappConectadoNumero) {
      if (avisoModo === "fixo" && cleanAvisoNums.some((n) => n === whatsappConectadoNumero)) {
        setError("O número conectado na IA não pode ser usado em WhatsApp dos Responsáveis. Informe outro número ou escolha 'Receber avisos no WhatsApp da IA'.")
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
      if (avisoModo === "roleta" && cleanRoleta.some((v) => v.whatsapp === whatsappConectadoNumero)) {
        setError("O número conectado na IA não pode ser usado na Roleta de Vendedores. Informe outro número ou escolha 'Receber avisos no WhatsApp da IA'.")
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
    }

    setSaving(true)
    try {
      const res = await fetch("/api/client/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ia_ativa: iaAtiva,
          nome_agente: nomeAgente.trim(),
          identificar_como_ia: identificarComoIa,
          instagram: instagram.trim(),
          site: site.trim(),
          ia_horarios: {
            seg_sex: horarioSegSex,
            sabado: horarioSabado,
            domingo: horarioDomingo,
          },
          datas_especiais: datasEspeciais,
          horario_funcionamento: horarioTexto,
          endereco: enderecoFormatado,
          endereco_estruturado: endereco,
          ia_dias_resposta: iaDiasResposta,
          aviso_modo: avisoModo,
          numero_aviso: cleanAvisoNums[0] || "",
          aviso_numeros: cleanAvisoNums,
          roleta_vendedores: cleanRoleta,
          ia_numeros_teste: iaNumerosTeste.map((n) => n.replace(/\D/g, "")).filter((n) => n.length >= 10),
          simulacao_ativa: simulacaoAtiva,
          simulacao_resposta_cliente: simulacaoRespostaCliente,
          followup_config: {
            ativo: followupAtivo,
            nao_enviar_madrugada: followupNaoMadrugada,
            etapas: followupEtapas.slice(0, 5),
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao salvar configurações")
      setSavedMsg("Configurações salvas e prompt da IA atualizado com sucesso!")
      router.refresh()
    } catch (err: any) {
      setError(err.message)
      window.scrollTo({ top: 0, behavior: "smooth" })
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
      {/* Cabeçalho + Botão Ligar/Desligar IA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Configurações da IA & Loja</h1>
          <p className="text-xs text-slate-500">
            Ajuste os dados da {nomeEmpresa || "sua concessionária"} e o comportamento da sua atendente virtual.
          </p>
        </div>

        {!iaAutorizada ? (
          iaAtivacaoSolicitada ? (
            <div className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border bg-amber-50 border-amber-200 text-amber-800 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>Solicitação enviada — Aguardando autorização da equipe</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSolicitarAtivacao}
              disabled={solicitandoAtivacao}
              className="px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              {solicitandoAtivacao ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
              {solicitandoAtivacao ? "Enviando..." : "Solicitar Ativação da IA"}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={handleToggleIaAtiva}
            disabled={togglingIa}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors cursor-pointer shrink-0 ${
              iaAtiva
                ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                : "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
            }`}
          >
            {togglingIa ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
            {iaAtiva ? "IA Ligada (Atendendo Leads)" : "IA Desligada (Pausada)"}
          </button>
        )}
      </div>

      {error && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Atenção</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
              </div>
            </div>
            {/* 8. Simulação Bancária Automática */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">8. Simulação Bancária Automática</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {simulacaoAtiva
                  ? "Ativada: os menus de Bancos e Simulações ficam disponíveis no painel para você conectar seus bancos."
                  : "Desativada: os menus de Bancos e Simulações ficam ocultos e a IA não realiza simulações automáticas."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSimulacaoAtiva((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                simulacaoAtiva ? "bg-indigo-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`block w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                  simulacaoAtiva ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {simulacaoAtiva && (
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-800">
                O que enviar para o cliente após a simulação?
              </label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  {
                    id: "bancos_aprovados" as const,
                    title: "Mandar bancos aprovados",
                    desc: "Envia ao cliente os bancos e parcelas aprovadas automaticamente.",
                  },
                  {
                    id: "vendedor_contato" as const,
                    title: "Avisar que foi feita a simulação e que um vendedor entrará em contato",
                    desc: "Não exibe condições bancárias ao cliente, apenas confirma que a equipe entrará em contato.",
                  },
                  {
                    id: "aprovada_todas" as const,
                    title: "Avisar que a simulação foi aprovada (todas as simulações)",
                    desc: "Informa ao cliente que há ótimas notícias e que um vendedor entrará em contato.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSimulacaoRespostaCliente(opt.id)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      simulacaoRespostaCliente === opt.id
                        ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setError("")}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {savedMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Tudo certo!</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{savedMsg}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSavedMsg("")}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Identidade da IA */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>1. Identidade da Atendente IA & Redes</span>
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
          </div>
        </div>

        {/* 2. Horário de Funcionamento da Loja */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>2. Horário de Funcionamento da Loja (Para agendamento de visitas)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: "Segunda a Sexta", value: horarioSegSex, setter: setHorarioSegSex, defIni: "08:00", defFim: "18:00" },
              { label: "Sábado", value: horarioSabado, setter: setHorarioSabado, defIni: "08:00", defFim: "13:00" },
              { label: "Domingo", value: horarioDomingo, setter: setHorarioDomingo, defIni: "09:00", defFim: "13:00" },
            ].map((item) => {
              const parsed = parseIntervalo(item.value, item.defIni, item.defFim)
              return (
                <div key={item.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">{item.label}</label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={parsed.fechado}
                        onChange={(e) => item.setter(formatIntervalo(e.target.checked, parsed.inicio, parsed.fim))}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      Fechado
                    </label>
                  </div>
                  {!parsed.fechado ? (
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>das</span>
                      <input
                        type="time"
                        value={parsed.inicio}
                        onChange={(e) => item.setter(formatIntervalo(false, e.target.value, parsed.fim))}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                      />
                      <span>às</span>
                      <input
                        type="time"
                        value={parsed.fim}
                        onChange={(e) => item.setter(formatIntervalo(false, parsed.inicio, e.target.value))}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                      />
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-slate-400 py-1.5">Loja fechada</div>
                  )}
                </div>
              )
            })}
          </div>

          <DatasEspeciaisEditor value={datasEspeciais} onChange={setDatasEspeciais} />
        </div>

        {/* 3. Dias e Horários que a IA pode Responder */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">3. Dias e Horários que a IA pode Responder no WhatsApp</h3>
                <p className="text-xs text-slate-500">
                  Defina para cada dia se a IA responde 24h, apenas em horários específicos (ex: das 18h às 08h do dia seguinte) ou fica pausada.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => aplicarAtalhoHorarios("fora_expediente")}
                className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-indigo-100"
              >
                <Moon className="w-3.5 h-3.5" />
                Fora do Expediente
              </button>
              <button
                type="button"
                onClick={() => aplicarAtalhoHorarios("24h")}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-emerald-100"
              >
                <Zap className="w-3.5 h-3.5" />
                Sempre 24 Horas
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {DIAS_SEMANA.map((dia) => {
              const cfg = iaDiasResposta[dia.chave]
              const viraNoite = cfg.modo === "horario" && cfg.fim < cfg.inicio
              return (
                <div key={dia.chave} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-800 w-32 shrink-0">{dia.label}</span>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1">
                      {(["24h", "horario", "desativado"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setIaDiasResposta((p) => ({
                              ...p,
                              [dia.chave]: { ...p[dia.chave], modo: m },
                            }))
                          }
                          className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            cfg.modo === m
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {m === "24h" ? "24 Horas" : m === "horario" ? "Horário" : "Desativar"}
                        </button>
                      ))}
                    </div>

                    {cfg.modo === "horario" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500">Das</span>
                        <input
                          type="time"
                          value={cfg.inicio}
                          onChange={(e) =>
                            setIaDiasResposta((p) => ({
                              ...p,
                              [dia.chave]: { ...p[dia.chave], inicio: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
                        />
                        <span className="text-xs text-slate-500">até</span>
                        <input
                          type="time"
                          value={cfg.fim}
                          onChange={(e) =>
                            setIaDiasResposta((p) => ({
                              ...p,
                              [dia.chave]: { ...p[dia.chave], fim: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
                        />
                        {viraNoite && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-medium">
                            <Moon className="w-3 h-3" />
                            Vira a noite (até o dia seguinte)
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

        {/* 4. Endereço Físico */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin className="w-4 h-4 text-indigo-600" />
            <span>4. Endereço Físico da Concessionária (Para localização e visitas)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CEP (Auto)</label>
              <div className="relative">
                <input
                  type="text"
                  value={endereco.cep}
                  onChange={(e) => handleCepChange(e.target.value)}
                  placeholder="00000-000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                {buscandoCep && <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600 absolute right-3 top-3" />}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rua / Avenida</label>
              <input
                type="text"
                value={endereco.rua}
                onChange={(e) => setEndereco((p) => ({ ...p, rua: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Número</label>
              <input
                type="text"
                value={endereco.numero}
                onChange={(e) => setEndereco((p) => ({ ...p, numero: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Complemento</label>
              <input
                type="text"
                value={endereco.complemento}
                onChange={(e) => setEndereco((p) => ({ ...p, complemento: e.target.value }))}
                placeholder="Ex: Sala 2 / Loja B"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bairro</label>
              <input
                type="text"
                value={endereco.bairro}
                onChange={(e) => setEndereco((p) => ({ ...p, bairro: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cidade</label>
              <input
                type="text"
                value={endereco.cidade}
                onChange={(e) => setEndereco((p) => ({ ...p, cidade: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Estado (UF)</label>
              <input
                type="text"
                value={endereco.estado}
                onChange={(e) => setEndereco((p) => ({ ...p, estado: e.target.value.toUpperCase().slice(0, 2) }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </div>
          </div>
        </div>

        {/* 5. Avisos dos Leads */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Phone className="w-4 h-4 text-indigo-600" />
              <span>5. Número para Avisar sobre os Leads (Visitas Agendadas e Simulações)</span>
            </div>
            {whatsappConectadoNumero && (
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200">
                IA: {maskPhone(whatsappConectadoNumero)}
              </span>
            )}
          </div>

          {whatsappConectadoNumero && avisoModo !== "instancia_fixa" && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Importante:</strong> em Responsáveis ou Roleta, o número não pode ser o mesmo conectado na IA ({maskPhone(whatsappConectadoNumero)}). Se quiser receber no mesmo WhatsApp, selecione <strong>Receber avisos no WhatsApp da IA</strong>.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setAvisoModo("fixo")}
              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                avisoModo === "fixo"
                  ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Phone className="w-4 h-4 text-indigo-600" />
                <span>WhatsApp dos Responsáveis</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Envia todos os alertas ao mesmo tempo para os números cadastrados abaixo.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAvisoModo("roleta")}
              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                avisoModo === "roleta"
                  ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Roleta de Vendedores</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Distribui os alertas em rodízio entre a equipe de vendedores cadastrada.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAvisoModo("instancia_fixa")}
              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                avisoModo === "instancia_fixa"
                  ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Receber avisos no WhatsApp da IA</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Os alertas chegam diretamente no mesmo número de WhatsApp conectado à IA.
              </p>
            </button>
          </div>

          {avisoModo === "instancia_fixa" ? (
            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-indigo-900">
              <strong>Ativado:</strong> os avisos de novos agendamentos e simulações serão enviados automaticamente para o WhatsApp principal da loja conectado à IA.
            </div>
          ) : avisoModo === "fixo" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">WhatsApp(s) para receber os avisos</label>
                <button
                  type="button"
                  onClick={() => setAvisoNumeros((p) => [...p, ""])}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar número
                </button>
              </div>
              {avisoNumeros.map((num, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={num}
                    onChange={(e) => {
                      const next = [...avisoNumeros]
                      next[idx] = maskPhone(e.target.value)
                      setAvisoNumeros(next)
                    }}
                    placeholder="(11) 99999-9999"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  {avisoNumeros.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAvisoNumeros((p) => p.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Vendedores na Roleta</label>
                <button
                  type="button"
                  onClick={() => setRoletaVendedores((p) => [...p, { nome: "", whatsapp: "" }])}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar vendedor
                </button>
              </div>
              {roletaVendedores.map((v, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={v.nome}
                    onChange={(e) => {
                      const next = [...roletaVendedores]
                      next[idx].nome = e.target.value
                      setRoletaVendedores(next)
                    }}
                    placeholder="Nome do vendedor"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={v.whatsapp}
                    onChange={(e) => {
                      const next = [...roletaVendedores]
                      next[idx].whatsapp = maskPhone(e.target.value)
                      setRoletaVendedores(next)
                    }}
                    placeholder="(11) 99999-9999"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  {roletaVendedores.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRoletaVendedores((p) => p.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Régua de Follow-up */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">6. Régua de Follow-up Inteligente (até 5 etapas)</h3>
              <p className="text-xs text-slate-500">Reengaja leads que pararam de responder.</p>
            </div>
            <button
              type="button"
              onClick={() => setFollowupAtivo((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                followupAtivo ? "bg-emerald-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`block w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                  followupAtivo ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {followupAtivo && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={followupNaoMadrugada}
                  onChange={(e) => setFollowupNaoMadrugada(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Não enviar follow-up de madrugada (entre 22h e 08h)</span>
              </label>

              {followupEtapas.map((etapa, idx) => (
                <div key={etapa.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-[11px]">
                        {idx + 1}
                      </span>
                      <span className="text-slate-600">Após</span>
                      <input
                        type="number"
                        min={1}
                        value={etapa.tempo_valor}
                        onChange={(e) => {
                          const next = [...followupEtapas]
                          next[idx].tempo_valor = Number(e.target.value) || 1
                          setFollowupEtapas(next)
                        }}
                        className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                      />
                      <select
                        value={etapa.tempo_unidade}
                        onChange={(e) => {
                          const next = [...followupEtapas]
                          next[idx].tempo_unidade = e.target.value as FollowupEtapa["tempo_unidade"]
                          setFollowupEtapas(next)
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="minutos">Minutos</option>
                        <option value="horas">Horas</option>
                        <option value="dias">Dias</option>
                      </select>
                    </div>
                    {followupEtapas.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFollowupEtapas((p) => p.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Instrução para a IA gerar a mensagem (não é o texto literal enviado ao cliente):
                    </label>
                    <input
                      type="text"
                      value={etapa.instrucao_ia}
                      onChange={(e) => {
                        const next = [...followupEtapas]
                        next[idx].instrucao_ia = e.target.value
                        setFollowupEtapas(next)
                      }}
                      placeholder="Diretriz para a IA gerar a mensagem..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                    />
                  </div>
                </div>
              ))}

              {followupEtapas.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setFollowupEtapas((p) => [
                      ...p,
                      {
                        id: String(Date.now()),
                        ordem: p.length + 1,
                        tempo_valor: 2,
                        tempo_unidade: "dias",
                        tipo_mensagem: "ia_contextual",
                        instrucao_ia: "Novo contato amigável verificando se o cliente ainda procura o veículo.",
                        mensagem_fixa: "",
                      },
                    ])
                  }
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar etapa ({followupEtapas.length}/5)
                </button>
              )}
            </div>
          )}
        </div>

        {/* 7. Números Autorizados para Teste da IA */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">7. Números Autorizados para Teste da IA</h3>
            <p className="text-xs text-slate-500 mt-1">
              Serve para quando a IA estiver <strong>desligada (pausada)</strong>: apenas os números cadastrados abaixo conseguem conversar com a IA para você testar e verificar se está tudo funcionando corretamente antes de liberar para todos os clientes.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={novoNumeroTeste}
              onChange={(e) => setNovoNumeroTeste(maskPhone(e.target.value))}
              placeholder="(11) 99999-9999"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono bg-white"
            />
            <button
              type="button"
              onClick={() => {
                if (novoNumeroTeste.replace(/\D/g, "").length >= 10) {
                  if (!iaNumerosTeste.includes(novoNumeroTeste)) {
                    setIaNumerosTeste((p) => [...p, novoNumeroTeste])
                  }
                  setNovoNumeroTeste("")
                }
              }}
              className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold border border-indigo-200 cursor-pointer hover:bg-indigo-100"
            >
              + Adicionar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {iaNumerosTeste.map((n) => {
              const isFixo = n.replace(/\D/g, "") === "11939151925"
              return (
                <span
                  key={n}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700"
                >
                  {n}
                  {isFixo ? (
                    <span className="text-[10px] font-sans font-semibold text-indigo-600">Fixo</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIaNumerosTeste((p) => p.filter((x) => x !== n))}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        </div>

        {/* 8. Simulação Bancária Automática */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">8. Simulação Bancária Automática</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {simulacaoAtiva
                  ? "Ativada: os menus de Bancos e Simulações ficam disponíveis no painel para você conectar seus bancos."
                  : "Desativada: os menus de Bancos e Simulações ficam ocultos e a IA não realiza simulações automáticas."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSimulacaoAtiva((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                simulacaoAtiva ? "bg-indigo-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`block w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                  simulacaoAtiva ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {simulacaoAtiva && (
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-800">
                O que enviar para o cliente após a simulação?
              </label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  {
                    id: "bancos_aprovados" as const,
                    title: "Mandar bancos aprovados",
                    desc: "Envia ao cliente os bancos e parcelas aprovadas automaticamente.",
                  },
                  {
                    id: "vendedor_contato" as const,
                    title: "Avisar que foi feita a simulação e que um vendedor entrará em contato",
                    desc: "Não exibe condições bancárias ao cliente, apenas confirma que a equipe entrará em contato.",
                  },
                  {
                    id: "aprovada_todas" as const,
                    title: "Avisar que a simulação foi aprovada (todas as simulações)",
                    desc: "Informa ao cliente que há ótimas notícias e que um vendedor entrará em contato.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSimulacaoRespostaCliente(opt.id)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                      simulacaoRespostaCliente === opt.id
                        ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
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
