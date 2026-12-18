"use client"

import { useState, useEffect, useRef } from "react"
import { useParams } from "next/navigation"
import {
  getBankConnectionState,
  bankHasCredentialsSent,
  type BankConnectionState,
} from "@/lib/zinix/bank-fields"
import {
  SISTEMAS_ESTOQUE,
  getSistemaEstoqueConfig,
  buildEstoqueSyncConfig,
  type SistemaEstoqueId,
} from "@/lib/estoque/sistemas-config"
import {
  Building2,
  MapPin,
  Clock,
  Sparkles,
  Bell,
  Smartphone,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  AlertCircle,
  Lock,
  Info,
  Plus,
  Trash2,
  Check,
  Eye,
  EyeOff,
  Copy,
  KeyRound,
  PlayCircle,
  Moon,
  Zap,
  Users,
  ShieldCheck,
  Globe,
} from "lucide-react"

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

function maskCpf(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Descobre se um campo de banco é CPF ou CNPJ pela chave, rótulo ou exemplo. */
function bankFieldDocType(f: { key?: string; label?: string; placeholder?: string }): "cpf" | "cnpj" | null {
  const txt = `${f.key || ""} ${f.label || ""}`.toLowerCase()
  if (/cnpj/.test(txt) || /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(f.placeholder || "")) return "cnpj"
  if (/\bcpf|cpf_/.test(txt) || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(f.placeholder || "")) return "cpf"
  return null
}

function maskCnpj(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 14)
  if (digits.length <= 2) return digits
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`
}

function normPhoneDigits(val: string): string {
  const d = String(val || "").replace(/\D/g, "")
  return d.startsWith("55") && d.length >= 12 ? d.slice(2) : d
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
  {
    id: "fu-1",
    ordem: 1,
    tempo_valor: 1,
    tempo_unidade: "horas",
    tipo_mensagem: "ia_contextual",
    instrucao_ia: "Reengajamento suave e amigável perguntando se conseguiu ver as informações anteriores e se restou alguma dúvida sobre o veículo.",
    mensagem_fixa: "Olá {nome}! Tudo bem? Conseguiu dar uma olhadinha no que te enviei sobre o veículo? Ficou alguma dúvida?",
  },
  {
    id: "fu-2",
    ordem: 2,
    tempo_valor: 5,
    tempo_unidade: "horas",
    tipo_mensagem: "ia_contextual",
    instrucao_ia: "Gatilho de oportunidade e escassez, lembrando que o veículo tem alta procura e convidando para conhecer ou fazer um test-drive.",
    mensagem_fixa: "{nome}, passando para te avisar que esse modelo tem bastante procura na loja. Gostaria de agendar um horário para ver de perto ou fazer um test-drive?",
  },
  {
    id: "fu-3",
    ordem: 3,
    tempo_valor: 1,
    tempo_unidade: "dias",
    tipo_mensagem: "ia_contextual",
    instrucao_ia: "Condições facilitadas de entrada/financiamento ou oferta de opções semelhantes no estoque da loja.",
    mensagem_fixa: "Oi {nome}, temos condições especiais de entrada e taxas diferenciadas nesta semana. Se quiser, posso rodar uma simulação rápida sem compromisso!",
  },
  {
    id: "fu-4",
    ordem: 4,
    tempo_valor: 3,
    tempo_unidade: "dias",
    tipo_mensagem: "ia_contextual",
    instrucao_ia: "Fechamento respeitoso, avisando que vai pausar o contato para não incomodar, mas permanecendo à disposição.",
    mensagem_fixa: "{nome}, para não te incomodar, vou pausar as mensagens por aqui. Se ainda tiver interesse no veículo, é só me dar um toque que retomo seu atendimento!",
  },
  {
    id: "fu-5",
    ordem: 5,
    tempo_valor: 5,
    tempo_unidade: "dias",
    tipo_mensagem: "ia_contextual",
    instrucao_ia: "Reengajamento da etapa 5 com abordagem consultiva e convidando para conhecer a loja ou simular entrada.",
    mensagem_fixa: "Olá {nome}! Tudo bem? Gostaria de saber se ainda tem interesse nas condições do veículo ou se posso te apresentar outras opções?",
  },
]

export default function OnboardingPage() {
  const params = useParams()
  const token = params?.token as string

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [onboardingData, setOnboardingData] = useState<any>(null)
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  // PASSO 1: Dados da Concessionária & Acesso ao Painel
  const [nomeEmpresa, setNomeEmpresa] = useState("")
  const [razaoSocial, setRazaoSocial] = useState("")
  const [cnpj, setCnpj] = useState("")
  const [emailAcesso, setEmailAcesso] = useState("")
  const [senhaAcesso, setSenhaAcesso] = useState("")
  const [showSenha, setShowSenha] = useState(false)
  const [endereco, setEndereco] = useState({
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    estado: "SP",
  })
  const [buscandoCep, setBuscandoCep] = useState(false)

  // PASSO 2: Conexão WhatsApp (Uazapi)
  const [instanciaWhatsapp, setInstanciaWhatsapp] = useState("")
  const [instanciaToken, setInstanciaToken] = useState("")
  const [whatsappTelefoneInput, setWhatsappTelefoneInput] = useState("")
  const [whatsappPaircode, setWhatsappPaircode] = useState<string | null>(null)
  const [copiedPaircode, setCopiedPaircode] = useState(false)
  const [showTutorialVideo, setShowTutorialVideo] = useState(false)
  const [whatsappConectado, setWhatsappConectado] = useState(false)
  const [whatsappNumeroConectado, setWhatsappNumeroConectado] = useState("")
  const [gerandoCodigo, setGerandoCodigo] = useState(false)
  const [checandoConexao, setChecandoConexao] = useState(false)
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null)

  // PASSO 3: Identidade da IA & Horários
  const [nomeIa, setNomeIa] = useState("Liv")
  const [instagram, setInstagram] = useState("")
  const [site, setSite] = useState("")
  const [falarAssistenteVirtual, setFalarAssistenteVirtual] = useState(true)
  const [horarios, setHorarios] = useState({
    seg_sex: "08:00 às 18:00",
    sabado: "08:00 às 13:00",
    domingo: "Fechado",
  })
  const [iaDiasResposta, setIaDiasResposta] = useState<Record<DiaChave, DiaConfig>>(DEFAULT_DIAS_RESPOSTA)

  // PASSO 4: Avisos, Follow-up (máx 5) & Números de Teste
  const [notificacaoModo, setNotificacaoModo] = useState<"loja_fixo" | "roleta" | "instancia_fixa">("loja_fixo")
  const [notificacaoWhatsappsFixos, setNotificacaoWhatsappsFixos] = useState<string[]>([""])
  const [notificacaoVendedores, setNotificacaoVendedores] = useState<Array<{ nome: string; telefone: string }>>([
    { nome: "", telefone: "" },
  ])
  const [followupAtivo, setFollowupAtivo] = useState(true)
  const [followupNaoEnviarMadrugada, setFollowupNaoEnviarMadrugada] = useState(true)
  const [followupEtapas, setFollowupEtapas] = useState<FollowupEtapa[]>(DEFAULT_FOLLOWUP_ETAPAS)
  const [iaNumerosTeste, setIaNumerosTeste] = useState<string[]>(["(11) 93915-1925"])
  const [novoNumeroTeste, setNovoNumeroTeste] = useState("")
  const [ativarSimulacao, setAtivarSimulacao] = useState(true)
  const [simulacaoRespostaCliente, setSimulacaoRespostaCliente] = useState<
    "bancos_aprovados" | "vendedor_contato" | "aprovada_todas"
  >("bancos_aprovados")
  const [sistemaEstoque, setSistemaEstoque] = useState<SistemaEstoqueId>("crm_proprio")
  const [copiedEmailTemplate, setCopiedEmailTemplate] = useState(false)
  const [estoqueXmlUrl, setEstoqueXmlUrl] = useState("")
  const [estoqueChave1, setEstoqueChave1] = useState("")
  const [estoqueChave2, setEstoqueChave2] = useState("")
  const [estoqueChave3, setEstoqueChave3] = useState("")
  const [manualVeiculos, setManualVeiculos] = useState<any[]>([])
  const [novoVeiculo, setNovoVeiculo] = useState({
    tipo: "Carro",
    marca: "",
    modelo: "",
    versao: "",
    ano: "",
    cor: "",
    quilometragem: "",
    combustivel: "",
    cambio: "",
    valor_venda: "",
    opcionais: "",
    fotos: [] as string[],
  })
  const [uploadingFotos, setUploadingFotos] = useState(false)
  const [opcionalInput, setOpcionalInput] = useState("")
  const [opcionaisList, setOpcionaisList] = useState<string[]>([])
  const [adicionandoVeiculo, setAdicionandoVeiculo] = useState(false)
  const [sincronizandoEstoque, setSincronizandoEstoque] = useState(false)
  const [estoquePreview, setEstoquePreview] = useState<{ total: number; veiculos: any[] } | null>(null)
  const [idLojaZinix, setIdLojaZinix] = useState("")
  const [criandoLojaZinix, setCriandoLojaZinix] = useState(false)
  const [zinixBanks, setZinixBanks] = useState<any[]>([])
  const [selectedBank, setSelectedBank] = useState<any>(null)
  const [bankSchemaFields, setBankSchemaFields] = useState<any[]>([])
  const [loadingBankSchema, setLoadingBankSchema] = useState(false)
  const [bankForm, setBankForm] = useState<Record<string, string>>({})
  const [savingBank, setSavingBank] = useState(false)

  useEffect(() => {
    const fetchOnboarding = async () => {
      try {
        const res = await fetch(`/api/onboarding/${token}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Link de onboarding inválido")

        setOnboardingData(data.onboarding)
        if (data.onboarding.status === "concluido") {
          setSubmitted(true)
        }
        if (data.onboarding.nome_cliente) {
          setNomeEmpresa(data.onboarding.nome_cliente)
        }
        if (data.onboarding.instancia_whatsapp) {
          setInstanciaWhatsapp(data.onboarding.instancia_whatsapp)
        }
        if (data.onboarding.whatsapp_conectado) {
          setWhatsappConectado(true)
        }
        if (data.numero_whatsapp_conectado || data.onboarding.numero_whatsapp) {
          setWhatsappNumeroConectado(
            maskPhone(normPhoneDigits(String(data.numero_whatsapp_conectado || data.onboarding.numero_whatsapp)))
          )
        }
        if (data.onboarding.respostas_json) {
          try {
            const saved =
              typeof data.onboarding.respostas_json === "string"
                ? JSON.parse(data.onboarding.respostas_json)
                : data.onboarding.respostas_json
            if (saved && typeof saved === "object") {
              const savedStep = Number(saved.step_atual)
              if (Number.isFinite(savedStep) && savedStep >= 1) {
                setStep(savedStep)
              }
              if (saved.nomeEmpresa) setNomeEmpresa(saved.nomeEmpresa)
              if (saved.razaoSocial) setRazaoSocial(saved.razaoSocial)
              if (saved.cnpj) setCnpj(saved.cnpj)
              if (saved.emailAcesso || saved.email_acesso)
                setEmailAcesso(String(saved.emailAcesso || saved.email_acesso))
              if (!saved.whatsappNumeroConectado && saved.whatsapp_numero_conectado)
                setWhatsappNumeroConectado(maskPhone(normPhoneDigits(String(saved.whatsapp_numero_conectado))))
              if (saved.senhaAcesso) setSenhaAcesso(saved.senhaAcesso)
              if (saved.whatsappNumeroConectado)
                setWhatsappNumeroConectado(maskPhone(normPhoneDigits(String(saved.whatsappNumeroConectado))))
              if (saved.endereco) setEndereco(saved.endereco)
              if (saved.nomeIa) setNomeIa(saved.nomeIa)
              if (saved.instagram) setInstagram(saved.instagram)
              if (saved.site) setSite(saved.site)
              if (typeof saved.falarAssistenteVirtual === "boolean")
                setFalarAssistenteVirtual(saved.falarAssistenteVirtual)
              if (saved.iaDiasResposta) setIaDiasResposta(saved.iaDiasResposta)
              if (typeof saved.ativarSimulacao === "boolean")
                setAtivarSimulacao(saved.ativarSimulacao)
              if (saved.simulacaoRespostaCliente)
                setSimulacaoRespostaCliente(saved.simulacaoRespostaCliente)
              if (saved.estoqueSistema) setSistemaEstoque(saved.estoqueSistema as SistemaEstoqueId)
              if (saved.idLojaZinix) setIdLojaZinix(String(saved.idLojaZinix))
              if (saved.estoqueXmlUrl) setEstoqueXmlUrl(saved.estoqueXmlUrl)
              if (saved.estoqueChave1) setEstoqueChave1(saved.estoqueChave1)
              if (saved.estoqueChave2) setEstoqueChave2(saved.estoqueChave2)
              if (saved.estoqueChave3) setEstoqueChave3(saved.estoqueChave3)
              if (Array.isArray(saved.manualVeiculos) && saved.manualVeiculos.length > 0) {
                setManualVeiculos(saved.manualVeiculos)
              } else if (Array.isArray(data.estoque_ativos) && data.estoque_ativos.length > 0) {
                // Fallback: veículos que já estão gravados no estoque da loja
                setManualVeiculos(data.estoque_ativos)
              }
              if (saved.step_atual && Number(saved.step_atual) >= 1) {
                setStep(Number(saved.step_atual))
              }
            }
          } catch {}
        }
      } catch (err: any) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    if (token) fetchOnboarding()
  }, [token])

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current)
    }
  }, [])

  const handleCepChange = async (val: string) => {
    const masked = maskCep(val)
    setEndereco((prev) => ({ ...prev, cep: masked }))
    const cleaned = masked.replace(/\D/g, "")
    if (cleaned.length === 8) {
      setBuscandoCep(true)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`)
        const data = await res.json()
        if (!data.erro) {
          setEndereco((prev) => ({
            ...prev,
            cep: masked,
            rua: data.logradouro || prev.rua,
            bairro: data.bairro || prev.bairro,
            cidade: data.localidade || prev.cidade,
            estado: data.uf || prev.estado,
          }))
        }
      } catch {}
      setBuscandoCep(false)
    }
  }

  const startPollingStatus = (instToken: string) => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current)
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/onboarding/${token}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "check_status", token: instToken }),
        })
        const data = await res.json()
        if (data.connected) {
          setWhatsappConectado(true)
          setWhatsappPaircode(null)
          if (data.owner) setWhatsappNumeroConectado(maskPhone(normPhoneDigits(data.owner)))
          if (pollTimerRef.current) clearInterval(pollTimerRef.current)
        }
      } catch {}
    }, 5000)
  }

  const handleGerarCodigoConexao = async (forceRecreate = false) => {
    const cleanInst =
      instanciaWhatsapp.trim() ||
      nomeEmpresa
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "") ||
      `loja-${token.slice(0, 6)}`

    const rawDigits = whatsappTelefoneInput.replace(/\D/g, "")
    if (!rawDigits || rawDigits.length < 10) {
      alert("Digite o número do WhatsApp da loja com DDD (ex: (11) 99999-9999).")
      return
    }

    setInstanciaWhatsapp(cleanInst)
    setGerandoCodigo(true)
    setError("")
    try {
      const res = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect_phone",
          nome_instancia: cleanInst,
          phone: rawDigits,
          token: instanciaToken || undefined,
          force_recreate: forceRecreate === true,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao gerar código de conexão")

      if (data.token) setInstanciaToken(data.token)

      if (data.connected) {
        setWhatsappConectado(true)
        setWhatsappPaircode(null)
        setWhatsappNumeroConectado(whatsappTelefoneInput)
      } else if (data.paircode) {
        setWhatsappPaircode(data.paircode)
        setWhatsappNumeroConectado(whatsappTelefoneInput)
        startPollingStatus(data.token)
      }
    } catch (err: any) {
      setError(err.message)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setGerandoCodigo(false)
    }
  }

  const handleCheckManualStatus = async () => {
    if (!instanciaToken) return
    setChecandoConexao(true)
    try {
      const res = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check_status", token: instanciaToken }),
      })
      const data = await res.json()
      if (data.connected) {
        setWhatsappConectado(true)
        setWhatsappPaircode(null)
        if (data.owner) setWhatsappNumeroConectado(maskPhone(normPhoneDigits(data.owner)))
        if (pollTimerRef.current) clearInterval(pollTimerRef.current)
      } else {
        alert("Ainda não detectamos a conexão. Insira o código no WhatsApp do aparelho e tente novamente.")
      }
    } catch {
    } finally {
      setChecandoConexao(false)
    }
  }

  const connectedDigits = normPhoneDigits(whatsappNumeroConectado || whatsappTelefoneInput)

  const validateStep = (s: number): boolean => {
    setError("")
    if (s === 1) {
      if (!nomeEmpresa.trim()) {
        setError("Informe o Nome Fantasia da concessionária.")
        return false
      }
      if (cnpj.replace(/\D/g, "").length !== 14) {
        setError("Informe um CNPJ válido (14 dígitos).")
        return false
      }
      if (!emailAcesso.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAcesso.trim())) {
        setError("Informe um e-mail válido para acessar o painel.")
        return false
      }
      if (!senhaAcesso.trim() || senhaAcesso.trim().length < 6) {
        setError("A senha de acesso ao painel deve ter no mínimo 6 caracteres.")
        return false
      }
      if (!endereco.cep.trim() || !endereco.rua.trim() || !endereco.numero.trim()) {
        setError("Preencha o CEP, rua e número do endereço da loja.")
        return false
      }
      return true
    }
    if (s === 2) {
      if (!whatsappConectado) {
        setError("Conecte o WhatsApp da loja antes de avançar para o próximo passo.")
        return false
      }
      return true
    }
    if (s === 3) {
      if (!nomeIa.trim()) {
        setError("Informe o nome da atendente IA (ex: Sofia).")
        return false
      }
      if (!instagram.trim()) {
        setError("Informe o @Instagram oficial da loja.")
        return false
      }
      return true
    }
    if (s === 4) {
      if (notificacaoModo === "roleta") {
        const validVends = notificacaoVendedores.filter((v) => v.nome.trim() || v.telefone.trim())
        if (validVends.length === 0 || validVends.some((v) => normPhoneDigits(v.telefone).length < 10)) {
          setError("Cadastre pelo menos 1 vendedor com WhatsApp válido na roleta.")
          return false
        }
        if (connectedDigits && validVends.some((v) => normPhoneDigits(v.telefone) === connectedDigits)) {
          setError("O número conectado na IA não pode estar na roleta de avisos. Informe um número diferente.")
          return false
        }
      } else if (notificacaoModo === "loja_fixo") {
        const validFixos = notificacaoWhatsappsFixos.map((n) => n.trim()).filter(Boolean)
        if (validFixos.length === 0 || validFixos.some((n) => normPhoneDigits(n).length < 10)) {
          setError("Informe pelo menos 1 WhatsApp válido com DDD para receber os avisos.")
          return false
        }
        if (connectedDigits && validFixos.some((n) => normPhoneDigits(n) === connectedDigits)) {
          setError("O número conectado na IA não pode ser o mesmo número dos avisos. Informe um telefone diferente.")
          return false
        }
      }
      return true
    }
    if (s === 5) {
      const sis = getSistemaEstoqueConfig(sistemaEstoque)
      const precisaUrl =
        sis.tipoIntegracao === "xml" ||
        sis.tipoIntegracao === "url_webmotors" ||
        sis.tipoIntegracao === "url_mobiauto"
      if (precisaUrl && !/^https?:\/\/\S+/i.test(estoqueXmlUrl.trim())) {
        setError(
          sis.tipoIntegracao === "url_webmotors"
            ? "Cole o link da sua loja na Webmotors (começando com https://)."
            : sis.tipoIntegracao === "url_mobiauto"
              ? "Cole o link da sua loja no Mobiauto (começando com https://)."
              : `Cole o link do XML do estoque do ${sis.nome} (começando com https://).`
        )
        return false
      }
      if (sistemaEstoque === "bndv" && (!estoqueChave1.trim() || !estoqueChave2.trim() || !estoqueChave3.trim())) {
        setError("Preencha as 3 chaves de acesso do BNDV.")
        return false
      }
      if (sistemaEstoque === "loja_conectada" && !estoqueChave1.trim()) {
        setError("Informe o token de API da Loja Conectada.")
        return false
      }
      return true
    }
    if (s === 6 && ativarSimulacao) {
      if (!idLojaZinix || !zinixBanks.some((b) => bankHasCredentialsSent(b))) {
        setError("Conecte pelo menos 1 banco para finalizar.")
        return false
      }
      return true
    }
    return true
  }

  const totalSteps = ativarSimulacao ? 6 : 5

  // ===== Etapa 6: bancos (Zinix) =====
  const [loadingZinixBanks, setLoadingZinixBanks] = useState(false)
  const [bankRequiredKeys, setBankRequiredKeys] = useState<string[]>([])
  const [bankSavedSecrets, setBankSavedSecrets] = useState<string[]>([])
  const [bankSuccessMsg, setBankSuccessMsg] = useState("")

  const bancosComCredenciais = zinixBanks.filter((b) => bankHasCredentialsSent(b))

  const refreshZinixBanks = async (idLoja: string) => {
    if (!idLoja) return
    setLoadingZinixBanks(true)
    try {
      const r = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list_zinix_banks", id_loja_zinix: idLoja }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "Erro ao listar os bancos")
      setZinixBanks(Array.isArray(d.bancos) ? d.bancos : [])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoadingZinixBanks(false)
    }
  }

  // Ao voltar para a Etapa 6 com a loja já vinculada, recarrega os bancos e o status
  useEffect(() => {
    if (step === 6 && idLojaZinix && zinixBanks.length === 0 && !loadingZinixBanks) {
      refreshZinixBanks(idLojaZinix)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, idLojaZinix])

  const handleConectarContaBancaria = async () => {
    setCriandoLojaZinix(true)
    setError("")
    try {
      const r = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ensure_zinix_store",
          cnpj,
          nome: nomeEmpresa,
          razao_social: razaoSocial,
          email: emailAcesso,
          endereco,
        }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "Erro ao conectar conta bancária")
      setIdLojaZinix(d.id_loja_zinix)
      setZinixBanks(Array.isArray(d.bancos) ? d.bancos : [])
    } catch (err: any) {
      setError(err.message)
    } finally {
      setCriandoLojaZinix(false)
    }
  }

  const handleSelecionarBanco = async (b: any) => {
    setSelectedBank(b)
    setBankForm({})
    setBankSchemaFields([])
    setBankRequiredKeys([])
    setBankSavedSecrets([])
    setBankSuccessMsg("")
    setError("")
    setLoadingBankSchema(true)
    try {
      const r = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "get_zinix_bank_schema", id_loja_zinix: idLojaZinix, bank: b.code }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "Erro ao carregar os campos do banco")
      const fields = Array.isArray(d.fields) ? d.fields : []
      const required: string[] = Array.isArray(d.required_keys) ? d.required_keys : fields.map((f: any) => f.key)
      setBankSchemaFields(fields)
      setBankRequiredKeys(required)
      setBankSavedSecrets(Array.isArray(d.configured_secret_fields) ? d.configured_secret_fields : [])
      // Preenche o que já foi salvo antes (campos não sigilosos)
      const prefill: Record<string, string> = {}
      const cfg = d.current_configuration || {}
      for (const f of fields) {
        if (!f.sensitive && cfg[f.key] !== undefined && cfg[f.key] !== null) prefill[f.key] = String(cfg[f.key])
      }
      setBankForm(prefill)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoadingBankSchema(false)
    }
  }

  const handleSalvarBanco = async () => {
    if (!selectedBank) return
    const visiveis = bankSchemaFields.filter((f: any) => bankRequiredKeys.includes(f.key))
    const faltando = visiveis.filter(
      (f: any) => !String(bankForm[f.key] || "").trim() && !(f.sensitive && bankSavedSecrets.includes(f.key))
    )
    if (faltando.length > 0) {
      setError(`Preencha: ${faltando.map((f: any) => f.label || f.key).join(", ")}.`)
      return
    }
    const docInvalido = visiveis.find((f: any) => {
      const v = String(bankForm[f.key] || "").replace(/\D/g, "")
      if (!v) return false
      const t = bankFieldDocType(f)
      return (t === "cpf" && v.length !== 11) || (t === "cnpj" && v.length !== 14)
    })
    if (docInvalido) {
      setError(`${docInvalido.label || docInvalido.key}: número incompleto.`)
      return
    }
    setSavingBank(true)
    setError("")
    try {
      const values: Record<string, string> = {}
      for (const [k, v] of Object.entries(bankForm)) {
        if (String(v).trim() !== "") values[k] = String(v).trim()
      }
      const r = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect_zinix_bank",
          id_loja_zinix: idLojaZinix,
          bank: selectedBank.code,
          values,
        }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "Erro ao conectar banco")
      if (Array.isArray(d.bancos)) setZinixBanks(d.bancos)
      setBankSuccessMsg(
        `${selectedBank.name}: ${d.message || "credenciais enviadas."} Se a loja trabalha com outros bancos, é só clicar no próximo.`
      )
      setSelectedBank(null)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSavingBank(false)
    }
  }

  const BANK_STATE_UI: Record<BankConnectionState, { label: string; card: string; text: string }> = {
    conectado: { label: "Conectado", card: "border-emerald-300 bg-emerald-50/70", text: "text-emerald-700" },
    em_validacao: { label: "Em validação", card: "border-amber-300 bg-amber-50/70", text: "text-amber-700" },
    erro: { label: "Erro — reenviar acesso", card: "border-red-300 bg-red-50/70", text: "text-red-700" },
    desativado: { label: "Desativado — conectar", card: "border-slate-200 bg-white", text: "text-slate-500" },
    disponivel: { label: "Clique para conectar", card: "border-slate-200 bg-white", text: "text-slate-400" },
  }

  const saveProgress = (targetStep: number) => {
    fetch(`/api/onboarding/${token}`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_progress",
        step_atual: targetStep,
        instancia_whatsapp: instanciaWhatsapp || undefined,
        token_whatsapp: instanciaToken || undefined,
        numero_whatsapp: whatsappNumeroConectado || undefined,
        dados: {
          step_atual: targetStep,
          ...(whatsappNumeroConectado ? { whatsappNumeroConectado } : {}),
          nomeEmpresa,
          razaoSocial,
          cnpj,
          emailAcesso,
          senhaAcesso,
          endereco,
          nomeIa,
          instagram,
          site,
          falarAssistenteVirtual,
          iaDiasResposta,
          ativarSimulacao,
          simulacaoRespostaCliente,
          estoqueSistema: sistemaEstoque,
          estoqueXmlUrl,
          estoqueChave1,
          estoqueChave2,
          estoqueChave3,
          manualVeiculos,
          ...(idLojaZinix ? { idLojaZinix } : {}),
        },
      }),
    }).catch(() => {})
  }

  const nextStep = () => {
    if (validateStep(step)) {
      const next = Math.min(totalSteps, step + 1)
      setStep(next)
      saveProgress(next)
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  const prevStep = () => {
    setError("")
    setStep((s) => Math.max(1, s - 1))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e?.preventDefault?.()
    if (step < totalSteps) return
    setError("")

    // Rede de segurança: se algo obrigatório de uma etapa anterior ficou vazio
    // (ex.: link reaberto com dados antigos), volta para aquela etapa com o aviso.
    for (let s = 1; s <= totalSteps; s++) {
      if (!validateStep(s)) {
        if (s !== step) {
          setStep(s)
          saveProgress(s)
        }
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/onboarding/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          nome_empresa: nomeEmpresa.trim(),
          razao_social: razaoSocial.trim() || nomeEmpresa.trim(),
          cnpj: cnpj.trim(),
          email_acesso: emailAcesso.trim().toLowerCase(),
          senha_acesso: senhaAcesso.trim(),
          endereco,
          instancia_whatsapp: instanciaWhatsapp,
          whatsapp_token: instanciaToken,
          whatsapp_conectado: whatsappConectado,
          whatsapp_numero_conectado: whatsappNumeroConectado || whatsappTelefoneInput,
          nome_ia: nomeIa.trim(),
          instagram: instagram.trim(),
          site: site.trim(),
          falar_assistente_virtual: falarAssistenteVirtual,
          horarios,
          ia_dias_resposta: iaDiasResposta,
          notificacao_modo: notificacaoModo,
          notificacao_whatsapps_fixos: notificacaoWhatsappsFixos.map((n) => n.trim()).filter(Boolean),
          notificacao_vendedores: notificacaoVendedores.filter((v) => v.nome.trim() || v.telefone.trim()),
          followup_config: {
            ativo: followupAtivo,
            nao_enviar_madrugada: followupNaoEnviarMadrugada,
            etapas: followupEtapas.slice(0, 5),
          },
          ia_numeros_teste: iaNumerosTeste,
          ativar_modulo_bancario: ativarSimulacao,
          simulacao_resposta_cliente: simulacaoRespostaCliente,
          sistema_estoque: sistemaEstoque,
          estoque_sync_config: buildEstoqueSyncConfig(sistemaEstoque, {
            url: estoqueXmlUrl,
            chave1: estoqueChave1,
            chave2: estoqueChave2,
            chave3: estoqueChave3,
          }),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao finalizar onboarding")
      setSubmitted(true)
    } catch (err: any) {
      setError(err.message)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-medium">Carregando seu ambiente de configuração...</p>
        </div>
      </div>
    )
  }

  if (error && !onboardingData) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center space-y-4 border border-slate-100">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Link Inválido ou Expirado</h1>
          <p className="text-sm text-slate-500">{error}</p>
        </div>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-slate-50 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-3xl shadow-2xl p-8 sm:p-10 text-center space-y-6 border border-indigo-100">
          <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto ring-8 ring-emerald-50/50">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full uppercase tracking-wider">
              Conta Criada com Sucesso
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Tudo Pronto!</h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              A sua loja <strong>{nomeEmpresa}</strong> já foi configurada com sucesso. Seu acesso ao painel já está liberado e a IA está pronta para os testes iniciais!
            </p>
          </div>
          <div className="bg-slate-50 rounded-2xl p-4 text-left border border-slate-100 space-y-1.5 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">Resumo do seu acesso:</p>
            <p>• E-mail: <strong>{emailAcesso}</strong></p>
            <p>• WhatsApp IA: <strong>{whatsappNumeroConectado || "Conectado"}</strong></p>
            <p>• Módulo Bancário: <strong>Liberado no painel para conectar seus bancos</strong></p>
          </div>
          <button
            type="button"
            onClick={() => {
              // Leva o e-mail para a tela de login sem colocá-lo na URL
              try {
                if (emailAcesso) localStorage.setItem("login_email_prefill", emailAcesso.trim().toLowerCase())
              } catch {}
              window.location.href = "/login"
            }}
            className="w-full px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            Acessar o Painel <ChevronRight className="w-4 h-4" />
          </button>
          <p className="text-[11px] text-slate-400">Use o e-mail e a senha que você cadastrou no passo 1.</p>
        </div>
      </div>
    )
  }

  const STEPS = [
    { num: 1, label: "Empresa & Acesso", icon: Building2 },
    { num: 2, label: "Conectar WhatsApp", icon: Smartphone },
    { num: 3, label: "IA & Horários", icon: Sparkles },
    { num: 4, label: "Avisos & Follow-up", icon: Bell },
    { num: 5, label: "Estoque", icon: Building2 },
    ...(ativarSimulacao ? [{ num: 6, label: "Bancos", icon: Sparkles }] : []),
  ]

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Cabeçalho */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Configuração da Sua IA de Atendimento
          </h1>
          <p className="text-sm text-slate-500">
            Preencha os {totalSteps} passos abaixo para ativar seu painel, WhatsApp e atendimento automático.
          </p>
        </div>

        {/* Barra de Passos */}
        <div
          className={`grid gap-2 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs ${
            ativarSimulacao ? "grid-cols-6" : "grid-cols-5"
          }`}
        >
          {STEPS.map((s) => {
            const Icon = s.icon
            const active = step === s.num
            const done = step > s.num
            return (
              <div
                key={s.num}
                className={`flex items-center justify-center gap-2 py-2 px-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : done
                    ? "bg-emerald-50 text-emerald-700"
                    : "text-slate-400"
                }`}
              >
                {done ? <Check className="w-4 h-4 shrink-0" /> : <Icon className="w-4 h-4 shrink-0" />}
                <span className="hidden sm:inline truncate">{s.label}</span>
              </div>
            )
          })}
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

        <form onSubmit={handleSubmit} className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-8 space-y-6">
          {/* ================= PASSO 1: EMPRESA & ACESSO ================= */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">1. Dados da Concessionária & Acesso</h2>
                <p className="text-xs text-slate-500">Esses dados criam seu acesso ao painel e sua conta bancária para simulações.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Fantasia da Loja *</label>
                  <input
                    type="text"
                    value={nomeEmpresa}
                    onChange={(e) => setNomeEmpresa(e.target.value)}
                    placeholder="Ex: Auto Design Motors"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Razão Social</label>
                  <input
                    type="text"
                    value={razaoSocial}
                    onChange={(e) => setRazaoSocial(e.target.value)}
                    placeholder="Ex: Auto Design Comércio de Veículos Ltda"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CNPJ da Loja *</label>
                  <input
                    type="text"
                    value={cnpj}
                    onChange={(e) => setCnpj(maskCnpj(e.target.value))}
                    placeholder="00.000.000/0000-00"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail de Acesso ao Painel *</label>
                  <input
                    type="email"
                    value={emailAcesso}
                    onChange={(e) => setEmailAcesso(e.target.value)}
                    placeholder="contato@sualoja.com.br"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Senha de Acesso ao Painel *</label>
                  <div className="relative">
                    <input
                      type={showSenha ? "text" : "password"}
                      value={senhaAcesso}
                      onChange={(e) => setSenhaAcesso(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm pr-10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSenha((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <span>Endereço da Concessionária</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CEP *</label>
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Rua / Avenida *</label>
                    <input
                      type="text"
                      value={endereco.rua}
                      onChange={(e) => setEndereco((p) => ({ ...p, rua: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Número *</label>
                    <input
                      type="text"
                      value={endereco.numero}
                      onChange={(e) => setEndereco((p) => ({ ...p, numero: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Complemento</label>
                    <input
                      type="text"
                      value={endereco.complemento}
                      onChange={(e) => setEndereco((p) => ({ ...p, complemento: e.target.value }))}
                      placeholder="Ex: Sala 2, Loja B, Galpão..."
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Cidade / UF</label>
                    <input
                      type="text"
                      value={`${endereco.cidade}${endereco.estado ? ` - ${endereco.estado}` : ""}`}
                      onChange={(e) => setEndereco((p) => ({ ...p, cidade: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= PASSO 2: CONEXÃO WHATSAPP ================= */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">2. Conectar WhatsApp da Loja</h2>
                <p className="text-xs text-slate-500">
                  Conectamos o WhatsApp primeiro para identificar o número oficial da IA e evitar conflitos com os avisos de vendedores.
                </p>
              </div>

              {whatsappConectado ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-base font-bold text-emerald-900">WhatsApp Conectado com Sucesso!</h3>
                  <p className="text-xs text-emerald-700">
                    Número ativo: <strong>{whatsappNumeroConectado || whatsappTelefoneInput}</strong>
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center justify-between gap-3">
                    <div className="text-xs text-indigo-900">
                      <strong>Conexão por Código (sem QR Code):</strong> digite o número do WhatsApp que a IA vai usar e clique em Gerar Código.
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTutorialVideo((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-indigo-700 border border-indigo-200 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4" />
                      {showTutorialVideo ? "Ocultar Vídeo" : "Ver Como Conectar"}
                    </button>
                  </div>

                  {showTutorialVideo && (
                    <video
                      src="https://cdn.artesdesignonline.com.br/temp-files/WhatsApp%20Video%202026-11-23%20at%2016.20.34.mp4"
                      controls
                      className="w-full max-h-72 rounded-xl border border-slate-200 bg-black"
                    />
                  )}

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={whatsappTelefoneInput}
                      onChange={(e) => setWhatsappTelefoneInput(maskPhone(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleGerarCodigoConexao(false)}
                      disabled={gerandoCodigo}
                      className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {gerandoCodigo ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      {gerandoCodigo ? "Gerando..." : "Gerar Código de Conexão"}
                    </button>
                  </div>

                  {whatsappPaircode && (
                    <div className="p-6 rounded-2xl bg-slate-900 text-white text-center space-y-3">
                      <p className="text-xs text-slate-300">Digite este código no WhatsApp do aparelho (Aparelhos Conectados → Conectar com número de telefone):</p>
                      <div className="flex items-center justify-center gap-3">
                        <span className="text-3xl font-mono font-extrabold tracking-widest text-emerald-400">
                          {whatsappPaircode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(whatsappPaircode)
                            setCopiedPaircode(true)
                            setTimeout(() => setCopiedPaircode(false), 2000)
                          }}
                          className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                        >
                          {copiedPaircode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleCheckManualStatus}
                          disabled={checandoConexao}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold cursor-pointer"
                        >
                          {checandoConexao ? "Verificando..." : "Já digitei o código, verificar agora"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGerarCodigoConexao(true)}
                          disabled={gerandoCodigo}
                          className="px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${gerandoCodigo ? "animate-spin" : ""}`} />
                          Falhou ao conectar? Gerar novo código
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= PASSO 3: IDENTIDADE DA IA & HORÁRIOS ================= */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">3. Identidade da IA & Horários</h2>
                <p className="text-xs text-slate-500">Defina como a IA se apresenta aos clientes e em quais horários ela responde.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da IA *</label>
                  <input
                    type="text"
                    value={nomeIa}
                    onChange={(e) => setNomeIa(e.target.value)}
                    placeholder="Ex: Sofia"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Instagram da Loja *</label>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@sualoja"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-slate-400" />
                    Site da Loja (opcional)
                  </label>
                  <input
                    type="text"
                    value={site}
                    onChange={(e) => setSite(e.target.value)}
                    placeholder="https://www.sualoja.com.br"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {/* Toggle Assistente Virtual */}
                <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Identificar-se como Assistente Virtual</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 italic">
                      {falarAssistenteVirtual
                        ? `"Olá! Tudo bem? Eu sou a ${nomeIa || "Sofia"}, assistente virtual da ${nomeEmpresa || "loja"}."`
                        : `"Olá! Tudo bem? Eu sou a ${nomeIa || "Sofia"}, da ${nomeEmpresa || "loja"}." (não fala que é assistente virtual)`}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={falarAssistenteVirtual}
                      onChange={(e) => setFalarAssistenteVirtual(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                  </label>
                </div>
              </div>

              {/* Horário Comercial da Loja */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <label className="block text-xs font-bold text-slate-800">Horário Comercial da Loja (informado aos clientes)</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { key: "seg_sex" as const, label: "Segunda a Sexta", defIni: "08:00", defFim: "18:00" },
                    { key: "sabado" as const, label: "Sábado", defIni: "08:00", defFim: "13:00" },
                    { key: "domingo" as const, label: "Domingo e Feriados", defIni: "09:00", defFim: "13:00" },
                  ].map((item) => {
                    const parsed = parseIntervalo(horarios[item.key], item.defIni, item.defFim)
                    return (
                      <div key={item.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800">{item.label}</span>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={parsed.fechado}
                              onChange={(e) =>
                                setHorarios((p) => ({
                                  ...p,
                                  [item.key]: formatIntervalo(e.target.checked, parsed.inicio, parsed.fim),
                                }))
                              }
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
                              onChange={(e) =>
                                setHorarios((p) => ({
                                  ...p,
                                  [item.key]: formatIntervalo(false, e.target.value, parsed.fim),
                                }))
                              }
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                            />
                            <span>às</span>
                            <input
                              type="time"
                              value={parsed.fim}
                              onChange={(e) =>
                                setHorarios((p) => ({
                                  ...p,
                                  [item.key]: formatIntervalo(false, parsed.inicio, e.target.value),
                                }))
                              }
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                            />
                          </div>
                        ) : (
                          <div className="text-xs font-medium text-slate-400 py-1">Loja fechada</div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Agenda da IA com explicação super didática */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs font-bold text-slate-800">Horário em que a IA deve responder no WhatsApp</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIaDiasResposta(DEFAULT_DIAS_RESPOSTA)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Moon className="w-3 h-3" /> Fora do Expediente
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setIaDiasResposta({
                          segunda: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          terca: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          quarta: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          quinta: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          sexta: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          sabado: { modo: "24h", inicio: "00:00", fim: "23:59" },
                          domingo: { modo: "24h", inicio: "00:00", fim: "23:59" },
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Zap className="w-3 h-3" /> Sempre 24h
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1 leading-relaxed">
                  <p className="font-bold">Como funciona o horário da IA (leia com atenção):</p>
                  <p>
                    Se você escolher <strong>Horário</strong> das <strong>18:00</strong> às <strong>08:00</strong> na <strong>Segunda-feira</strong>, significa que a IA começa a atender às <strong>18:00 da Segunda-feira</strong> e continua respondendo durante toda a madrugada até às <strong>08:00 da manhã de Terça-feira</strong> (quando sua equipe abre a loja).
                  </p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl p-3 bg-slate-50/40">
                  {DIAS_SEMANA.map((dia) => {
                    const cfg = iaDiasResposta[dia.chave]
                    const viraNoite = cfg.modo === "horario" && cfg.inicio > cfg.fim
                    return (
                      <div key={dia.chave} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 w-32">{dia.label}</span>
                        <div className="flex gap-1 bg-slate-200/70 p-0.5 rounded-lg self-start">
                          {(["24h", "horario", "desativado"] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                setIaDiasResposta((prev) => ({
                                  ...prev,
                                  [dia.chave]: { ...prev[dia.chave], modo: m },
                                }))
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                cfg.modo === m ? "bg-indigo-600 text-white" : "text-slate-600"
                              }`}
                            >
                              {m === "24h" ? "24h" : m === "horario" ? "Horário" : "Desativar"}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs">
                          {cfg.modo === "horario" ? (
                            <>
                              <input
                                type="time"
                                value={cfg.inicio}
                                onChange={(e) =>
                                  setIaDiasResposta((prev) => ({
                                    ...prev,
                                    [dia.chave]: { ...prev[dia.chave], inicio: e.target.value },
                                  }))
                                }
                                className="rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
                              />
                              <span className="text-slate-400">até</span>
                              <input
                                type="time"
                                value={cfg.fim}
                                onChange={(e) =>
                                  setIaDiasResposta((prev) => ({
                                    ...prev,
                                    [dia.chave]: { ...prev[dia.chave], fim: e.target.value },
                                  }))
                                }
                                className="rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
                              />
                              {viraNoite && (
                                <span className="text-[10px] text-indigo-600 font-medium hidden md:inline">
                                  ({dia.label.split("-")[0]} → {dia.proximo.split("-")[0]})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {cfg.modo === "24h" ? "Atende o dia todo" : "IA desligada neste dia"}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= PASSO 4: AVISOS, FOLLOW-UP (MAX 5) & TESTES ================= */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">4. Avisos de Leads, Follow-up & Testes</h2>
                <p className="text-xs text-slate-500">Defina quem recebe os avisos de clientes prontos e como a IA faz o acompanhamento.</p>
              </div>

              {/* Avisos */}
              <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-900">Quem recebe os avisos de Visitas e Simulações?</label>
                  {connectedDigits && (
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-500">
                      IA: {whatsappNumeroConectado || whatsappTelefoneInput}
                    </span>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>
                    <strong>Atenção:</strong> o número de aviso <strong>NÃO pode ser o mesmo número conectado na IA</strong> ({whatsappNumeroConectado || whatsappTelefoneInput}). Informe o WhatsApp pessoal do gerente, dono ou dos vendedores.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => { setNotificacaoModo("loja_fixo"); setError("") }}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      notificacaoModo === "loja_fixo"
                        ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">WhatsApp dos Responsáveis</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ex: Gerente + Dono recebem todos os avisos ao mesmo tempo no WhatsApp.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNotificacaoModo("roleta"); setError("") }}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      notificacaoModo === "roleta"
                        ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      Roleta de Vendedores
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ex: 1º lead vai pro João, 2º vai pra Maria, 3º volta pro João (rodízio justo).
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNotificacaoModo("instancia_fixa"); setError("") }}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      notificacaoModo === "instancia_fixa"
                        ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      Receber avisos no WhatsApp da IA
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Os alertas chegam diretamente no mesmo número de WhatsApp conectado à IA.
                    </p>
                  </button>
                </div>

                {notificacaoModo === "instancia_fixa" ? (
                  <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-indigo-900">
                    <strong>Ativado:</strong> os avisos de novos agendamentos e simulações serão enviados automaticamente para o WhatsApp principal da loja conectado à IA.
                  </div>
                ) : notificacaoModo === "loja_fixo" ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">WhatsApp(s) para receber os avisos</span>
                      <button
                        type="button"
                        onClick={() => setNotificacaoWhatsappsFixos((p) => [...p, ""])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar número
                      </button>
                    </div>
                    {notificacaoWhatsappsFixos.map((num, idx) => {
                      const isSameAsIa = Boolean(connectedDigits && normPhoneDigits(num) === connectedDigits)
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={num}
                              onChange={(e) =>
                                setNotificacaoWhatsappsFixos((p) =>
                                  p.map((item, i) => (i === idx ? maskPhone(e.target.value) : item))
                                )
                              }
                              placeholder="(11) 99999-9999"
                              className={`flex-1 rounded-xl border px-3 py-2 text-sm font-mono bg-white ${
                                isSameAsIa ? "border-red-500 ring-1 ring-red-400" : "border-slate-300"
                              }`}
                            />
                            {notificacaoWhatsappsFixos.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setNotificacaoWhatsappsFixos((p) => p.filter((_, i) => i !== idx))}
                                className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          {isSameAsIa && (
                            <p className="text-[11px] text-red-600 font-semibold">
                              Este número é o mesmo da IA! Use outro telefone.
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Vendedores na Roleta</span>
                      <button
                        type="button"
                        onClick={() => setNotificacaoVendedores((p) => [...p, { nome: "", telefone: "" }])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar vendedor
                      </button>
                    </div>
                    {notificacaoVendedores.map((v, idx) => {
                      const isSameAsIa = Boolean(connectedDigits && normPhoneDigits(v.telefone) === connectedDigits)
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={v.nome}
                              onChange={(e) =>
                                setNotificacaoVendedores((p) =>
                                  p.map((item, i) => (i === idx ? { ...item, nome: e.target.value } : item))
                                )
                              }
                              placeholder="Nome do vendedor"
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                            />
                            <input
                              type="text"
                              value={v.telefone}
                              onChange={(e) =>
                                setNotificacaoVendedores((p) =>
                                  p.map((item, i) => (i === idx ? { ...item, telefone: maskPhone(e.target.value) } : item))
                                )
                              }
                              placeholder="(11) 99999-9999"
                              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-mono bg-white ${
                                isSameAsIa ? "border-red-500 ring-1 ring-red-400" : "border-slate-300"
                              }`}
                            />
                            {notificacaoVendedores.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setNotificacaoVendedores((p) => p.filter((_, i) => i !== idx))}
                                className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          {isSameAsIa && (
                            <p className="text-[11px] text-red-600 font-semibold">
                              Este número é o mesmo da IA! Use outro telefone.
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Follow-up (ativo por padrão, máx 5 etapas) */}
              <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Follow-up Automático (até 5 etapas)</p>
                    <p className="text-[11px] text-slate-500">Reengaja leads que pararam de responder.</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={followupAtivo}
                      onChange={(e) => setFollowupAtivo(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600" />
                  </label>
                </div>

                {followupAtivo && (
                  <div className="space-y-2.5 pt-2">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={followupNaoEnviarMadrugada}
                        onChange={(e) => setFollowupNaoEnviarMadrugada(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Não enviar follow-up de madrugada (entre 22h e 08h)</span>
                    </label>

                    <div className="space-y-2">
                      {followupEtapas.map((etapa, idx) => (
                        <div key={etapa.id} className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <span className="font-semibold text-slate-700">Após</span>
                              <input
                                type="number"
                                min={1}
                                value={etapa.tempo_valor}
                                onChange={(e) =>
                                  setFollowupEtapas((p) =>
                                    p.map((it, i) => (i === idx ? { ...it, tempo_valor: Math.max(1, Number(e.target.value) || 1) } : it))
                                  )
                                }
                                className="w-16 rounded-md border border-slate-300 px-2 py-1 text-xs text-center"
                              />
                              <select
                                value={etapa.tempo_unidade}
                                onChange={(e) =>
                                  setFollowupEtapas((p) =>
                                    p.map((it, i) => (i === idx ? { ...it, tempo_unidade: e.target.value as any } : it))
                                  )
                                }
                                className="rounded-md border border-slate-300 px-2 py-1 text-xs bg-white"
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
                              onChange={(e) =>
                                setFollowupEtapas((p) =>
                                  p.map((it, i) => (i === idx ? { ...it, instrucao_ia: e.target.value } : it))
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {followupEtapas.length < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFollowupEtapas((p) =>
                            p.length >= 5
                              ? p
                              : [
                                  ...p,
                                  {
                                    id: `fu-${Date.now()}`,
                                    ordem: p.length + 1,
                                    tempo_valor: 1,
                                    tempo_unidade: "dias",
                                    tipo_mensagem: "ia_contextual",
                                    instrucao_ia: "Reengajamento consultivo convidando para conhecer o veículo.",
                                    mensagem_fixa: "Olá {nome}! Ainda tem interesse no veículo?",
                                  },
                                ]
                          )
                        }
                        className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar etapa ({followupEtapas.length}/5)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Simulação Bancária Automática */}
              <div className="p-4 rounded-2xl bg-slate-50/50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Simulação Bancária Automática</p>
                    <p className="text-[11px] text-slate-500">
                      Ao ativar, você poderá conectar seus bancos no painel e a IA fará simulações automáticas para os clientes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAtivarSimulacao((v) => !v)}
                    className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                      ativarSimulacao ? "bg-indigo-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                        ativarSimulacao ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {ativarSimulacao && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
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

              {/* Números Autorizados para Teste */}
              <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <p className="text-xs font-bold text-slate-900">Números Autorizados para Teste da IA</p>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  <strong>Como funciona:</strong> sua IA inicia <strong>desligada para o público geral</strong> por segurança. Enquanto estiver desligada, ela responderá <strong>apenas</strong> para os telefones cadastrados abaixo para você testar tudo antes de liberar!
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={novoNumeroTeste}
                    onChange={(e) => setNovoNumeroTeste(maskPhone(e.target.value))}
                    placeholder="(DDD) 9XXXX-XXXX"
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
                    className="px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold border border-indigo-200 cursor-pointer"
                  >
                    + Adicionar
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {iaNumerosTeste.map((n) => {
                    const isFixo = normPhoneDigits(n) === "11939151925"
                    return (
                      <span
                        key={n}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-indigo-200 text-xs font-mono text-indigo-700"
                      >
                        {isFixo && <Lock className="w-3 h-3 text-indigo-500" />}
                        {n}
                        {isFixo ? (
                          <span className="text-[10px] font-sans font-semibold text-indigo-500">Fixo</span>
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
            </div>
          )}

          {/* ================= PASSO 5: ESTOQUE ================= */}
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">5. Integração de Estoque</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Escolha como o estoque da sua loja será sincronizado com a IA. Se precisar sair para solicitar algum acesso (como o e-mail do BNDV), seu progresso já está salvo — basta voltar neste mesmo link!
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SISTEMAS_ESTOQUE.map((sis) => {
                  const selected = sistemaEstoque === sis.id
                  return (
                    <button
                      key={sis.id}
                      type="button"
                      onClick={() => setSistemaEstoque(sis.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{sis.nome}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{sis.resumo}</div>
                    </button>
                  )
                })}
              </div>

              {(() => {
                const sis = getSistemaEstoqueConfig(sistemaEstoque)
                return (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-bold text-slate-800">{sis.instrucoesTitulo}</div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600">
                      {sis.instrucoesPassos.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>

                    {sis.emailTexto && (
                      <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] text-slate-600">
                            <strong>Para:</strong> {sis.emailPara} | <strong>Assunto:</strong> {sis.emailAssunto}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(sis.emailTexto!(nomeEmpresa, cnpj))
                              setCopiedEmailTemplate(true)
                              setTimeout(() => setCopiedEmailTemplate(false), 2000)
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            {copiedEmailTemplate ? "Copiado!" : "Copiar texto do e-mail"}
                          </button>
                        </div>
                        <pre className="text-[11px] text-slate-700 whitespace-pre-wrap font-sans bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          {sis.emailTexto(nomeEmpresa, cnpj)}
                        </pre>
                      </div>
                    )}

                    {(sis.tipoIntegracao === "xml" ||
                      sis.tipoIntegracao === "url_webmotors" ||
                      sis.tipoIntegracao === "url_mobiauto") && (
                      <input
                        type="url"
                        value={estoqueXmlUrl}
                        onChange={(e) => setEstoqueXmlUrl(e.target.value)}
                        placeholder={
                          sis.tipoIntegracao === "url_webmotors"
                            ? "Cole aqui o link da sua loja na Webmotors (https://...)"
                            : sis.tipoIntegracao === "url_mobiauto"
                              ? "Cole aqui o link da sua loja no Mobiauto (https://...)"
                              : "Cole aqui o link do XML do estoque (https://...)"
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                      />
                    )}

                    {sis.tipoIntegracao === "credenciais" && sistemaEstoque === "bndv" && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={estoqueChave1}
                          onChange={(e) => setEstoqueChave1(e.target.value)}
                          placeholder="Customer Key"
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={estoqueChave2}
                          onChange={(e) => setEstoqueChave2(e.target.value)}
                          placeholder="External Key"
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="password"
                          value={estoqueChave3}
                          onChange={(e) => setEstoqueChave3(e.target.value)}
                          placeholder="Password"
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    )}

                    {sis.tipoIntegracao === "credenciais" && sistemaEstoque === "loja_conectada" && (
                      <input
                        type="text"
                        value={estoqueChave1}
                        onChange={(e) => setEstoqueChave1(e.target.value)}
                        placeholder="Token de Autorização da Loja Conectada"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    )}

                    {sistemaEstoque !== "crm_proprio" && sistemaEstoque !== "olx" && (
                      <div className="space-y-3 pt-1">
                        <button
                          type="button"
                          disabled={sincronizandoEstoque}
                          onClick={async () => {
                            setSincronizandoEstoque(true)
                            setError("")
                            try {
                              const cfg = buildEstoqueSyncConfig(sistemaEstoque, {
                                url: estoqueXmlUrl,
                                chave1: estoqueChave1,
                                chave2: estoqueChave2,
                                chave3: estoqueChave3,
                              })
                              const r = await fetch(`/api/onboarding/${token}`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "sync_estoque_preview", config: cfg }),
                              })
                              const d = await r.json()
                              if (!r.ok) throw new Error(d.error || "Erro ao sincronizar estoque")
                              setEstoquePreview({ total: d.total || 0, veiculos: d.veiculos || [] })
                            } catch (err: any) {
                              setError(err.message)
                            } finally {
                              setSincronizandoEstoque(false)
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${sincronizandoEstoque ? "animate-spin" : ""}`} />
                          {sincronizandoEstoque ? "Sincronizando..." : "Sincronizar e Ver Veículos"}
                        </button>

                        {estoquePreview && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                            <div className="text-xs font-bold text-emerald-800">
                              {estoquePreview.total} veículo(s) encontrado(s) no sistema!
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {estoquePreview.veiculos.map((v: any, idx: number) => (
                                <div
                                  key={idx}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-100 text-[11px] text-slate-700 flex items-center justify-between gap-2"
                                >
                                  <span className="font-semibold truncate">
                                    {v.marca} {v.modelo} {v.ano}
                                  </span>
                                  {v.valor_venda ? (
                                    <span className="text-emerald-700 font-bold shrink-0">
                                      {Number(v.valor_venda).toLocaleString("pt-BR", {
                                        style: "currency",
                                        currency: "BRL",
                                      })}
                                    </span>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {sistemaEstoque === "crm_proprio" && (
                      <div className="pt-3 border-t border-slate-200 space-y-4">
                        <div className="text-xs font-bold text-slate-800">
                          Cadastrar Novo Veículo (opcional — você também pode cadastrar depois no painel)
                        </div>

                        {/* Dropzone de Fotos */}
                        <label className="block border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-2xl p-5 text-center bg-white cursor-pointer transition-colors">
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/*"
                            multiple
                            disabled={uploadingFotos}
                            onChange={async (e) => {
                              const files = Array.from(e.target.files || [])
                              if (!files.length) return
                              setUploadingFotos(true)
                              try {
                                const urls: string[] = []
                                for (const file of files) {
                                  const fd = new FormData()
                                  fd.append("file", file)
                                  const up = await fetch(`/api/onboarding/${token}/upload`, {
                                    method: "POST",
                                    body: fd,
                                  })
                                  const ud = await up.json().catch(() => ({}))
                                  const returnedUrls = Array.isArray(ud.urls)
                                    ? ud.urls
                                    : ud.url
                                      ? [ud.url]
                                      : []
                                  urls.push(...returnedUrls)
                                }
                                if (urls.length) {
                                  setNovoVeiculo((p) => ({ ...p, fotos: [...p.fotos, ...urls] }))
                                }
                              } finally {
                                setUploadingFotos(false)
                                e.target.value = ""
                              }
                            }}
                            className="hidden"
                          />
                          <div className="text-xs font-semibold text-slate-700">
                            {uploadingFotos ? "Enviando fotos..." : "Clique para enviar fotos do veículo"}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            PNG, JPG ou WEBP (múltiplos arquivos)
                          </div>
                        </label>

                        {novoVeiculo.fotos.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {novoVeiculo.fotos.map((url, idx) => (
                              <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 group">
                                <img src={url} alt="" className="w-full h-full object-cover" />
                                {idx === 0 && (
                                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-bold">
                                    CAPA
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNovoVeiculo((p) => ({
                                      ...p,
                                      fotos: p.fotos.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center cursor-pointer"
                                >
                                  ×
                                </button>
                                <div className="absolute bottom-1 inset-x-1 flex items-center justify-between gap-1">
                                  {idx > 0 ? (
                                    <button
                                      type="button"
                                      title="Mover para esquerda"
                                      onClick={() =>
                                        setNovoVeiculo((p) => {
                                          const arr = [...p.fotos]
                                          ;[arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]
                                          return { ...p, fotos: arr }
                                        })
                                      }
                                      className="px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] cursor-pointer"
                                    >
                                      ←
                                    </button>
                                  ) : (
                                    <span />
                                  )}
                                  {idx < novoVeiculo.fotos.length - 1 && (
                                    <button
                                      type="button"
                                      title="Mover para direita"
                                      onClick={() =>
                                        setNovoVeiculo((p) => {
                                          const arr = [...p.fotos]
                                          ;[arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]]
                                          return { ...p, fotos: arr }
                                        })
                                      }
                                      className="px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] cursor-pointer"
                                    >
                                      →
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Tipo de Veículo */}
                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-slate-700">Tipo de Veículo *</div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {["Carro", "Moto", "Caminhão", "Caminhonete"].map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => setNovoVeiculo((p) => ({ ...p, tipo: t }))}
                                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  novoVeiculo.tipo === t
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Grid 3 colunas idêntico ao painel */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Marca *</label>
                            <input
                              type="text"
                              placeholder="Ex: Chevrolet"
                              value={novoVeiculo.marca}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, marca: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Modelo *</label>
                            <input
                              type="text"
                              placeholder="Ex: Onix, Veraneio, Corolla"
                              value={novoVeiculo.modelo}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, modelo: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Versão</label>
                            <input
                              type="text"
                              placeholder="Ex: 1.0 Turbo LTZ"
                              value={novoVeiculo.versao}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, versao: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Ano / Modelo</label>
                            <input
                              type="text"
                              placeholder="Ex: 2021 ou 2021/2022"
                              value={novoVeiculo.ano}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, ano: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Cor</label>
                            <input
                              type="text"
                              placeholder="Ex: Preto, Prata"
                              value={novoVeiculo.cor}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, cor: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Quilometragem</label>
                            <input
                              type="text"
                              placeholder="Ex: 45.000 km"
                              value={novoVeiculo.quilometragem}
                              onChange={(e) => {
                                const d = e.target.value.replace(/\D/g, "").slice(0, 7)
                                const formatted = d ? Number(d).toLocaleString("pt-BR") : ""
                                setNovoVeiculo((p) => ({ ...p, quilometragem: formatted }))
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Câmbio</label>
                            <input
                              type="text"
                              placeholder="Ex: Automático, Manual"
                              value={novoVeiculo.cambio}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, cambio: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Combustível</label>
                            <input
                              type="text"
                              placeholder="Ex: Flex, Gasolina, Diesel"
                              value={novoVeiculo.combustivel}
                              onChange={(e) => setNovoVeiculo((p) => ({ ...p, combustivel: e.target.value }))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-700">Valor de Venda</label>
                            <input
                              type="text"
                              placeholder="Ex: R$ 89.900"
                              value={novoVeiculo.valor_venda}
                              onChange={(e) => {
                                const d = e.target.value.replace(/\D/g, "").slice(0, 10)
                                const formatted = d
                                  ? (Number(d) / 100).toLocaleString("pt-BR", {
                                      style: "currency",
                                      currency: "BRL",
                                    })
                                  : ""
                                setNovoVeiculo((p) => ({ ...p, valor_venda: formatted }))
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                        </div>

                        {/* Opcionais do Veículo */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-slate-700">Opcionais do Veículo</label>
                            <span className="text-[10px] text-slate-400">
                              Digite e dê <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px]">Enter</kbd> para criar o campo
                            </span>
                          </div>
                          <input
                            type="text"
                            placeholder="Ex: Ar-condicionado (dê Enter para criar)"
                            value={opcionalInput}
                            onChange={(e) => setOpcionalInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault()
                                const val = opcionalInput.trim()
                                if (val && !opcionaisList.includes(val)) {
                                  const next = [...opcionaisList, val]
                                  setOpcionaisList(next)
                                  setNovoVeiculo((p) => ({ ...p, opcionais: next.join(", ") }))
                                }
                                setOpcionalInput("")
                              }
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                          {opcionaisList.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {opcionaisList.map((op, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-medium"
                                >
                                  {op}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = opcionaisList.filter((_, i) => i !== idx)
                                      setOpcionaisList(next)
                                      setNovoVeiculo((p) => ({ ...p, opcionais: next.join(", ") }))
                                    }}
                                    className="text-indigo-400 hover:text-indigo-700 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={adicionandoVeiculo}
                          onClick={async () => {
                            if (!novoVeiculo.marca.trim() || !novoVeiculo.modelo.trim()) {
                              setError("Informe pelo menos a marca e o modelo do veículo.")
                              return
                            }
                            setAdicionandoVeiculo(true)
                            try {
                              const r = await fetch(`/api/onboarding/${token}`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "add_estoque_manual",
                                  instancia: instanciaWhatsapp,
                                  veiculo: novoVeiculo,
                                }),
                              })
                              const d = await r.json()
                              if (!r.ok) throw new Error(d.error || "Erro ao adicionar veículo")
                              const nextVeiculos = [...manualVeiculos, { ...novoVeiculo }]
                              setManualVeiculos(nextVeiculos)
                              fetch(`/api/onboarding/${token}`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "save_progress",
                                  step_atual: step,
                                  dados: { manualVeiculos: nextVeiculos },
                                }),
                              }).catch(() => {})
                              setNovoVeiculo({
                                tipo: "Carro",
                                marca: "",
                                modelo: "",
                                versao: "",
                                ano: "",
                                cor: "",
                                quilometragem: "",
                                combustivel: "",
                                cambio: "",
                                valor_venda: "",
                                opcionais: "",
                                fotos: [],
                              })
                            } catch (err: any) {
                              setError(err.message)
                            } finally {
                              setAdicionandoVeiculo(false)
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {adicionandoVeiculo ? "Salvando veículo..." : "+ Adicionar Veículo ao Estoque"}
                        </button>

                        {manualVeiculos.length > 0 && (
                          <div className="space-y-1.5 pt-2">
                            <div className="text-[11px] font-semibold text-emerald-700">
                              {manualVeiculos.length} veículo(s) salvo(s) no estoque:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {manualVeiculos.map((v, i) => (
                                <span
                                  key={i}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium"
                                >
                                  {v.marca} {v.modelo} {v.ano}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          )}

          {/* ================= PASSO 6: BANCOS (CONDICIONAL) ================= */}
          {step === 6 && ativarSimulacao && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">6. Conexão com Bancos</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Conecte pelo menos 1 banco com que a sua loja trabalha para a IA conseguir simular financiamentos. Você pode conectar os outros depois, no painel.
                </p>
              </div>

              {!idLojaZinix ? (
                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-3">
                  <div className="text-xs text-indigo-900">
                    Vamos procurar a conta bancária da loja pelo CNPJ <strong>{cnpj || "da Etapa 1"}</strong>. Se ela já existir, usamos a mesma; se não, criamos agora.
                  </div>
                  <button
                    type="button"
                    disabled={criandoLojaZinix}
                    onClick={handleConectarContaBancaria}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {criandoLojaZinix && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    {criandoLojaZinix ? "Verificando o CNPJ..." : "Conectar Bancos"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      bancosComCredenciais.length > 0
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-indigo-50 border-indigo-200 text-indigo-900"
                    }`}
                  >
                    <span className="font-bold">
                      {bancosComCredenciais.length > 0
                        ? `${bancosComCredenciais.length} banco(s) com acesso enviado. Conecte quantos quiser ou finalize.`
                        : "Conta bancária vinculada. Escolha um banco abaixo e informe os acessos (pode conectar vários)."}
                    </span>
                    <button
                      type="button"
                      disabled={loadingZinixBanks}
                      onClick={() => refreshZinixBanks(idLojaZinix)}
                      className="shrink-0 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingZinixBanks ? "animate-spin" : ""}`} /> Atualizar
                    </button>
                  </div>

                  {bankSuccessMsg && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      {bankSuccessMsg}
                    </div>
                  )}

                  {loadingZinixBanks && zinixBanks.length === 0 ? (
                    <div className="text-xs text-slate-500">Carregando bancos...</div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {zinixBanks.map((b: any) => {
                        const state = getBankConnectionState(b)
                        const ui = BANK_STATE_UI[state]
                        const isSelected = selectedBank?.code === b.code
                        return (
                          <button
                            key={b.code}
                            type="button"
                            onClick={() => handleSelecionarBanco(b)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              isSelected ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600" : ui.card
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-900">{b.name || String(b.code).toUpperCase()}</div>
                            <div className={`text-[10px] font-semibold mt-0.5 ${ui.text}`}>{ui.label}</div>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {selectedBank && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-800">Conectar {selectedBank.name || selectedBank.code}</div>
                        <button
                          type="button"
                          onClick={() => setSelectedBank(null)}
                          className="text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                      {selectedBank.message && getBankConnectionState(selectedBank) === "erro" && (
                        <div className="text-[11px] text-red-700">{selectedBank.message}</div>
                      )}
                      {loadingBankSchema ? (
                        <div className="text-xs text-slate-500">Carregando os acessos que este banco pede...</div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {bankSchemaFields
                              .filter((f: any) => bankRequiredKeys.includes(f.key))
                              .map((f: any) => {
                                const savedSecret = f.sensitive && bankSavedSecrets.includes(f.key)
                                const docType = bankFieldDocType(f)
                                return (
                                  <div key={f.key} className="space-y-1">
                                    <label className="block text-[11px] font-semibold text-slate-700">
                                      {f.label || f.key} {!savedSecret && <span className="text-red-500">*</span>}
                                    </label>
                                    <input
                                      type={!docType && (f.sensitive || f.type === "password") ? "password" : "text"}
                                      inputMode={docType ? "numeric" : undefined}
                                      autoComplete="off"
                                      placeholder={savedSecret ? "Já salvo — deixe em branco para manter" : f.placeholder || f.label || f.key}
                                      value={bankForm[f.key] || ""}
                                      onChange={(e) => {
                                        const raw = e.target.value
                                        const val = docType === "cpf" ? maskCpf(raw) : docType === "cnpj" ? maskCnpj(raw) : raw
                                        setBankForm((p) => ({ ...p, [f.key]: val }))
                                      }}
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                                    />
                                  </div>
                                )
                              })}
                          </div>
                          <button
                            type="button"
                            disabled={savingBank || bankSchemaFields.length === 0}
                            onClick={handleSalvarBanco}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {savingBank ? "Enviando..." : "Salvar acesso do banco"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Navegação do Formulário */}
          <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={prevStep}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Voltar
              </button>
            ) : (
              <div />
            )}

            {step < totalSteps ? (
              <button
                key="btn-avancar"
                type="button"
                onClick={(e) => { e.preventDefault(); nextStep() }}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                Avançar <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                key="btn-finalizar"
                type="button"
                onClick={(e) => handleSubmit(e as any)}
                disabled={
                  submitting ||
                  (step === 6 &&
                    ativarSimulacao &&
                    (!idLojaZinix || bancosComCredenciais.length === 0))
                }
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Criando sua conta...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Finalizar e Criar Minha IA
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
