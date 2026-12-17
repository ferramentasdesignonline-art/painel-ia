"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { ChevronDown, RefreshCw, AlertCircle, Bot, UserCheck, Sparkles, MessageCircle, Info, Car, Landmark, Clock, MapPin, Phone, Users, Trash2, Plus, ShieldCheck, X, Eye, EyeOff, KeyRound, Calendar, Moon, Sun, Zap, Send } from "lucide-react"
import { SimulacaoConfigCard } from "@/components/admin/SimulacaoConfigCard"
import { JsSimulacaoCredereCard } from "@/components/admin/JsSimulacaoCredereCard"
import { JsSimulacaoZinixCard } from "@/components/admin/JsSimulacaoZinixCard"
import { EstoqueSyncConfigCard } from "@/components/admin/EstoqueSyncConfigCard"
import { IaPromptCard } from "@/components/admin/IaPromptCard"
import { DEFAULT_CREDERE_SIMULACAO_WEBHOOK_URL } from "@/lib/credere/simulation-template"
import { DEFAULT_JS_SIMULACAO_CREDERE } from "@/lib/credere/js-simulacao-template"
import { DEFAULT_JS_SIMULACAO_ZINIX } from "@/lib/zinix/js-simulacao-template"
import type { EstoqueSyncConfig } from "@/lib/estoque/connectors/types"

function formatWhatsApp(val: string): string {
  if (!val) return ""
  const clean = String(val).replace(/\D/g, "").slice(0, 11)
  if (clean.length === 0) return ""
  if (clean.length <= 2) return `(${clean}`
  if (clean.length <= 6) return `(${clean.slice(0, 2)}) ${clean.slice(2)}`
  if (clean.length <= 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`
  return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7, 11)}`
}

type DiaChave = 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado' | 'domingo'

interface DiaConfig {
  modo: '24h' | 'horario' | 'desativado'
  inicio: string
  fim: string
}

const DIAS_SEMANA: { chave: DiaChave; label: string; abreviacao: string }[] = [
  { chave: 'segunda', label: 'Segunda-feira', abreviacao: 'Seg' },
  { chave: 'terca', label: 'Terça-feira', abreviacao: 'Ter' },
  { chave: 'quarta', label: 'Quarta-feira', abreviacao: 'Qua' },
  { chave: 'quinta', label: 'Quinta-feira', abreviacao: 'Qui' },
  { chave: 'sexta', label: 'Sexta-feira', abreviacao: 'Sex' },
  { chave: 'sabado', label: 'Sábado', abreviacao: 'Sáb' },
  { chave: 'domingo', label: 'Domingo', abreviacao: 'Dom' },
]

const DEFAULT_DIAS_RESPOSTA: Record<DiaChave, DiaConfig> = {
  segunda: { modo: 'horario', inicio: '18:00', fim: '08:00' },
  terca: { modo: 'horario', inicio: '18:00', fim: '08:00' },
  quarta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
  quinta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
  sexta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
  sabado: { modo: 'horario', inicio: '14:00', fim: '23:59' },
  domingo: { modo: '24h', inicio: '00:00', fim: '08:00' },
}

interface FollowupEtapa {
  id: string
  ordem: number
  tempo_valor: number
  tempo_unidade: 'minutos' | 'horas' | 'dias'
  tipo_mensagem: 'ia_contextual' | 'fixo'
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

function TableSelect({
  label,
  value,
  onChange,
  tables,
  loadingTables,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  tables: string[]
  loadingTables: boolean
}) {
  const [isManual, setIsManual] = useState(tables.length === 0 && !loadingTables)

  useEffect(() => {
    if (tables.length === 0 && !loadingTables) {
      setIsManual(true)
    } else if (tables.length > 0) {
      setIsManual(false)
    }
  }, [tables.length, loadingTables])

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="block text-sm font-medium text-gray-700">{label}</label>
        <button 
          type="button" 
          onClick={() => setIsManual(!isManual)}
          className="text-[10px] text-indigo-600 hover:underline"
        >
          {isManual ? "Ver lista" : "Digitar manualmente"}
        </button>
      </div>
      
      <div className="relative">
        {isManual ? (
          <input
            type="text"
            required
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 font-mono text-xs bg-indigo-50/20"
            placeholder="Digite o nome exato da tabela"
          />
        ) : (
          <>
            <select
              required
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="block w-full rounded-md border border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 pr-8 bg-white appearance-none font-mono text-xs"
            >
              <option value="">
                {loadingTables ? "Carregando tabelas..." : "-- Selecione uma tabela --"}
              </option>
              {tables.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
              {loadingTables ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function NovoClientePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [tables, setTables] = useState<string[]>([])
  const [loadingTables, setLoadingTables] = useState(true)
  const [instancias, setInstancias] = useState<any[]>([])
  const [loadingInstancias, setLoadingInstancias] = useState(true)
  const [isManualInstancia, setIsManualInstancia] = useState(false)
  const [creatingInstancia, setCreatingInstancia] = useState(false)
  const [instanciaQrCode, setInstanciaQrCode] = useState<string | null>(null)
  const [novaInstanciaNome, setNovaInstanciaNome] = useState("")
  const [showCriarModal, setShowCriarModal] = useState(false)

  const [tipoAtendimento, setTipoAtendimento] = useState<'com_ia' | 'sem_ia'>('sem_ia')
  const [moduloEstoqueAtivo, setModuloEstoqueAtivo] = useState(false)
  const [moduloBancosAtivo, setModuloBancosAtivo] = useState(false)
  const [credereStoreId, setCredereStoreId] = useState("")
  const [credereStores, setCredereStores] = useState<any[]>([])
  const [loadingCredereStores, setLoadingCredereStores] = useState(false)
  const [isManualCredereStore, setIsManualCredereStore] = useState(false)
  const [moduloZinixAtivo, setModuloZinixAtivo] = useState(false)
  const [idLojaZinix, setIdLojaZinix] = useState("")
  const [zinixStores, setZinixStores] = useState<any[]>([])
  const [loadingZinixStores, setLoadingZinixStores] = useState(false)
  const [isManualZinixStore, setIsManualZinixStore] = useState(false)
  const [jsSimulacaoZinixModo, setJsSimulacaoZinixModo] = useState<"padrao" | "personalizado">("padrao")
  const [jsSimulacaoZinixCustom, setJsSimulacaoZinixCustom] = useState(DEFAULT_JS_SIMULACAO_ZINIX)

  // Estados para Configurações de IA do Cliente
  const [iaAtiva, setIaAtiva] = useState(false)
  const [iaNumerosTeste, setIaNumerosTeste] = useState<string[]>(["(11) 93915-1925"])
  const [novoNumeroTeste, setNovoNumeroTeste] = useState("")
  const [openaiToken, setOpenaiToken] = useState("")
  const [showOpenaiToken, setShowOpenaiToken] = useState(false)
  const [modelosOpenai, setModelosOpenai] = useState<{
    'gpt-4o-mini': string
    'gpt-4.1-mini': string
    'gpt-4o': string
    'gpt-5.4': string
    'gpt-5.4-mini': string
  }>({
    'gpt-4o-mini': '',
    'gpt-4.1-mini': '',
    'gpt-4o': '',
    'gpt-5.4': '',
    'gpt-5.4-mini': '',
  })
  const [iaNome, setIaNome] = useState("Sofia")
  const [iaSite, setIaSite] = useState("")
  const [iaPromptModo, setIaPromptModo] = useState<"padrao" | "personalizado">("padrao")
  const [iaPrompt, setIaPrompt] = useState("")
  const [iaFalarAssistenteVirtual, setIaFalarAssistenteVirtual] = useState(true)
  const [iaInstagram, setIaInstagram] = useState("")
  const [iaEndereco, setIaEndereco] = useState({
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    estado: "SP",
  })
  const [iaHorarios, setIaHorarios] = useState({
    seg_sex: "08:00 às 18:00",
    sabado: "08:00 às 13:00",
    domingo: "Fechado",
  })
  const [iaDiasResposta, setIaDiasResposta] = useState<Record<DiaChave, DiaConfig>>(DEFAULT_DIAS_RESPOSTA)
  const [notificacaoModo, setNotificacaoModo] = useState<"loja_fixo" | "roleta" | "instancia_fixa">("loja_fixo")
  const [notificacaoWhatsapp, setNotificacaoWhatsapp] = useState("")
  const [notificacaoWhatsappsFixos, setNotificacaoWhatsappsFixos] = useState<string[]>([""])
  const [notificacaoVendedores, setNotificacaoVendedores] = useState<Array<{ nome: string; telefone: string }>>([])
  const [notificacaoInstanciaNome, setNotificacaoInstanciaNome] = useState("")
  const [notificacaoInstanciaToken, setNotificacaoInstanciaToken] = useState("")

  // Follow-up Dinâmico
  const [followupAtivo, setFollowupAtivo] = useState(false)
  const [estoqueSyncConfig, setEstoqueSyncConfig] = useState<EstoqueSyncConfig>({
    ativo: false,
    provider: "crm",
  })
  const [followupNaoEnviarMadrugada, setFollowupNaoEnviarMadrugada] = useState(true)
  const [followupEtapas, setFollowupEtapas] = useState<FollowupEtapa[]>(DEFAULT_FOLLOWUP_ETAPAS)

  const addFollowupEtapa = () => {
    setFollowupEtapas(prev => {
      const proximaOrdem = prev.length + 1
      const defaultDelay = proximaOrdem === 1 ? 1 : proximaOrdem === 2 ? 4 : proximaOrdem === 3 ? 24 : 48
      return [
        ...prev,
        {
          id: `fu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ordem: proximaOrdem,
          tempo_valor: defaultDelay,
          tempo_unidade: 'horas',
          tipo_mensagem: 'ia_contextual',
          instrucao_ia: `Reengajamento da etapa ${proximaOrdem} com abordagem consultiva e convidando para conhecer a loja ou simular entrada.`,
          mensagem_fixa: `Olá {nome}! Tudo bem? Gostaria de saber se ainda tem interesse nas condições do veículo?`,
        }
      ]
    })
  }

  const removeFollowupEtapa = (idxToRemove: number) => {
    setFollowupEtapas(prev => prev.filter((_, i) => i !== idxToRemove).map((e, idx) => ({ ...e, ordem: idx + 1 })))
  }

  const updateFollowupEtapa = (idxToUpdate: number, updates: Partial<FollowupEtapa>) => {
    setFollowupEtapas(prev => prev.map((e, idx) => idx === idxToUpdate ? { ...e, ...updates } : e))
  }

  const resetToDefaultFollowup = () => {
    setFollowupEtapas(DEFAULT_FOLLOWUP_ETAPAS.map(e => ({ ...e })))
  }

  const [buscandoCep, setBuscandoCep] = useState(false)
  const [cepErro, setCepErro] = useState("")

  const handleCepChange = async (val: string) => {
    const cleaned = val.replace(/\D/g, "").slice(0, 8)
    let formatted = cleaned
    if (cleaned.length > 5) {
      formatted = `${cleaned.slice(0, 5)}-${cleaned.slice(5, 8)}`
    }
    setIaEndereco(prev => ({ ...prev, cep: formatted }))

    if (cleaned.length === 8) {
      try {
        setBuscandoCep(true)
        setCepErro("")
        const res = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`)
        const data = await res.json()
        if (data.erro) {
          setCepErro("CEP não localizado")
        } else {
          setIaEndereco(prev => ({
            ...prev,
            cep: formatted,
            rua: data.logradouro || prev.rua || "",
            bairro: data.bairro || prev.bairro || "",
            cidade: data.localidade || prev.cidade || "",
            estado: data.uf || prev.estado || "SP",
          }))
        }
      } catch {
        setCepErro("Erro ao consultar CEP")
      } finally {
        setBuscandoCep(false)
      }
    } else {
      setCepErro("")
    }
  }

  const addVendedor = () => {
    setNotificacaoVendedores(prev => [...prev, { nome: "", telefone: "" }])
  }

  const removeVendedor = (idx: number) => {
    setNotificacaoVendedores(prev => prev.filter((_, i) => i !== idx))
  }

  const updateVendedor = (idx: number, field: "nome" | "telefone", val: string) => {
    setNotificacaoVendedores(prev => {
      const list = [...prev]
      list[idx] = { ...list[idx], [field]: val }
      return list
    })
  }

  const addNumeroTeste = () => {
    if (!novoNumeroTeste.trim()) return
    const formatted = formatWhatsApp(novoNumeroTeste)
    if (formatted && !iaNumerosTeste.includes(formatted)) {
      setIaNumerosTeste(prev => [...prev, formatted])
    }
    setNovoNumeroTeste("")
  }

  const removeNumeroTeste = (numToRemove: string) => {
    setIaNumerosTeste(prev => prev.filter(n => n !== numToRemove))
  }

  // Configuração da Simulação n8n
  const [simWebhookUrl, setSimWebhookUrl] = useState(DEFAULT_CREDERE_SIMULACAO_WEBHOOK_URL)
  const [simUf, setSimUf] = useState("MG")
  const [simCidade, setSimCidade] = useState("")
  const [simZeroKm, setSimZeroKm] = useState(false)
  const [simMinReturn, setSimMinReturn] = useState(3)
  const [simMaxReturn, setSimMaxReturn] = useState(6)
  const [simBankCodes, setSimBankCodes] = useState<string[]>(['394', '655', '336', '341', '623', '033', 'daycoval'])
  const [loadingSimBanks, setLoadingSimBanks] = useState(false)
  const [jsSimulacaoModo, setJsSimulacaoModo] = useState<"padrao" | "personalizado">("padrao")
  const [jsSimulacaoCustom, setJsSimulacaoCustom] = useState(DEFAULT_JS_SIMULACAO_CREDERE)

  const fetchStoreBanksAndAutoFill = async (storeId: string) => {
    if (!storeId) return
    setLoadingSimBanks(true)
    try {
      const res = await fetch(`/api/admin/credere/stores?storeId=${storeId}`)
      const json = await res.json()
      if (json.configured_febraban_codes && Array.isArray(json.configured_febraban_codes) && json.configured_febraban_codes.length > 0) {
        setSimBankCodes(json.configured_febraban_codes)
      }
      if (json.store) {
        if (!simUf || simUf === "MG") {
          if (json.store.uf) setSimUf(json.store.uf)
        }
        if (!simCidade && json.store.city) {
          setSimCidade(json.store.city)
        }
      }
    } catch (e) {
      console.error("Erro ao carregar bancos da loja Credere:", e)
    } finally {
      setLoadingSimBanks(false)
    }
  }
  const [bancoProvider, setBancoProvider] = useState<'nocodb' | 'supabase'>('nocodb')

  const [formData, setFormData] = useState({
    nome: "",
    slug: "",
    email: "",
    password: "",
    nome_instancia: "",
    tabela_leads: "",
    tabela_bloqueios: "",
    tabela_memoria: "",
    tabela_estoque: "",
    supabase_url: "",
    supabase_anon_key: "",
    supabase_service_role_key: "",
    whatsapp_token: "",
  })

  const fetchTables = async (provider: 'nocodb' | 'supabase' = bancoProvider) => {
    setLoadingTables(true)
    try {
      const res = await fetch(`/api/admin/tables?provider=${provider}`)
      const json = await res.json()
      if (json.tables) {
        setTables(json.tables)
      }
    } catch (e) {
      console.error("Erro ao carregar tabelas:", e)
    } finally {
      setLoadingTables(false)
    }
  }

  const fetchInstancias = async () => {
    setLoadingInstancias(true)
    try {
      const res = await fetch("/api/admin/instancias")
      const json = await res.json()
      if (json.instancias) {
        setInstancias(json.instancias)
      }
    } catch (e) {
      console.error("Erro ao carregar instâncias:", e)
    } finally {
      setLoadingInstancias(false)
    }
  }

  const fetchCredereStores = async () => {
    setLoadingCredereStores(true)
    try {
      const res = await fetch("/api/admin/credere/stores")
      const json = await res.json()
      if (json.stores && Array.isArray(json.stores)) {
        setCredereStores(json.stores)
      }
    } catch (e) {
      console.error("Erro ao carregar lojas da Credere:", e)
    } finally {
      setLoadingCredereStores(false)
    }
  }

  const fetchZinixStores = async () => {
    setLoadingZinixStores(true)
    try {
      const res = await fetch("/api/admin/zinix/stores")
      const json = await res.json()
      if (json.stores && Array.isArray(json.stores)) {
        setZinixStores(json.stores)
      }
    } catch (e) {
      console.error("Erro ao carregar lojas da Zinix:", e)
    } finally {
      setLoadingZinixStores(false)
    }
  }

  useEffect(() => {
    fetchTables()
    fetchInstancias()
  }, [])

  const handleCriarInstanciaUazapi = async () => {
    const nome = novaInstanciaNome.trim() || formData.nome.trim()
    if (!nome) {
      alert("Por favor, digite um nome para a nova instância.")
      return
    }

    setCreatingInstancia(true)
    try {
      const res = await fetch("/api/admin/instancias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome_instancia: nome })
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Erro ao criar instância na Uazapi")
      }

      setFormData(prev => ({
        ...prev,
        nome_instancia: nome,
        whatsapp_token: data.token || prev.whatsapp_token,
      }))

      if (data.qrcode) {
        setInstanciaQrCode(data.qrcode)
      }

      await fetchInstancias()
    } catch (err: any) {
      alert(err.message || "Erro ao criar instância")
    } finally {
      setCreatingInstancia(false)
    }
  }

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nome = e.target.value
    const slug = nome.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
    setFormData(prev => ({ ...prev, nome, slug }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const payload = {
        ...formData,
        tipo_atendimento: tipoAtendimento,
        tabela_leads: tipoAtendimento === 'sem_ia' ? 'semia_contatos' : (formData.tabela_leads || ''),
        tabela_bloqueios: tipoAtendimento === 'sem_ia' ? null : (formData.tabela_bloqueios || ''),
        tabela_memoria: tipoAtendimento === 'sem_ia' ? null : (formData.tabela_memoria || ''),
        supabase_url: bancoProvider === 'nocodb' ? 'nocodb' : (formData.supabase_url || ''),
        modulo_bancos_habilitado: moduloBancosAtivo,
        credere_store_id: moduloBancosAtivo ? credereStoreId : null,
        config_simulacao: moduloBancosAtivo ? {
          webhook_url: DEFAULT_CREDERE_SIMULACAO_WEBHOOK_URL,
          licensing_uf: simUf,
          licensing_city: simCidade,
          zero_km: simZeroKm,
          min_return: simMinReturn,
          max_return: simMaxReturn,
          bank_febraban_codes: simBankCodes,
        } : null,
        js_simulacao_credere: moduloBancosAtivo
          ? (jsSimulacaoModo === "padrao"
              ? DEFAULT_JS_SIMULACAO_CREDERE
              : (jsSimulacaoCustom.trim() || DEFAULT_JS_SIMULACAO_CREDERE))
          : null,
        modulo_zinix_habilitado: moduloZinixAtivo,
        id_loja_zinix: moduloZinixAtivo ? (idLojaZinix.trim() || null) : null,
        js_simulacao_zinix: moduloZinixAtivo
          ? (jsSimulacaoZinixModo === "padrao"
              ? DEFAULT_JS_SIMULACAO_ZINIX
              : (jsSimulacaoZinixCustom.trim() || DEFAULT_JS_SIMULACAO_ZINIX))
          : null,
        ia_nome: tipoAtendimento === 'com_ia' ? (iaNome || "Sofia") : null,
        ia_site: tipoAtendimento === 'com_ia' ? (iaSite.trim() || null) : null,
        ia_prompt_modo: tipoAtendimento === 'com_ia' ? iaPromptModo : null,
        ia_prompt: tipoAtendimento === 'com_ia' && iaPromptModo === 'personalizado' ? iaPrompt : undefined,
        ia_falar_assistente_virtual: tipoAtendimento === 'com_ia' ? iaFalarAssistenteVirtual : false,
        ia_instagram: tipoAtendimento === 'com_ia' ? iaInstagram : null,
        ia_endereco: tipoAtendimento === 'com_ia' ? iaEndereco : null,
        ia_horarios: tipoAtendimento === 'com_ia' ? iaHorarios : null,
        ia_dias_resposta: tipoAtendimento === 'com_ia' ? iaDiasResposta : null,
        notificacao_modo: tipoAtendimento === 'com_ia' ? notificacaoModo : null,
        notificacao_whatsapp: tipoAtendimento === 'com_ia'
          ? (notificacaoModo === 'roleta'
              ? null
              : notificacaoModo === 'loja_fixo'
              ? (notificacaoWhatsappsFixos.map((n) => n.trim()).filter(Boolean).join(", ") || null)
              : (notificacaoWhatsapp.trim() || null))
          : null,
        notificacao_vendedores: tipoAtendimento === 'com_ia' ? (notificacaoModo === 'roleta' ? (notificacaoVendedores.filter(v => v.nome.trim() || v.telefone.trim()).length > 0 ? notificacaoVendedores.filter(v => v.nome.trim() || v.telefone.trim()) : null) : null) : null,
        notificacao_instancia_nome: tipoAtendimento === 'com_ia' ? (notificacaoModo === 'instancia_fixa' ? (notificacaoInstanciaNome.trim() || null) : null) : null,
        notificacao_instancia_token: tipoAtendimento === 'com_ia' ? (notificacaoModo === 'instancia_fixa' ? (notificacaoInstanciaToken.trim() || null) : null) : null,
        ia_ativa: tipoAtendimento === 'com_ia' ? iaAtiva : false,
        ia_numeros_teste: tipoAtendimento === 'com_ia' ? iaNumerosTeste : null,
        openai_token: tipoAtendimento === 'com_ia' ? (openaiToken || null) : null,
        llm_api_key: tipoAtendimento === 'com_ia' ? (openaiToken || null) : null,
        'gpt-4o-mini': tipoAtendimento === 'com_ia' ? (modelosOpenai['gpt-4o-mini'] || null) : null,
        'gpt-4.1-mini': tipoAtendimento === 'com_ia' ? (modelosOpenai['gpt-4.1-mini'] || null) : null,
        'gpt-4o': tipoAtendimento === 'com_ia' ? (modelosOpenai['gpt-4o'] || null) : null,
        'gpt-5.4': tipoAtendimento === 'com_ia' ? (modelosOpenai['gpt-5.4'] || null) : null,
        'gpt-5.4-mini': tipoAtendimento === 'com_ia' ? (modelosOpenai['gpt-5.4-mini'] || null) : null,
        followup_config: tipoAtendimento === 'com_ia' ? {
          ativo: followupAtivo,
          nao_enviar_madrugada: followupNaoEnviarMadrugada,
          etapas: followupEtapas.map((etapa, idx) => ({
            ...etapa,
            id: etapa.id || `fu-${idx + 1}`,
            ordem: idx + 1,
            tempo_valor: Math.max(1, Number(etapa.tempo_valor) || 1),
            tempo_unidade: etapa.tempo_unidade || 'horas',
            tipo_mensagem: etapa.tipo_mensagem || 'ia_contextual',
          })),
        } : null,
        followup_modo: tipoAtendimento === 'com_ia' ? 'ia_contextual' : null,
        estoque_sync_config: tipoAtendimento === 'com_ia' ? estoqueSyncConfig : null,
      }

      const res = await fetch("/api/admin/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erro ao criar cliente")
      }

      router.push("/admin/clientes")
      router.refresh()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 font-sans">Novo Cliente SaaS</h1>
        <p className="text-gray-500 mt-2 font-sans">Cadastre uma nova concessionária e configure o tipo de atendimento.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8 bg-white p-6 sm:p-8 shadow-sm border border-gray-100 rounded-2xl">
        {error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm border border-red-200 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Tipo de Atendimento Selector */}
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-3">Tipo de Atendimento do Cliente</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={() => setTipoAtendimento('sem_ia')}
              className={`cursor-pointer rounded-xl p-4 border-2 transition-all duration-200 ${
                tipoAtendimento === 'sem_ia'
                  ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tipoAtendimento === 'sem_ia' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">Sem IA (Atendimento Humano)</h4>
                  <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">CRM Simplificado</span>
                </div>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed mt-2">
                Concessionária opera com vendedores humanos. Mensagens e leads centralizados via instância da Uazapi/Wacloud, sem necessidade de tabelas dedicadas.
              </p>
            </div>

            <div
              onClick={() => setTipoAtendimento('com_ia')}
              className={`cursor-pointer rounded-xl p-4 border-2 transition-all duration-200 ${
                tipoAtendimento === 'com_ia'
                  ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tipoAtendimento === 'com_ia' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">Com IA (Automação Completa)</h4>
                  <span className="text-[11px] font-medium text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">Agente IA Ativo</span>
                </div>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed mt-2">
                Agente inteligente responde automaticamente. Requer tabelas dedicadas de leads, memória, bloqueios e estoque.
              </p>
            </div>
          </div>
        </div>

        {/* Informação sobre Sem IA */}
        {tipoAtendimento === 'sem_ia' && (
          <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="text-xs text-indigo-900 leading-relaxed">
              <strong className="font-semibold">Como funciona o modo Sem IA:</strong> O painel lê automaticamente contatos, conversas e etiquetas direto da instância vinculada da Uazapi. Você <strong>não precisa criar nenhuma tabela no banco de dados</strong>. O QR Code do WhatsApp é escaneado pelo próprio cliente na tela de Conexão WhatsApp.
            </div>
          </div>
        )}

        {/* Dados da Concessionária */}
        <div>
          <h3 className="text-base font-semibold text-gray-900 pb-3 border-b border-gray-100 mb-4">Dados da Concessionária</h3>
          <div className="grid grid-cols-1 gap-y-5 gap-x-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Nome da Concessionária</label>
              <input
                type="text" required value={formData.nome} onChange={handleNameChange}
                className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border"
                placeholder="Ex: CarShop Automóveis"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Slug (URL Amigável)</label>
              <input
                type="text" required value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border bg-gray-50 font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">Instância WhatsApp Uazapi</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNovaInstanciaNome(formData.nome || "")
                      setShowCriarModal(true)
                    }}
                    className="text-[11px] text-emerald-600 hover:text-emerald-800 font-semibold flex items-center gap-1"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    + Criar nova na Uazapi
                  </button>
                  <span className="text-gray-300">•</span>
                  <button
                    type="button"
                    onClick={() => setIsManualInstancia(!isManualInstancia)}
                    className="text-[10px] text-indigo-600 hover:underline font-medium"
                  >
                    {isManualInstancia ? "Selecionar da Uazapi" : "Digitar manualmente"}
                  </button>
                </div>
              </div>

              {isManualInstancia ? (
                <input
                  type="text"
                  required
                  value={formData.nome_instancia}
                  onChange={(e) => setFormData({ ...formData, nome_instancia: e.target.value })}
                  className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono"
                  placeholder="Ex: Finez"
                />
              ) : (
                <div className="relative">
                  <select
                    value={formData.nome_instancia}
                    onChange={(e) => {
                      const selectedName = e.target.value
                      const found = instancias.find((i) => i.nome_instancia === selectedName)
                      setFormData((prev) => ({
                        ...prev,
                        nome_instancia: selectedName,
                        whatsapp_token: found?.token || prev.whatsapp_token,
                      }))
                    }}
                    className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 pr-8 bg-white border font-mono text-xs appearance-none"
                  >
                    <option value="">
                      {loadingInstancias ? "Carregando instâncias da Uazapi..." : "-- Selecione a instância da Uazapi --"}
                    </option>
                    {instancias.map((inst) => {
                      const statusIcon = inst.is_connected ? "🟢 Conectada" : "⚪ Desconectada";
                      const ownerText = inst.owner ? ` • ${inst.owner}` : "";
                      const vinculoText = inst.cliente_nome ? ` (Vinculada a ${inst.cliente_nome})` : (inst.cliente_id ? " (Vinculada)" : " (Disponível)");
                      return (
                        <option key={inst.id || inst.nome_instancia} value={inst.nome_instancia}>
                          {inst.nome_instancia} — {statusIcon}{ownerText}{vinculoText}
                        </option>
                      );
                    })}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                    <ChevronDown className="h-4 w-4" />
                  </div>
                </div>
              )}
              <p className="text-[11px] text-gray-400 mt-1">
                Instância conectada na Uazapi usada para WhatsApp Web e conversas.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Token WhatsApp (UAZAPI)</label>
              <input
                type="text"
                value={formData.whatsapp_token}
                onChange={(e) => setFormData({ ...formData, whatsapp_token: e.target.value })}
                className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono text-xs"
                placeholder="Token gerado na UAZAPI"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Token da UAZAPI para responder mensagens e sincronizar o WhatsApp Web.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">E-mail de Acesso</label>
              <input
                type="email" required value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border"
                placeholder="contato@carshop.com.br"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Senha Inicial</label>
              <input
                type="password" required minLength={6} value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border"
                placeholder="Mínimo 6 caracteres"
              />
            </div>
          </div>
        </div>

        {/* Tabelas e Configurações (Apenas para Com IA) */}
        {tipoAtendimento === 'com_ia' && (
          <>
            {/* CONFIGURAÇÕES DO AGENTE DE IA (EXCLUSIVO PARA CLIENTES COM IA) */}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/25 p-5 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-indigo-100/70 gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-600 text-white rounded-lg shadow-xs">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">Configurações do Agente de IA</h3>
                    <p className="text-xs text-gray-500">Parâmetros de identidade, horários, localização e alertas da concessionária.</p>
                  </div>
                </div>

                {/* IA Ativa (Toggle Switch) */}
                <div className="flex items-center gap-3 bg-white px-3.5 py-2 rounded-xl border border-gray-200/80 shadow-2xs self-start sm:self-auto">
                  <div className="text-right">
                    <span className={`text-xs font-bold block ${iaAtiva ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {iaAtiva ? 'IA Ativa' : 'IA Pausada'}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {iaAtiva ? 'Respondendo WhatsApp' : 'Respostas desativadas'}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={iaAtiva}
                      onChange={(e) => setIaAtiva(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>
              </div>

              {/* 1 & 3: Nome da IA e Instagram */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    1. Nome da IA (Atendente Virtual)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={iaNome}
                      onChange={(e) => setIaNome(e.target.value)}
                      placeholder="Ex: Sofia"
                      className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2.5 border bg-white"
                    />
                    <Sparkles className="w-4 h-4 text-indigo-400 absolute right-3 top-2.5 pointer-events-none" />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">Nome com o qual a IA se apresenta aos leads no WhatsApp.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    3. Instagram Oficial da Loja
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 text-xs font-semibold">
                      @
                    </div>
                    <input
                      type="text"
                      value={iaInstagram.replace(/^@/, '')}
                      onChange={(e) => setIaInstagram(e.target.value ? `@${e.target.value.replace(/^@/, '')}` : '')}
                      placeholder="concessionaria"
                      className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2.5 pl-7 border bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">Perfil oficial utilizado pela IA para referenciar e divulgar a loja.</p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Site Oficial da Loja (opcional)
                  </label>
                  <input
                    type="text"
                    value={iaSite}
                    onChange={(e) => setIaSite(e.target.value)}
                    placeholder="Ex: https://www.suaconcessionaria.com.br"
                    className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2.5 border bg-white"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Preenchido automaticamente no campo <code className="font-mono">&lt;site_empresa&gt;</code> do prompt da IA.</p>
                </div>

                {/* Opção: Se identificar ou não como Assistente Virtual */}
                <div className="sm:col-span-2 bg-white rounded-lg p-3.5 border border-gray-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-800">
                        Identificar-se como Assistente Virtual
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          iaFalarAssistenteVirtual
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                            : "bg-gray-100 text-gray-600 border-gray-200"
                        }`}
                      >
                        {iaFalarAssistenteVirtual ? "Sim (Fala que é assistente virtual)" : "Não (Apresentação humana)"}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500">
                      {iaFalarAssistenteVirtual ? (
                        <>
                          Apresentação:{" "}
                          <span className="italic text-gray-700">
                            &ldquo;Olá! Tudo bem? Eu sou a {iaNome || "Sofia"}, assistente virtual da {formData.nome || "concessionária"}.&rdquo;
                          </span>
                        </>
                      ) : (
                        <>
                          Apresentação:{" "}
                          <span className="italic text-gray-700">
                            &ldquo;Olá! Tudo bem? Eu sou a {iaNome || "Sofia"}, da {formData.nome || "concessionária"}.&rdquo;
                          </span>{" "}
                          (não menciona que é IA / assistente virtual).
                        </>
                      )}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={iaFalarAssistenteVirtual}
                      onChange={(e) => setIaFalarAssistenteVirtual(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                  </label>
                </div>
              </div>

              {/* Prompt Oficial da IA (preenchido automaticamente com cadastro + estoque do cliente) */}
              <IaPromptCard
                mode={iaPromptModo}
                onChangeMode={setIaPromptModo}
                promptValue={iaPrompt}
                onChangePromptValue={setIaPrompt}
                clientPreviewData={{
                  nome: formData.nome,
                  ia_nome: iaNome,
                  ia_site: iaSite,
                  ia_instagram: iaInstagram,
                  ia_endereco: iaEndereco,
                  ia_horarios: iaHorarios,
                  ia_falar_assistente_virtual: iaFalarAssistenteVirtual,
                }}
              />

              {/* Token OpenAI e Modelos */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-indigo-600" />
                      <label className="text-xs font-semibold text-gray-800">
                        Token OpenAI (Chave de API)
                      </label>
                    </div>
                    <span className="text-[10px] text-gray-400 font-medium">Opcional (se vazio, usa chave global)</span>
                  </div>
                  <div className="relative">
                    <input
                      type={showOpenaiToken ? "text" : "password"}
                      value={openaiToken}
                      onChange={(e) => setOpenaiToken(e.target.value.trim())}
                      placeholder="sk-proj-..."
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 pr-10 border font-mono bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenaiToken(!showOpenaiToken)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                      title={showOpenaiToken ? "Ocultar token" : "Visualizar token"}
                    >
                      {showOpenaiToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Chave da API da OpenAI da concessionária para o processamento de respostas do agente de IA.
                  </p>
                </div>

                {/* Modelos OpenAI */}
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center gap-2 mb-3">
                    <Bot className="w-4 h-4 text-indigo-600" />
                    <div>
                      <label className="text-xs font-bold text-gray-800 block">
                        Campos de Modelos OpenAI
                      </label>
                      <p className="text-[11px] text-gray-400">
                        Preencha os textos e parâmetros específicos para cada modelo da OpenAI.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 font-mono mb-1">
                        gpt-4o-mini:
                      </label>
                      <textarea
                        rows={2}
                        value={modelosOpenai['gpt-4o-mini']}
                        onChange={(e) => setModelosOpenai({ ...modelosOpenai, 'gpt-4o-mini': e.target.value })}
                        placeholder="Digite o texto aqui..."
                        className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 font-mono mb-1">
                        gpt-4.1-mini:
                      </label>
                      <textarea
                        rows={2}
                        value={modelosOpenai['gpt-4.1-mini']}
                        onChange={(e) => setModelosOpenai({ ...modelosOpenai, 'gpt-4.1-mini': e.target.value })}
                        placeholder="Digite o texto aqui..."
                        className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 font-mono mb-1">
                        gpt-4o:
                      </label>
                      <textarea
                        rows={2}
                        value={modelosOpenai['gpt-4o']}
                        onChange={(e) => setModelosOpenai({ ...modelosOpenai, 'gpt-4o': e.target.value })}
                        placeholder="Digite o texto aqui..."
                        className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 font-mono mb-1">
                        gpt-5.4:
                      </label>
                      <textarea
                        rows={2}
                        value={modelosOpenai['gpt-5.4']}
                        onChange={(e) => setModelosOpenai({ ...modelosOpenai, 'gpt-5.4': e.target.value })}
                        placeholder="Digite o texto aqui..."
                        className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 font-mono mb-1">
                        gpt-5.4-mini:
                      </label>
                      <textarea
                        rows={2}
                        value={modelosOpenai['gpt-5.4-mini']}
                        onChange={(e) => setModelosOpenai({ ...modelosOpenai, 'gpt-5.4-mini': e.target.value })}
                        placeholder="Digite o texto aqui..."
                        className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2: Horário de Funcionamento */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="w-4 h-4 text-indigo-600" />
                  <label className="text-xs font-semibold text-gray-800">
                    2. Horário de Funcionamento da Loja (Para agendamento de visitas)
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Segunda a Sexta</span>
                    <input
                      type="text"
                      value={iaHorarios.seg_sex}
                      onChange={(e) => setIaHorarios({ ...iaHorarios, seg_sex: e.target.value })}
                      placeholder="08:00 às 18:00"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border bg-gray-50/50"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Sábado</span>
                    <input
                      type="text"
                      value={iaHorarios.sabado}
                      onChange={(e) => setIaHorarios({ ...iaHorarios, sabado: e.target.value })}
                      placeholder="08:00 às 13:00"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border bg-gray-50/50"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Domingo e Feriados</span>
                    <input
                      type="text"
                      value={iaHorarios.domingo}
                      onChange={(e) => setIaHorarios({ ...iaHorarios, domingo: e.target.value })}
                      placeholder="Fechado"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border bg-gray-50/50"
                    />
                  </div>
                </div>
              </div>

              {/* Dias e Horários que a IA pode Responder no WhatsApp */}
              <div className="bg-white rounded-xl p-5 border border-gray-200/90 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-900 block">
                        Dias e Horários que a IA pode Responder no WhatsApp
                      </label>
                      <p className="text-[11px] text-gray-500">
                        Defina para cada dia se a IA responde 24h, apenas em horários específicos (ex: das 18h às 08h do dia seguinte) ou fica pausada.
                      </p>
                    </div>
                  </div>

                  {/* Atalhos Rápidos */}
                  <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                    <span className="text-[10px] text-gray-400 font-medium mr-1">Atalhos:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIaDiasResposta({
                          segunda: { modo: 'horario', inicio: '18:00', fim: '08:00' },
                          terca: { modo: 'horario', inicio: '18:00', fim: '08:00' },
                          quarta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
                          quinta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
                          sexta: { modo: 'horario', inicio: '18:00', fim: '08:00' },
                          sabado: { modo: 'horario', inicio: '14:00', fim: '23:59' },
                          domingo: { modo: '24h', inicio: '00:00', fim: '08:00' },
                        })
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                    >
                      <Moon className="w-3 h-3" /> Fora do Expediente
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIaDiasResposta({
                          segunda: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          terca: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          quarta: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          quinta: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          sexta: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          sabado: { modo: '24h', inicio: '00:00', fim: '23:59' },
                          domingo: { modo: '24h', inicio: '00:00', fim: '23:59' },
                        })
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                    >
                      <Zap className="w-3 h-3" /> Sempre 24 Horas
                    </button>
                  </div>
                </div>

                {/* Lista dos 7 dias da semana */}
                <div className="divide-y divide-gray-100">
                  {DIAS_SEMANA.map((dia) => {
                    const cfg = iaDiasResposta[dia.chave] || { modo: 'horario', inicio: '18:00', fim: '08:00' }
                    const isViraNoite = cfg.modo === 'horario' && cfg.inicio && cfg.fim && cfg.inicio > cfg.fim

                    return (
                      <div key={dia.chave} className="py-2.5 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        {/* Nome do dia */}
                        <div className="w-36 flex items-center gap-2">
                          <span className="text-xs font-semibold text-gray-800">{dia.label}</span>
                        </div>

                        {/* Botões de Modo: 24h, Horário, Desativar */}
                        <div className="flex items-center p-0.5 bg-gray-100 rounded-lg self-start">
                          <button
                            type="button"
                            onClick={() => {
                              setIaDiasResposta((prev) => ({
                                ...prev,
                                [dia.chave]: { ...prev[dia.chave], modo: '24h' },
                              }))
                            }}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                              cfg.modo === '24h'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            24 Horas
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIaDiasResposta((prev) => ({
                                ...prev,
                                [dia.chave]: {
                                  ...prev[dia.chave],
                                  modo: 'horario',
                                  inicio: prev[dia.chave]?.inicio || (dia.chave === 'sabado' ? '14:00' : '18:00'),
                                  fim: prev[dia.chave]?.fim || '08:00',
                                },
                              }))
                            }}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                              cfg.modo === 'horario'
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-gray-600 hover:text-gray-900'
                            }`}
                          >
                            Horário
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIaDiasResposta((prev) => ({
                                ...prev,
                                [dia.chave]: { ...prev[dia.chave], modo: 'desativado' },
                              }))
                            }}
                            className={`px-2 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                              cfg.modo === 'desativado'
                                ? 'bg-gray-600 text-white shadow-2xs'
                                : 'text-gray-400 hover:text-gray-700'
                            }`}
                          >
                            Desativar
                          </button>
                        </div>

                        {/* Detalhes do horário ou status */}
                        <div className="flex-1 flex items-center justify-start md:justify-end gap-2">
                          {cfg.modo === 'horario' ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-gray-400 font-medium">Das</span>
                              <input
                                type="time"
                                value={cfg.inicio || '18:00'}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setIaDiasResposta((prev) => ({
                                    ...prev,
                                    [dia.chave]: { ...prev[dia.chave], inicio: val },
                                  }))
                                }}
                                className="px-2 py-1 text-xs font-mono font-medium border border-gray-200 rounded-md bg-white focus:ring-1 focus:ring-indigo-500"
                              />
                              <span className="text-[11px] text-gray-400 font-medium">até</span>
                              <input
                                type="time"
                                value={cfg.fim || '08:00'}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setIaDiasResposta((prev) => ({
                                    ...prev,
                                    [dia.chave]: { ...prev[dia.chave], fim: val },
                                  }))
                                }}
                                className="px-2 py-1 text-xs font-mono font-medium border border-gray-200 rounded-md bg-white focus:ring-1 focus:ring-indigo-500"
                              />
                              {isViraNoite ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700 bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded-full">
                                  <Moon className="w-3 h-3" /> Vira a noite (até o dia seguinte)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-gray-600 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded-full">
                                  Mesmo dia
                                </span>
                              )}
                            </div>
                          ) : cfg.modo === '24h' ? (
                            <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 bg-emerald-50/60 px-2.5 py-1 rounded-md">
                              ⚡ IA atende 24h sem interrupção
                            </span>
                          ) : (
                            <span className="text-[11px] text-gray-400 font-medium flex items-center gap-1 bg-gray-50 px-2.5 py-1 rounded-md">
                              🚫 IA pausada neste dia (apenas humano)
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* 4: Endereço da Loja com Busca Automática de CEP e Complemento */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-indigo-600" />
                    <label className="text-xs font-semibold text-gray-800">
                      4. Endereço Físico da Concessionária (Para localização e visitas)
                    </label>
                  </div>
                  {buscandoCep && (
                    <span className="text-[11px] text-indigo-600 flex items-center gap-1 font-medium">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Buscando CEP...
                    </span>
                  )}
                  {cepErro && (
                    <span className="text-[11px] text-red-500 font-medium">
                      {cepErro}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">CEP (Auto)</span>
                    <input
                      type="text"
                      value={iaEndereco.cep}
                      onChange={(e) => handleCepChange(e.target.value)}
                      placeholder="00000-000"
                      maxLength={9}
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border font-mono bg-indigo-50/20"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Rua / Avenida</span>
                    <input
                      type="text"
                      value={iaEndereco.rua}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, rua: e.target.value })}
                      placeholder="Av. dos Automóveis"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Número</span>
                    <input
                      type="text"
                      value={iaEndereco.numero}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, numero: e.target.value })}
                      placeholder="123"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Complemento</span>
                    <input
                      type="text"
                      value={iaEndereco.complemento}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, complemento: e.target.value })}
                      placeholder="Ex: Sala 2 / Loja B"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Bairro</span>
                    <input
                      type="text"
                      value={iaEndereco.bairro}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, bairro: e.target.value })}
                      placeholder="Centro"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Cidade</span>
                    <input
                      type="text"
                      value={iaEndereco.cidade}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, cidade: e.target.value })}
                      placeholder="São Paulo"
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[11px] font-medium text-gray-500 block mb-1">Estado (UF)</span>
                    <input
                      type="text"
                      value={iaEndereco.estado}
                      onChange={(e) => setIaEndereco({ ...iaEndereco, estado: e.target.value.toUpperCase().slice(0, 2) })}
                      placeholder="SP"
                      maxLength={2}
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2 border uppercase text-center font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 5: Número para Avisar sobre os Leads (Fixo ou Roleta de Vendedores) */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <Phone className="w-4 h-4 text-indigo-600" />
                  <div>
                    <label className="text-xs font-semibold text-gray-800">
                      5. Número para Avisar sobre os Leads (Visitas Agendadas e Simulações)
                    </label>
                    <p className="text-[11px] text-gray-400">Escolha se os alertas vão para um número fixo central ou distribuídos na roleta de vendedores.</p>
                  </div>
                </div>

                {/* Modo de Envio */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                  <div
                    onClick={() => {
                      setNotificacaoModo('loja_fixo')
                      setNotificacaoVendedores([])
                      setNotificacaoInstanciaNome('')
                      setNotificacaoInstanciaToken('')
                    }}
                    className={`cursor-pointer rounded-lg p-3 border-2 transition-all ${
                      notificacaoModo === 'loja_fixo'
                        ? 'border-indigo-600 bg-indigo-50/40 text-indigo-900 shadow-2xs'
                        : 'border-gray-200 hover:border-gray-300 text-gray-700 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-semibold">WhatsApp Fixo da Loja</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">Envia todos os alertas para um único número central (ex: Gerente de Vendas).</p>
                  </div>

                  <div
                    onClick={() => {
                      setNotificacaoModo('roleta')
                      setNotificacaoWhatsapp('')
                      setNotificacaoInstanciaNome('')
                      setNotificacaoInstanciaToken('')
                    }}
                    className={`cursor-pointer rounded-lg p-3 border-2 transition-all ${
                      notificacaoModo === 'roleta'
                        ? 'border-indigo-600 bg-indigo-50/40 text-indigo-900 shadow-2xs'
                        : 'border-gray-200 hover:border-gray-300 text-gray-700 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-semibold">Roleta de Vendedores</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">Distribui os alertas em rodízio entre a equipe de vendedores cadastrada.</p>
                  </div>

                  <div
                    onClick={() => {
                      setNotificacaoModo('instancia_fixa')
                      setNotificacaoVendedores([])
                      if (!notificacaoWhatsapp && formData.nome_instancia) {
                        const currentInst = instancias.find(i => i.nome_instancia === formData.nome_instancia)
                        if (currentInst?.owner) {
                          setNotificacaoWhatsapp(formatWhatsApp(currentInst.owner))
                        }
                      }
                      if (!notificacaoInstanciaNome) {
                        const davi = instancias.find(i => i.nome_instancia?.toLowerCase() === 'davi')
                        if (davi) {
                          setNotificacaoInstanciaNome(davi.nome_instancia)
                          setNotificacaoInstanciaToken(davi.token || '')
                        }
                      }
                    }}
                    className={`cursor-pointer rounded-lg p-3 border-2 transition-all ${
                      notificacaoModo === 'instancia_fixa'
                        ? 'border-indigo-600 bg-indigo-50/40 text-indigo-900 shadow-2xs'
                        : 'border-gray-200 hover:border-gray-300 text-gray-700 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Send className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-semibold">Instância Fixa (Avisar a Loja)</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">Usa outra instância (ex: Davi) para avisar diretamente no WhatsApp conectado da loja.</p>
                  </div>
                </div>

                {/* Campo para WhatsApp Fixo (suporta 1 ou mais números) */}
                {notificacaoModo === 'loja_fixo' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-medium text-gray-700">
                        WhatsApp do Gerente / Loja (com DDD)
                      </label>
                      <button
                        type="button"
                        onClick={() => setNotificacaoWhatsappsFixos((prev) => [...prev, ""])}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar número
                      </button>
                    </div>
                    <div className="space-y-2">
                      {notificacaoWhatsappsFixos.map((num, idx) => (
                        <div key={idx} className="flex items-center gap-2 max-w-md">
                          <input
                            type="text"
                            value={num}
                            onChange={(e) => {
                              const formatted = formatWhatsApp(e.target.value)
                              setNotificacaoWhatsappsFixos((prev) =>
                                prev.map((item, i) => (i === idx ? formatted : item))
                              )
                            }}
                            placeholder="(11) 99999-9999"
                            maxLength={15}
                            className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border font-medium font-mono"
                          />
                          {notificacaoWhatsappsFixos.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setNotificacaoWhatsappsFixos((prev) => prev.filter((_, i) => i !== idx))
                              }
                              title="Remover número"
                              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Formato automático: (DDD) 9XXXX-XXXX. Você pode adicionar mais de um número para avisar vários responsáveis.
                    </p>
                  </div>
                )}

                {/* Configuração para Modo Instância Fixa (Avisar a Loja via outra instância) */}
                {notificacaoModo === 'instancia_fixa' && (
                  <div className="space-y-3 bg-indigo-50/30 p-3.5 rounded-lg border border-indigo-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-gray-800 mb-1">
                          Instância Notificadora (Quem envia o alerta)
                        </label>
                        <select
                          value={notificacaoInstanciaNome}
                          onChange={(e) => {
                            const val = e.target.value
                            setNotificacaoInstanciaNome(val)
                            const found = instancias.find((i) => i.nome_instancia === val)
                            if (found) {
                              setNotificacaoInstanciaToken(found.token || '')
                            }
                          }}
                          className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border bg-white focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value="">-- Selecione a instância externa (ex: Davi) --</option>
                          {instancias.map((inst) => (
                            <option key={inst.nome_instancia} value={inst.nome_instancia}>
                              {inst.nome_instancia} {inst.is_connected ? "🟢 Conectada" : "⚪ Desconectada"} {inst.owner ? `(${inst.owner})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-800 mb-1">
                          Token da Instância Notificadora
                        </label>
                        <input
                          type="text"
                          value={notificacaoInstanciaToken}
                          onChange={(e) => setNotificacaoInstanciaToken(e.target.value.trim())}
                          placeholder="Token da Uazapi da instância notificadora..."
                          className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border font-mono bg-white focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-gray-800">
                          WhatsApp Conectado da Loja / IA (Quem recebe o alerta)
                        </label>
                        {formData.nome_instancia && (
                          <button
                            type="button"
                            onClick={() => {
                              const currentInst = instancias.find(i => i.nome_instancia === formData.nome_instancia)
                              if (currentInst?.owner) {
                                const raw = String(currentInst.owner).replace(/\D/g, "")
                                const local = raw.startsWith("55") && raw.length >= 12 ? raw.slice(2) : raw
                                setNotificacaoWhatsapp(formatWhatsApp(local))
                              }
                            }}
                            className="text-[11px] text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                          >
                            Puxar WhatsApp da Instância ({formData.nome_instancia})
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={notificacaoWhatsapp}
                        onChange={(e) => setNotificacaoWhatsapp(formatWhatsApp(e.target.value))}
                        placeholder="(11) 99999-9999"
                        maxLength={15}
                        className="block w-full max-w-sm rounded-md border-gray-300 sm:text-xs p-2.5 border font-medium font-mono bg-white"
                      />
                      <p className="text-[11px] text-gray-400 mt-1">
                        Número de WhatsApp oficial da loja que receberá o aviso do lead como se a instância externa (ex: Davi) tivesse enviado.
                      </p>
                    </div>
                  </div>
                )}

                {/* Lista para Roleta de Vendedores */}
                {notificacaoModo === 'roleta' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-gray-700">Equipe de Vendedores da Loja</span>
                      <button
                        type="button"
                        onClick={addVendedor}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar Vendedor
                      </button>
                    </div>

                    {notificacaoVendedores.length === 0 ? (
                      <div className="text-center py-4 bg-gray-50 rounded-lg border border-dashed border-gray-200 text-xs text-gray-500">
                        Nenhum vendedor cadastrado na roleta. Clique em <strong>Adicionar Vendedor</strong> acima.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {notificacaoVendedores.map((v, idx) => (
                          <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 border border-gray-200">
                            <span className="text-xs font-bold text-gray-400 px-1.5">#{idx + 1}</span>
                            <input
                              type="text"
                              value={v.nome}
                              onChange={(e) => updateVendedor(idx, "nome", e.target.value)}
                              placeholder="Nome do Vendedor (ex: Carlos)"
                              className="block flex-1 rounded-md border-gray-300 sm:text-xs p-1.5 border bg-white"
                            />
                            <input
                              type="text"
                              value={v.telefone}
                              onChange={(e) => updateVendedor(idx, "telefone", formatWhatsApp(e.target.value))}
                              placeholder="(11) 99999-9999"
                              maxLength={15}
                              className="block w-40 rounded-md border-gray-300 sm:text-xs p-1.5 border bg-white font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => removeVendedor(idx)}
                              className="p-1.5 text-gray-400 hover:text-red-600 transition-colors rounded hover:bg-red-50 cursor-pointer"
                              title="Remover vendedor"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-gray-400">Todos os telefones contam com máscara automática brasileira (DDD) 9XXXX-XXXX.</p>
                  </div>
                )}
              </div>

              {/* 6. Régua de Follow-up Inteligente (Reengajamento de Leads Silenciosos) */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-800 block">
                        6. Régua de Follow-up Inteligente (Reengajamento de Leads Silenciosos)
                      </label>
                      <p className="text-[11px] text-gray-400">
                        Configure os intervalos e a abordagem da IA para recontatar leads que pararam de responder no WhatsApp.
                      </p>
                    </div>
                  </div>

                  {/* Switch de Ativação do Follow-up */}
                  <div className="flex items-center gap-2 self-start sm:self-auto bg-gray-50 border border-gray-200/80 px-3 py-1.5 rounded-lg">
                    <span className={`text-[11px] font-semibold ${followupAtivo ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {followupAtivo ? 'Follow-up Ativo' : 'Follow-up Pausado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFollowupAtivo(!followupAtivo)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        followupAtivo ? 'bg-emerald-600' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          followupAtivo ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {followupAtivo ? (
                  <div className="space-y-4">
                    {/* Trava de Madrugada */}
                    <div className="bg-indigo-50/30 p-3 rounded-lg border border-indigo-100/70 text-xs">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={followupNaoEnviarMadrugada}
                          onChange={(e) => setFollowupNaoEnviarMadrugada(e.target.checked)}
                          className="mt-0.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                        />
                        <div>
                          <span className="font-semibold text-gray-800 text-xs block">Não enviar follow-up de madrugada</span>
                          <span className="text-[11px] text-gray-500 block leading-tight">Quando ativado, fica marcado no banco para não disparar mensagens durante a madrugada.</span>
                        </div>
                      </label>
                    </div>

                    {/* Lista de Etapas Dinâmicas */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                          Régua de Disparos Sequenciais ({followupEtapas.length} {followupEtapas.length === 1 ? 'etapa' : 'etapas'})
                        </span>
                        <button
                          type="button"
                          onClick={resetToDefaultFollowup}
                          className="text-[11px] text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                          title="Restaurar sugestão recomendada (1h, 4h, 24h, 48h)"
                        >
                          Restaurar Padrão Recomendado
                        </button>
                      </div>

                      {followupEtapas.length === 0 ? (
                        <div className="text-center py-6 bg-gray-50 rounded-lg border border-dashed border-gray-200 text-xs text-gray-500">
                          Nenhuma etapa de follow-up cadastrada. Clique no botão abaixo para adicionar.
                        </div>
                      ) : (
                        <div className="space-y-3 relative before:absolute before:top-4 before:bottom-4 before:left-4 before:w-0.5 before:bg-indigo-100">
                          {followupEtapas.map((etapa, idx) => (
                            <div
                              key={etapa.id || `etapa-${idx}`}
                              className="relative pl-10 pr-3 py-3 rounded-xl bg-white border border-gray-200 shadow-2xs hover:border-indigo-200 transition-colors"
                            >
                              {/* Número da Etapa na Linha do Tempo */}
                              <div className="absolute left-2.5 top-3.5 w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shadow-xs">
                                {idx + 1}
                              </div>

                              <div className="space-y-2.5">
                                {/* Cabeçalho da Etapa: Tempo e Modo */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-gray-800">
                                      {idx === 0 ? "1º Follow-up" : `${idx + 1}º Follow-up`}
                                    </span>
                                    <span className="text-gray-400 text-xs">após</span>
                                    <div className="inline-flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={1}
                                        max={365}
                                        value={etapa.tempo_valor || ""}
                                        onChange={(e) => {
                                          const val = e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0)
                                          updateFollowupEtapa(idx, { tempo_valor: val })
                                        }}
                                        onBlur={() => {
                                          if (!etapa.tempo_valor || etapa.tempo_valor < 1) {
                                            updateFollowupEtapa(idx, { tempo_valor: 1 })
                                          }
                                        }}
                                        className="w-16 rounded border-gray-300 sm:text-xs p-1 border text-center font-bold text-indigo-700 bg-indigo-50/30"
                                      />
                                      <select
                                        value={etapa.tempo_unidade || "horas"}
                                        onChange={(e) => updateFollowupEtapa(idx, { tempo_unidade: e.target.value as any })}
                                        className="rounded border-gray-300 sm:text-xs p-1 border bg-white font-medium"
                                      >
                                        <option value="minutos">Minutos</option>
                                        <option value="horas">Horas</option>
                                        <option value="dias">Dias</option>
                                      </select>
                                    </div>
                                    <span className="text-[11px] text-gray-400">
                                      {idx === 0 ? "do silêncio do lead" : "da etapa anterior"}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 self-end sm:self-auto">
                                    {/* Seletor IA Contextual vs Fixo */}
                                    <div className="inline-flex rounded-md p-0.5 bg-gray-100 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() => updateFollowupEtapa(idx, { tipo_mensagem: 'ia_contextual' })}
                                        className={`px-2 py-0.5 rounded font-medium transition-all ${
                                          etapa.tipo_mensagem === 'ia_contextual'
                                            ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                                            : 'text-gray-500 hover:text-gray-700'
                                        }`}
                                      >
                                        🤖 IA Contextual
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updateFollowupEtapa(idx, { tipo_mensagem: 'fixo' })}
                                        className={`px-2 py-0.5 rounded font-medium transition-all ${
                                          etapa.tipo_mensagem === 'fixo'
                                            ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                                            : 'text-gray-500 hover:text-gray-700'
                                        }`}
                                      >
                                        📝 Texto Fixo
                                      </button>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => removeFollowupEtapa(idx)}
                                      className="p-1 text-gray-400 hover:text-red-600 transition-colors rounded hover:bg-red-50 cursor-pointer"
                                      title="Remover esta etapa"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Conteúdo da Mensagem ou Prompt */}
                                {etapa.tipo_mensagem === 'ia_contextual' ? (
                                  <div>
                                    <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                      Diretriz para a IA gerar a mensagem (Contextualizada com a conversa):
                                    </label>
                                    <input
                                      type="text"
                                      value={etapa.instrucao_ia || ""}
                                      onChange={(e) => updateFollowupEtapa(idx, { instrucao_ia: e.target.value })}
                                      placeholder="Ex: Reengajamento suave perguntando se restou alguma dúvida sobre o veículo..."
                                      className="w-full rounded-md border-gray-300 sm:text-xs p-2 border focus:ring-1 focus:ring-indigo-500 bg-gray-50/50"
                                    />
                                  </div>
                                ) : (
                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="block text-[11px] font-medium text-gray-600">
                                        Mensagem Fixa Pré-definida:
                                      </label>
                                      <span className="text-[10px] text-gray-400 font-mono">
                                        Tags: &#123;nome&#125;, &#123;veiculo&#125;, &#123;atendente&#125;
                                      </span>
                                    </div>
                                    <textarea
                                      rows={2}
                                      value={etapa.mensagem_fixa || ""}
                                      onChange={(e) => updateFollowupEtapa(idx, { mensagem_fixa: e.target.value })}
                                      placeholder="Olá {nome}, tudo bem? Gostaria de saber se ficou alguma dúvida..."
                                      className="w-full rounded-md border-gray-300 sm:text-xs p-2 border focus:ring-1 focus:ring-indigo-500 font-mono text-xs"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={addFollowupEtapa}
                        className="w-full py-2.5 px-3 border border-dashed border-indigo-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50/30 hover:bg-indigo-50/60 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Adicionar Próxima Etapa de Follow-up
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-gray-50 border border-gray-200/80 rounded-lg p-3 text-xs text-gray-500 flex items-center gap-2">
                    <Info className="w-4 h-4 text-gray-400 shrink-0" />
                    <span>
                      O follow-up automático está <strong>pausado</strong> para este cliente. A IA responderá apenas quando o lead enviar mensagem.
                    </span>
                  </div>
                )}
              </div>

              {/* 7. Números autorizados para teste da IA (Whitelist) */}
              <div className="bg-white rounded-lg p-4 border border-gray-200/80 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <div>
                      <label className="text-xs font-semibold text-gray-800">
                        7. Números Autorizados para Teste da IA (Whitelist de Homologação)
                      </label>
                      <p className="text-[11px] text-gray-400">
                        Restrinja as respostas da IA apenas para números específicos durante a fase de testes. Se deixar vazio, responderá normalmente a todos os clientes.
                      </p>
                    </div>
                  </div>
                  {iaNumerosTeste.length > 0 ? (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full self-start sm:self-auto">
                      🔒 Modo Teste Ativo ({iaNumerosTeste.length} {iaNumerosTeste.length === 1 ? 'número' : 'números'})
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full self-start sm:self-auto">
                      🌐 Modo Público (Todos os leads)
                    </span>
                  )}
                </div>

                {/* Input com máscara e botão adicionar */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 max-w-sm">
                    <input
                      type="text"
                      value={novoNumeroTeste}
                      onChange={(e) => setNovoNumeroTeste(formatWhatsApp(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addNumeroTeste()
                        }
                      }}
                      placeholder="(DDD) 9XXXX-XXXX"
                      maxLength={15}
                      className="block w-full rounded-md border-gray-300 sm:text-xs p-2.5 border font-mono bg-gray-50/40"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addNumeroTeste}
                    disabled={!novoNumeroTeste.trim()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 px-3.5 py-2.5 rounded-md transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar Número
                  </button>
                </div>

                {/* Lista dos números autorizados */}
                {iaNumerosTeste.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-100">
                    {iaNumerosTeste.map((num, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-mono shadow-2xs"
                      >
                        <span>{num}</span>
                        <button
                          type="button"
                          onClick={() => removeNumeroTeste(num)}
                          className="text-indigo-400 hover:text-red-600 transition-colors cursor-pointer ml-1"
                          title="Remover número autorizado"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 mt-2 italic">
                    Nenhum número restrito cadastrado. A IA está liberada para responder a todos os contatos no WhatsApp.
                  </p>
                )}
              </div>
            </div>
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 mb-4 gap-2">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">Vincular Tabelas do Cliente</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Escolha o banco de dados (NocoDB ou Supabase) e vincule as tabelas deste cliente.</p>
                </div>

                {/* Seletor NocoDB vs Supabase */}
                <div className="flex items-center p-1 bg-gray-100 rounded-xl self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setBancoProvider('nocodb')
                      fetchTables('nocodb')
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      bancoProvider === 'nocodb'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-white"></span>
                    NocoDB
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBancoProvider('supabase')
                      fetchTables('supabase')
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      bancoProvider === 'supabase'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-white"></span>
                    Supabase
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mb-4 text-xs text-gray-500">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gray-100 font-medium text-gray-700">
                  {bancoProvider === 'nocodb' ? '🟢 Conectado ao NocoDB' : '🔵 Conectado ao Supabase'}
                </span>
                <span>• {loadingTables ? "Carregando tabelas..." : `${tables.length} tabelas encontradas`}</span>
                <button
                  type="button"
                  onClick={() => {
                    setBancoProvider('nocodb')
                    setModuloEstoqueAtivo(true)
                    setFormData((prev) => ({
                      ...prev,
                      tabela_leads: "ia_concessionarias_leads",
                      tabela_bloqueios: "ia_concessionarias_bloqueio_de_mensagens",
                      tabela_memoria: "ia_concessionarias_memoria_mensagem",
                      tabela_estoque: "ia_concessionarias_estoque",
                    }))
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[11px] transition-colors cursor-pointer"
                  title="Preenche automaticamente as 4 tabelas unificadas (filtradas pela instância do cliente)"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Usar Tabelas Padrão (IA Concessionárias)
                </button>
                <button
                  type="button"
                  onClick={() => fetchTables(bancoProvider)}
                  className="text-indigo-600 hover:underline flex items-center gap-1 ml-auto font-medium"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingTables ? 'animate-spin' : ''}`} />
                  Recarregar tabelas
                </button>
              </div>

              <div className="grid grid-cols-1 gap-y-5 gap-x-4 sm:grid-cols-2">
                <TableSelect
                  label="Tabela de Leads"
                  value={formData.tabela_leads}
                  onChange={(v) => setFormData({ ...formData, tabela_leads: v })}
                  tables={tables}
                  loadingTables={loadingTables}
                />
                <TableSelect
                  label="Tabela de Bloqueios"
                  value={formData.tabela_bloqueios}
                  onChange={(v) => setFormData({ ...formData, tabela_bloqueios: v })}
                  tables={tables}
                  loadingTables={loadingTables}
                />
                <TableSelect
                  label="Tabela de Memória (Chat)"
                  value={formData.tabela_memoria}
                  onChange={(v) => setFormData({ ...formData, tabela_memoria: v })}
                  tables={tables}
                  loadingTables={loadingTables}
                />
              </div>
            </div>
          </>
        )}

        {/* MÓDULOS E FUNCIONALIDADES */}
        <div>
          <div className="pb-3 border-b border-gray-100 mb-4">
            <h3 className="text-base font-semibold text-gray-900">Módulos e Funcionalidades</h3>
                <p className="text-xs text-gray-500 mt-0.5">Recursos opcionais habilitados para este cliente no painel.</p>
              </div>

              <div className="space-y-4">
                {/* 1. MÓDULO BANCOS (CREDERE) */}
                <div className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl shrink-0 mt-0.5">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-gray-900">Integração Bancária — Credere</h4>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Novo
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Permite ao lojista visualizar, cadastrar e reconectar credenciais bancárias (Pan, BV, Santander, Itaú, etc.).
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer ml-4">
                      <input
                        type="checkbox"
                        checked={moduloBancosAtivo}
                        onChange={(e) => {
                          const ativo = e.target.checked
                          setModuloBancosAtivo(ativo)
                          if (ativo && credereStores.length === 0) {
                            fetchCredereStores()
                          }
                          if (!ativo) {
                            setCredereStoreId("")
                          }
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>

                  {moduloBancosAtivo && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <label className="block text-xs font-semibold text-gray-700">
                            Loja na Credere (store_id)
                          </label>
                          <button
                            type="button"
                            onClick={fetchCredereStores}
                            disabled={loadingCredereStores}
                            className="text-[10px] text-gray-400 hover:text-indigo-600 flex items-center gap-1 font-medium cursor-pointer"
                            title="Atualizar lista de lojas da Credere"
                          >
                            <RefreshCw className={`w-3 h-3 ${loadingCredereStores ? "animate-spin" : ""}`} />
                            Atualizar
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsManualCredereStore(!isManualCredereStore)}
                          className="text-[10px] text-indigo-600 hover:underline font-medium cursor-pointer"
                        >
                          {isManualCredereStore ? "Selecionar da lista Credere" : "Digitar ID manualmente"}
                        </button>
                      </div>

                      {isManualCredereStore ? (
                        <input
                          type="text"
                          required={moduloBancosAtivo}
                          value={credereStoreId}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '')
                            setCredereStoreId(val)
                            if (val.length >= 4) fetchStoreBanksAndAutoFill(val)
                          }}
                          className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2.5 border font-mono"
                          placeholder="Ex: 24491"
                        />
                      ) : (
                        <div className="relative">
                          <select
                            required={moduloBancosAtivo}
                            value={credereStoreId}
                            onChange={(e) => {
                              const val = e.target.value
                              setCredereStoreId(val)
                              if (val) fetchStoreBanksAndAutoFill(val)
                            }}
                            className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2.5 pr-8 bg-white border font-mono appearance-none"
                          >
                            <option value="">
                              {loadingCredereStores ? "Carregando lojas da Credere..." : "-- Selecione a loja correspondente na Credere --"}
                            </option>
                            {credereStores.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name} (ID: {st.id}{st.cnpj ? ` • ${st.cnpj}` : ''}{st.city ? ` • ${st.city}-${st.uf}` : ''})
                              </option>
                            ))}
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                            {loadingCredereStores ? (
                              <RefreshCw className="h-4 w-4 animate-spin text-gray-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </div>
                        </div>
                      )}
                      <p className="text-[11px] text-gray-400 mt-1.5">
                        Identificador da loja na Credere usado para consultar e gerenciar as credenciais bancárias.
                      </p>

                      {/* Configuração da Simulação salva automaticamente no banco para o n8n */}
                      <SimulacaoConfigCard
                        webhookUrl={simWebhookUrl}
                        onChangeWebhookUrl={setSimWebhookUrl}
                        uf={simUf}
                        onChangeUf={setSimUf}
                        cidade={simCidade}
                        onChangeCidade={setSimCidade}
                        zeroKm={simZeroKm}
                        onChangeZeroKm={setSimZeroKm}
                        minReturn={simMinReturn}
                        onChangeMinReturn={setSimMinReturn}
                        maxReturn={simMaxReturn}
                        onChangeMaxReturn={setSimMaxReturn}
                      />

                      {/* JavaScript Simulação Credere (Padrão ou Personalizado) */}
                      <JsSimulacaoCredereCard
                        mode={jsSimulacaoModo}
                        onChangeMode={setJsSimulacaoModo}
                        customCode={jsSimulacaoCustom}
                        onChangeCustomCode={setJsSimulacaoCustom}
                      />
                    </div>
                  )}
                </div>

                {/* 1B. MÓDULO BANCOS (ZINIX) */}
                <div className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl shrink-0 mt-0.5">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-gray-900">Integração Bancária — Zinix</h4>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                            Novo
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Vincula a loja na plataforma Zinix (id_loja_zinix) e configura o script JavaScript da simulação bancária.
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer ml-4">
                      <input
                        type="checkbox"
                        checked={moduloZinixAtivo}
                        onChange={(e) => {
                          const ativo = e.target.checked
                          setModuloZinixAtivo(ativo)
                          if (ativo && zinixStores.length === 0) {
                            fetchZinixStores()
                          }
                          if (!ativo) {
                            setIdLojaZinix("")
                          }
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600"></div>
                    </label>
                  </div>

                  {moduloZinixAtivo && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <label className="block text-xs font-semibold text-gray-700">
                            Loja na Zinix (id_loja_zinix)
                          </label>
                          <button
                            type="button"
                            onClick={fetchZinixStores}
                            disabled={loadingZinixStores}
                            className="text-[10px] text-gray-400 hover:text-violet-600 flex items-center gap-1 font-medium cursor-pointer"
                            title="Atualizar lista de lojas da Zinix"
                          >
                            <RefreshCw className={`w-3 h-3 ${loadingZinixStores ? "animate-spin" : ""}`} />
                            Atualizar
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsManualZinixStore(!isManualZinixStore)}
                          className="text-[10px] text-violet-600 hover:underline font-medium cursor-pointer"
                        >
                          {isManualZinixStore ? "Selecionar da lista Zinix" : "Digitar ID manualmente"}
                        </button>
                      </div>

                      {isManualZinixStore ? (
                        <input
                          type="text"
                          required={moduloZinixAtivo}
                          value={idLojaZinix}
                          onChange={(e) => setIdLojaZinix(e.target.value)}
                          className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-violet-500 focus:ring-violet-500 sm:text-xs p-2.5 border font-mono"
                          placeholder="Ex: 11338436-a796-4022-b56a-12cb919c73f6"
                        />
                      ) : (
                        <div className="relative">
                          <select
                            required={moduloZinixAtivo}
                            value={idLojaZinix}
                            onChange={(e) => setIdLojaZinix(e.target.value)}
                            className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-violet-500 focus:ring-violet-500 sm:text-xs p-2.5 pr-8 bg-white border font-mono appearance-none"
                          >
                            <option value="">
                              {loadingZinixStores ? "Carregando lojas da Zinix..." : "-- Selecione a loja correspondente na Zinix --"}
                            </option>
                            {zinixStores.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.trade_name || st.legal_name} ({st.cnpj_masked ? `${st.cnpj_masked} • ` : ""}{st.id})
                              </option>
                            ))}
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                            {loadingZinixStores ? (
                              <RefreshCw className="h-4 w-4 animate-spin text-gray-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </div>
                        </div>
                      )}
                      <p className="text-[11px] text-gray-400 mt-1.5">
                        ID da entidade jurídica na Zinix salvo na coluna <code className="font-mono text-violet-600">id_loja_zinix</code>.
                      </p>

                      {/* JavaScript Simulação Zinix (Padrão ou Personalizado) */}
                      <JsSimulacaoZinixCard
                        mode={jsSimulacaoZinixModo}
                        onChangeMode={setJsSimulacaoZinixModo}
                        customCode={jsSimulacaoZinixCustom}
                        onChangeCustomCode={setJsSimulacaoZinixCustom}
                      />
                    </div>
                  )}
                </div>

                {/* 2. MÓDULO DE ESTOQUE */}
                <div className="p-4 sm:p-5 rounded-xl border border-gray-200 bg-white shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0 mt-0.5">
                        <Car className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-gray-900">Módulo de Estoque</h4>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-200">
                            Opcional
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Habilita o gerenciamento de estoque, upload de fotos no Cloudflare R2 e botões de ativar/desativar veículos.
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer ml-4">
                      <input
                        type="checkbox"
                        checked={moduloEstoqueAtivo}
                        onChange={(e) => {
                          const ativo = e.target.checked
                          setModuloEstoqueAtivo(ativo)
                          if (!ativo) {
                            setFormData((prev) => ({ ...prev, tabela_estoque: "" }))
                          }
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  {moduloEstoqueAtivo && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      {tipoAtendimento === 'sem_ia' && (
                        <div className="mb-3 p-3 bg-indigo-50/60 border border-indigo-100 rounded-lg text-xs text-indigo-800 flex items-center justify-between">
                          <span>Para clientes Sem IA, você pode usar a tabela compartilhada padrão <strong>semia_estoque</strong>.</span>
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, tabela_estoque: "semia_estoque" })}
                            className="text-xs font-semibold text-indigo-600 underline ml-2 shrink-0"
                          >
                            Usar semia_estoque
                          </button>
                        </div>
                      )}
                      <TableSelect
                        label="Tabela de Estoque (NocoDB ou Supabase)"
                        value={formData.tabela_estoque}
                        onChange={(v) => setFormData({ ...formData, tabela_estoque: v })}
                        tables={tables}
                        loadingTables={loadingTables}
                      />
                      <p className="text-[11px] text-gray-500 mt-1.5">
                        Ex: <code className="text-indigo-600 font-mono font-semibold">semia_estoque</code> ou o ID da tabela no NocoDB.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. SINCRONIZAÇÃO AUTOMÁTICA DE ESTOQUE (TABELA UNIFICADA IA) */}
                {tipoAtendimento === 'com_ia' && (
                  <EstoqueSyncConfigCard
                    value={estoqueSyncConfig}
                    onChange={setEstoqueSyncConfig}
                    instanciaNome={formData.nome_instancia}
                  />
                )}
              </div>
            </div>

            {tipoAtendimento === 'com_ia' && (
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">Configurações Avançadas (Opcional)</h3>
                    <p className="text-xs text-gray-500 mt-0.5">Credenciais para o modelo Multi-Supabase e integração WhatsApp.</p>
                  </div>
                </div>
              
                <div className="grid grid-cols-1 gap-y-5 gap-x-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Supabase URL (Cliente)</label>
                    <input
                      type="text" value={formData.supabase_url}
                      onChange={(e) => setFormData({ ...formData, supabase_url: e.target.value })}
                      className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono text-xs"
                      placeholder="https://xxx.supabase.co"
                    />
                  </div>
                  
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Supabase Anon Key</label>
                    <input
                      type="text" value={formData.supabase_anon_key}
                      onChange={(e) => setFormData({ ...formData, supabase_anon_key: e.target.value })}
                      className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono text-xs"
                      placeholder="eyJh..."
                    />
                  </div>
                  
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Supabase Service Role Key</label>
                    <input
                      type="password" value={formData.supabase_service_role_key}
                      onChange={(e) => setFormData({ ...formData, supabase_service_role_key: e.target.value })}
                      className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono text-xs"
                      placeholder="eyJh..."
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="pt-5 border-t border-gray-100 flex justify-end gap-3">
          <button
            type="button" onClick={() => router.back()}
            className="py-2.5 px-5 border border-gray-300 rounded-xl shadow-xs text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit" disabled={loading}
            className="inline-flex items-center gap-2 justify-center py-2.5 px-6 border border-transparent shadow-xs text-sm font-medium rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Criando...</span>
              </>
            ) : (
              <span>Criar Cliente</span>
            )}
          </button>
        </div>
      </form>

      {/* Modal de Criação de Instância na Uazapi com QR Code */}
      {showCriarModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Criar Instância na Uazapi</h3>
                <p className="text-xs text-gray-500">Cria a instância e gera o QR Code na hora</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCriarModal(false)
                  setInstanciaQrCode(null)
                }}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {!instanciaQrCode ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nome da Instância (ex: Nome da Loja)
                  </label>
                  <input
                    type="text"
                    value={novaInstanciaNome}
                    onChange={(e) => setNovaInstanciaNome(e.target.value)}
                    placeholder="Ex: FinezMotors"
                    className="block w-full rounded-lg border-gray-300 shadow-xs focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2.5 border font-mono"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Será criada diretamente no servidor da Uazapi e configurado o webhook.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCriarModal(false)}
                    className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleCriarInstanciaUazapi}
                    disabled={creatingInstancia || !novaInstanciaNome.trim()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    {creatingInstancia ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Criando na Uazapi...</span>
                      </>
                    ) : (
                      <span>Criar e Gerar QR Code</span>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-4 py-2">
                <div className="inline-flex p-3 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Instância criada com sucesso!
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-1">Escaneie o QR Code do WhatsApp</h4>
                  <p className="text-xs text-gray-500 max-w-xs mx-auto">
                    Abra o WhatsApp no aparelho da concessionária, vá em <strong>Aparelhos Conectados</strong> e aponte para o código:
                  </p>
                </div>

                <div className="flex justify-center p-3 bg-gray-50 border border-gray-100 rounded-xl max-w-xs mx-auto">
                  <img
                    src={instanciaQrCode}
                    alt="QR Code WhatsApp"
                    className="w-56 h-56 rounded-lg object-contain"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCriarModal(false)
                      setInstanciaQrCode(null)
                    }}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
                  >
                    Concluído (Instância vinculada)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
