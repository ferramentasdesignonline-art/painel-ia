"use client";

import React, { useState, useEffect } from "react";
import { MegaAgentBuilder } from "./MegaAgentBuilder";
import {
  Bot,
  Search,
  Check,
  Save,
  Building2,
  Clock,
  MapPin,
  Smartphone,
  Landmark,
  Bell,
  Users,
  MessageSquare,
  Sparkles,
  HelpCircle,
  Copy,
  ExternalLink,
  Plus,
  Trash2,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Share2,
  Layers,
  Code2,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Workflow,
  ArrowUp,
  ArrowDown,
  Eye,
  Car
} from "lucide-react";

export interface FluxoEtapa {
  id: string;
  ordem: number;
  titulo: string;
  subtitulo: string;
  ativo: boolean;
  obrigatorio?: boolean;
  instrucao: string;
}

const DEFAULT_FLUXO_ETAPAS: FluxoEtapa[] = [
  {
    id: "boas_vindas",
    ordem: 1,
    titulo: "1. Boas-Vindas & Acolhimento Humanizado",
    subtitulo: "Primeiro contato, nome da Sofia e concessionária",
    ativo: true,
    obrigatorio: true,
    instrucao: "Cumprimente o cliente com linguagem natural, amigável e informal de WhatsApp. Apresente-se pelo seu nome e diga que fala da concessionária {loja}. Se for a primeira mensagem, dê as boas-vindas. Jamais envie blocos longos de texto nem soe como um robô corporativo.",
  },
  {
    id: "identificacao_veiculo",
    ordem: 2,
    titulo: "2. Identificação do Veículo de Interesse",
    subtitulo: "Captar modelo, ano e validar disponibilidade",
    ativo: true,
    obrigatorio: true,
    instrucao: "Descubra qual veículo o cliente busca ou confirme o modelo caso já tenha vindo de um anúncio. Consulte imediatamente a ferramenta de estoque oficial para validar se o carro está no pátio e pegar as fotos reais. NUNCA diga que não tem antes de checar no sistema.",
  },
  {
    id: "veiculo_troca",
    ordem: 3,
    titulo: "3. Avaliação de Troca & Entrada",
    subtitulo: "Descobrir seminovo e planejamento de entrada",
    ativo: true,
    instrucao: "Pergunte gentilmente se o cliente tem algum carro ou moto usado para dar na troca (ano, modelo, km aproximada e versão) ou se já pensou em algum valor de entrada. Enfatize que a concessionária tem a melhor avaliação de usados da região.",
  },
  {
    id: "financiamento",
    ordem: 4,
    titulo: "4. Simulação de Financiamento Bancário (Credere)",
    subtitulo: "Coleta segura de CPF e cálculo de parcelas",
    ativo: true,
    instrucao: "Caso o cliente queira financiar ou parcelar, informe que temos parceria direta com os principais bancos (Santander, BV, Itaú, Pan, Safra, etc.). Solicite sutilmente o CPF e a Data de Nascimento para calcular as parcelas reais sem custo e sem compromisso.",
  },
  {
    id: "agendamento_visita",
    ordem: 5,
    titulo: "5. Agendamento de Visita & Test-Drive",
    subtitulo: "Trazer o cliente para o showroom físico",
    ativo: true,
    instrucao: "Convide o cliente para vir à loja tomar um café especial, ver o carro de perto e fazer um test-drive completo. Sugira horários compatíveis com o expediente da loja ({horarios}) e confirme o endereço físico ({endereco}).",
  },
  {
    id: "passagem_vendedor",
    ordem: 6,
    titulo: "6. Notificação & Passagem para Consultor Comercial",
    subtitulo: "Passagem do bastão para o vendedor fechar",
    ativo: true,
    obrigatorio: true,
    instrucao: "Quando o lead agendar a visita, aceitar simulação ou pedir proposta especial de fechamento, envie um alerta instantâneo com o resumo da negociação para a equipe de vendas no WhatsApp. Avise ao cliente que o especialista entrará em contato em minutos.",
  },
];

interface Vendedor {
  nome: string;
  telefone: string;
}

interface FollowupItem {
  etapa: number;
  tempo_horas: number;
  objetivo?: string;
  template: string;
}

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
    </svg>
  );
}

const BANCOS_FEBRABAN = [
  { code: "033", nome: "Santander" },
  { code: "655", nome: "BV Financeira / Votorantim" },
  { code: "341", nome: "Itaú" },
  { code: "394", nome: "Bradesco Financiamentos" },
  { code: "M14", nome: "Banco Pan" },
  { code: "422", nome: "Banco Safra" },
  { code: "336", nome: "C6 Bank" },
  { code: "carbank", nome: "Carbank" },
  { code: "342", nome: "Creditas" },
];

const LLM_MODELS: Record<string, { id: string; nome: string; desc: string }[]> = {
  openai: [
    { id: "gpt-4o-mini", nome: "GPT-4o Mini (Recomendado)", desc: "Ultrarrápido, altamente econômico e o mais indicado para WhatsApp diário." },
    { id: "gpt-4o", nome: "GPT-4o Omni Completo", desc: "Flagship multimodal: inteligência máxima, persuasão afiada e contorno avançado de objeções." },
    { id: "chatgpt-4o-latest", nome: "ChatGPT-4o Latest", desc: "Versão dinâmica e continuamente atualizada da OpenAI, a mesma usada no chatgpt.com." },
    { id: "gpt-4.5-preview", nome: "GPT-4.5 Preview (Orion)", desc: "O maior modelo de fronteira da OpenAI: inteligência contextual máxima e nuances profundas." },
    { id: "o3-mini", nome: "OpenAI o3-mini (Raciocínio Rápido)", desc: "Novo modelo da família o3: raciocínio rápido para regras financeiras e cálculos exatos." },
    { id: "o1", nome: "OpenAI o1 (Raciocínio Avançado)", desc: "Raciocínio complexo passo a passo para negociações críticas e regras financeiras rigorosas." },
    { id: "o1-mini", nome: "OpenAI o1-mini", desc: "Raciocínio estruturado rápido e econômico para análise matemática e parcelas." },
    { id: "o1-preview", nome: "OpenAI o1-preview", desc: "Versão prévia do modelo de raciocínio profundo da OpenAI." },
    { id: "gpt-4-turbo", nome: "GPT-4 Turbo", desc: "Modelo analítico clássico com janela de contexto estendida (128k)." },
    { id: "gpt-4", nome: "GPT-4 (Original)", desc: "Modelo clássico de alta estabilidade e confiabilidade comprovada." },
    { id: "gpt-3.5-turbo", nome: "GPT-3.5 Turbo", desc: "Modelo legado rápido e econômico para tarefas diretas e triagem básica." },
  ],
  deepseek: [
    { id: "deepseek-chat", nome: "DeepSeek V3 (Chat)", desc: "Extremamente inteligente, fluente em português e com custo até 10x menor que a OpenAI." },
    { id: "deepseek-reasoner", nome: "DeepSeek R1 (Raciocínio)", desc: "Raciocínio passo a passo ultra avançado, ideal para simulações financeiras complexas." },
  ],
  anthropic: [
    { id: "claude-3-7-sonnet-20250219", nome: "Claude 3.7 Sonnet (Novo - Raciocínio Híbrido)", desc: "O mais recente da Anthropic: raciocínio híbrido e tom de voz excepcionalmente humano." },
    { id: "claude-3-5-sonnet-20241022", nome: "Claude 3.5 Sonnet", desc: "O mais humanizado do mercado para conversas empáticas e naturais." },
    { id: "claude-3-5-haiku-20241022", nome: "Claude 3.5 Haiku", desc: "Respostas quase instantâneas com baixo custo." },
    { id: "claude-3-opus-20240229", nome: "Claude 3 Opus", desc: "Modelo de altíssima profundidade e redação impecável." },
  ],
  google: [
    { id: "gemini-2.0-flash", nome: "Gemini 2.0 Flash (Novo)", desc: "Nova geração do Google: velocidade recorde e excelente compreensão comercial." },
    { id: "gemini-2.0-flash-lite-preview-02-05", nome: "Gemini 2.0 Flash Lite", desc: "Ultraleve e com latência mínima para alto volume de mensagens." },
    { id: "gemini-1.5-flash", nome: "Gemini 1.5 Flash", desc: "Velocidade impressionante com janela de contexto gigantesca." },
    { id: "gemini-1.5-pro", nome: "Gemini 1.5 Pro", desc: "Raciocínio profundo e análise completa de catálogos e fichas de veículos." },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", nome: "Llama 3.3 70B (Groq)", desc: "Velocidade extrema de geração (até 300 tokens/s) com inteligência aberta." },
    { id: "deepseek-r1-distill-llama-70b", nome: "DeepSeek R1 70B (Groq)", desc: "Raciocínio do DeepSeek R1 rodando na velocidade ultrarrápida da infraestrutura Groq." },
    { id: "mixtral-8x7b-32768", nome: "Mixtral 8x7B (Groq)", desc: "Modelo rápido e eficiente para respostas diretas." },
  ],
  openrouter: [
    { id: "deepseek/deepseek-r1", nome: "DeepSeek R1 (OpenRouter)", desc: "R1 completo via API do OpenRouter sem fila." },
    { id: "deepseek/deepseek-chat", nome: "DeepSeek V3 (OpenRouter)", desc: "V3 completo com alta disponibilidade e fallback automático." },
    { id: "meta-llama/llama-3.3-70b-instruct", nome: "Llama 3.3 70B (OpenRouter)", desc: "Llama 3.3 hospedado com roteamento de menor latência." },
    { id: "qwen/qwen-2.5-72b-instruct", nome: "Qwen 2.5 72B (OpenRouter)", desc: "Modelo topo de linha com excelente raciocínio em português." },
  ],
  custom: [
    { id: "custom", nome: "Modelo Personalizado (Digitar ID livremente)", desc: "Digite o identificador exato de qualquer modelo da sua escolha." },
  ]
};

function formatWhatsApp(val: string): string {
  const clean = val.replace(/\D/g, "").slice(0, 11);
  if (clean.length === 0) return "";
  if (clean.length <= 2) return `(${clean}`;
  if (clean.length <= 6) return `(${clean.slice(0, 2)}) ${clean.slice(2)}`;
  if (clean.length <= 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
  return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7, 11)}`;
}

export function AgentesManager({
  initialAgentes = [],
  initialClientesDisponiveis = [],
  initialCredereStores = [],
  initialUazapiInstances = [],
}: {
  initialAgentes?: any[];
  initialClientesDisponiveis?: any[];
  initialCredereStores?: any[];
  initialUazapiInstances?: any[];
}) {
  const [agentes, setAgentes] = useState<any[]>(initialAgentes);
  const [clientesDisponiveis, setClientesDisponiveis] = useState<any[]>(initialClientesDisponiveis);
  const [credereStores, setCredereStores] = useState<any[]>(initialCredereStores);
  const [uazapiInstances, setUazapiInstances] = useState<any[]>(initialUazapiInstances);
  const [selectedId, setSelectedId] = useState<number | string>(initialAgentes[0]?.id || "");
  const [searchTerm, setSearchTerm] = useState("");
  const [sidebarMinimized, setSidebarMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState<"identidade" | "workflow" | "estoque" | "llm" | "canais" | "credere" | "alertas" | "followup">("identidade");
  const [visaoModo, setVisaoModo] = useState<"mega_saas" | "detalhada">("mega_saas");
  const [selectedCanal, setSelectedCanal] = useState<"whatsapp" | "instagram" | "facebook" | "olx" | "webchat">("whatsapp");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [deletando, setDeletando] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedMetaWebhook, setCopiedMetaWebhook] = useState(false);
  const [copiedMetaVerify, setCopiedMetaVerify] = useState(false);
  const [copiedOlxWebhook, setCopiedOlxWebhook] = useState(false);
  const [modalPromptOpen, setModalPromptOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Testador de Estoque Anti-Alucinação
  const [termoBuscaEstoque, setTermoBuscaEstoque] = useState("Corolla");
  const [testandoEstoque, setTestandoEstoque] = useState(false);
  const [resultadoEstoque, setResultadoEstoque] = useState<any>(null);

  // Modal Novo Agente
  const [modalNovoOpen, setModalNovoOpen] = useState(false);
  const [modalModo, setModalModo] = useState<"novo" | "existente">("novo");
  const [clienteExistenteSelecionado, setClienteExistenteSelecionado] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novoSlug, setNovoSlug] = useState("");
  const [novoIaNome, setNovoIaNome] = useState("Sofia");
  const [novoWhatsInstancia, setNovoWhatsInstancia] = useState("");
  const [criandoAgente, setCriandoAgente] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState("");

  const selectedAgente = agentes.find((a) => String(a.id) === String(selectedId)) || agentes[0] || null;

  const [form, setForm] = useState<any>({
    ia_nome: "Sofia",
    ia_tom_voz: "consultivo",
    ia_regras_prompt: "",
    ia_instagram: "",
    ia_endereco: { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "SP" },
    ia_horarios: { seg_sex: "08:00 às 18:00", sabado: "08:00 às 13:00", domingo: "Fechado" },
    llm_provider: "openai",
    llm_model: "gpt-4o-mini",
    llm_temperature: 0.4,
    llm_api_key: "",
    whatsapp_instancia: "",
    whatsapp_token: "",
    whatsapp_api_url: "https://designonline.uazapi.com",
    canais_config: {
      instagram: { ativo: false, page_id: "", token: "" },
      facebook: { ativo: false, page_id: "", token: "" },
      olx: { ativo: false, client_id: "", client_secret: "" },
      webchat: { ativo: false, cor_primaria: "#4f46e5" },
    },
    tabela_estoque: "",
    credere_ativo: false,
    credere_store_id: "",
    credere_token: "",
    credere_bancos: ["033", "655", "341", "394", "M14", "422", "336", "carbank", "342"],
    notificacao_modo: "loja_fixo",
    notificacao_whatsapp: "",
    notificacao_vendedores: [] as Vendedor[],
    comportamento: {
      agrupador_ativo: true,
      debounce_segundos: 6,
      quebrar_mensagens: true,
      delay_segundos: 2.5,
    },
    followup_modo: "ia_contextual",
    followup: [] as FollowupItem[],
    fluxo_atendimento: DEFAULT_FLUXO_ETAPAS as FluxoEtapa[],
  });

  useEffect(() => {
    if (!selectedAgente) return;
    setForm({
      ia_nome: selectedAgente.ia_nome || "Sofia",
      ia_tom_voz: selectedAgente.ia_tom_voz || "consultivo",
      ia_regras_prompt: selectedAgente.ia_regras_prompt || "",
      ia_instagram: selectedAgente.ia_instagram || "",
      ia_endereco: selectedAgente.ia_endereco || { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "SP" },
      ia_horarios: selectedAgente.ia_horarios || { seg_sex: "08:00 às 18:00", sabado: "08:00 às 13:00", domingo: "Fechado" },
      llm_provider: selectedAgente.llm_provider || "openai",
      llm_model: selectedAgente.llm_model || "gpt-4o-mini",
      llm_temperature: selectedAgente.llm_temperature !== null && selectedAgente.llm_temperature !== undefined ? selectedAgente.llm_temperature : 0.4,
      llm_api_key: selectedAgente.llm_api_key || "",
      whatsapp_instancia: selectedAgente.whatsapp_instancia || "",
      whatsapp_token: selectedAgente.whatsapp_token || "",
      whatsapp_api_url: selectedAgente.whatsapp_api_url || "https://designonline.uazapi.com",
      canais_config: selectedAgente.canais_config || {
        instagram: { ativo: false, page_id: "", token: "" },
        facebook: { ativo: false, page_id: "", token: "" },
        olx: { ativo: false, client_id: "", client_secret: "" },
        webchat: { ativo: false, cor_primaria: "#4f46e5" },
      },
      tabela_estoque: selectedAgente.tabela_estoque || "",
      credere_ativo: Boolean(selectedAgente.credere_ativo),
      credere_store_id: selectedAgente.credere_store_id || "",
      credere_token: selectedAgente.credere_token || "",
      credere_bancos: selectedAgente.credere_bancos?.length ? selectedAgente.credere_bancos : ["033", "655", "341", "394", "M14", "422", "336", "carbank", "342"],
      notificacao_modo: selectedAgente.notificacao_modo || "loja_fixo",
      notificacao_whatsapp: selectedAgente.notificacao_whatsapp || "",
      notificacao_vendedores: selectedAgente.notificacao_vendedores || [],
      comportamento: {
        agrupador_ativo: selectedAgente.comportamento?.agrupador_ativo !== false,
        debounce_segundos: selectedAgente.comportamento?.debounce_segundos || 6,
        quebrar_mensagens: selectedAgente.comportamento?.quebrar_mensagens !== false,
        delay_segundos: selectedAgente.comportamento?.delay_segundos || 2.5,
      },
      followup_modo: selectedAgente.followup_modo || "ia_contextual",
      followup: selectedAgente.followup?.length
        ? selectedAgente.followup
        : [
            { etapa: 1, tempo_horas: 2, objetivo: "Retomar contato com pergunta aberta sobre o veículo", template: "Oi {nome}, tudo bem? Ficou alguma dúvida sobre o {veiculo}?" },
            { etapa: 2, tempo_horas: 24, objetivo: "Oferecer fotos adicionais, vídeo ou condição de entrada", template: "Fala {nome}! Passando para avisar que aquele {veiculo} ainda está no pátio. Gostaria de ver mais fotos ou um vídeo?" },
            { etapa: 3, tempo_horas: 48, objetivo: "Propor simulação de taxa ou test-drive presencial", template: "Olá {nome}, conseguimos taxas excelentes para o {veiculo} hoje. Quer que eu faça uma simulação rápida sem compromisso?" },
            { etapa: 4, tempo_horas: 96, objetivo: "Confirmar se ainda tem interesse ou se já fechou outro negócio", template: "Oi {nome}, você ainda tem interesse na compra do {veiculo} ou prefere que eu encerre seu atendimento por aqui?" },
            { etapa: 5, tempo_horas: 168, objetivo: "Despedida educada e encerramento (aplica tag Perdido)", template: "{nome}, como não tive seu retorno, vou encerrar nosso atendimento por enquanto para não incomodar. Se precisar de algo, é só me chamar!" },
          ],
      fluxo_atendimento: selectedAgente.fluxo_atendimento?.length
        ? selectedAgente.fluxo_atendimento
        : DEFAULT_FLUXO_ETAPAS,
    });
  }, [selectedAgente]);

  const fetchAgentes = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/agentes");
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.agentes)) {
          setAgentes(data.agentes);
          if (data.agentes.length === 0) {
            setSelectedId("");
          } else if (!selectedId || !data.agentes.some((a: any) => String(a.id) === String(selectedId))) {
            setSelectedId(data.agentes[0].id);
          }
        }
        if (Array.isArray(data.clientesDisponiveis)) {
          setClientesDisponiveis(data.clientesDisponiveis);
        }
        if (Array.isArray(data.credereStores)) {
          setCredereStores(data.credereStores);
        }
        if (Array.isArray(data.uazapiInstances)) {
          setUazapiInstances(data.uazapiInstances);
        }
      }
    } catch (err) {
      console.error("Erro ao carregar agentes:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedId) return;
    try {
      setSaving(true);
      setSaveSuccess(false);

      const res = await fetch(`/api/admin/agentes/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (data.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        setAgentes((prev) =>
          prev.map((a) => (String(a.id) === String(selectedId) ? { ...a, ...form } : a))
        );
      } else {
        alert("Erro ao salvar: " + (data.error || "Tente novamente."));
      }
    } catch (err: any) {
      alert("Erro ao conectar com servidor: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDesativarAgente = async () => {
    if (!selectedId) return;
    const nomeLoja = selectedAgente?.nome_loja || "esta concessionária";
    if (!confirm(`Deseja desativar o Agente de IA para "${nomeLoja}"?\n\nA concessionária continuará cadastrada no SaaS e você poderá reativar o Agente a qualquer momento.`)) return;

    try {
      setDeletando(true);
      const res = await fetch(`/api/admin/agentes/${selectedId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        await fetchAgentes();
      } else {
        alert("Erro ao desativar: " + (data.error || "Erro desconhecido"));
      }
    } catch (err: any) {
      alert("Erro ao desativar: " + err.message);
    } finally {
      setDeletando(false);
    }
  };

  const handleCriarNovoAgente = async () => {
    if (modalModo === "existente") {
      if (!clienteExistenteSelecionado) {
        alert("Selecione uma concessionária do SaaS para ativar.");
        return;
      }
      try {
        setCriandoAgente(true);
        const res = await fetch("/api/admin/agentes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cliente_existente_id: clienteExistenteSelecionado,
            ia_nome: novoIaNome || "Sofia",
          }),
        });
        const data = await res.json();
        if (data.success) {
          setModalNovoOpen(false);
          const ativadoId = clienteExistenteSelecionado;
          setClienteExistenteSelecionado("");
          await fetchAgentes();
          setSelectedId(ativadoId);
        } else {
          alert("Erro ao ativar: " + data.error);
        }
      } catch (err: any) {
        alert("Erro: " + err.message);
      } finally {
        setCriandoAgente(false);
      }
      return;
    }

    if (!novoNome) {
      alert("Digite o nome da concessionária.");
      return;
    }
    const finalSlug = (novoSlug || novoNome)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    try {
      setCriandoAgente(true);
      const res = await fetch("/api/admin/agentes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: novoNome.trim(),
          slug: finalSlug,
          ia_nome: "Sofia",
          whatsapp_instancia: finalSlug,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setModalNovoOpen(false);
        setNovoNome("");
        setNovoSlug("");
        setNovoWhatsInstancia("");
        await fetchAgentes();
        if (data.cliente?.id) setSelectedId(data.cliente.id);
      } else {
        alert("Erro ao criar: " + data.error);
      }
    } catch (err: any) {
      alert("Erro: " + err.message);
    } finally {
      setCriandoAgente(false);
    }
  };

  const toggleBanco = (code: string) => {
    setForm((prev: any) => {
      const exists = prev.credere_bancos.includes(code);
      const updated = exists
        ? prev.credere_bancos.filter((b: string) => b !== code)
        : [...prev.credere_bancos, code];
      return { ...prev, credere_bancos: updated };
    });
  };

  const addVendedor = () => {
    setForm((prev: any) => ({
      ...prev,
      notificacao_vendedores: [...prev.notificacao_vendedores, { nome: "", telefone: "" }],
    }));
  };

  const removeVendedor = (idx: number) => {
    setForm((prev: any) => ({
      ...prev,
      notificacao_vendedores: prev.notificacao_vendedores.filter((_: any, i: number) => i !== idx),
    }));
  };

  const updateVendedor = (idx: number, field: "nome" | "telefone", val: string) => {
    setForm((prev: any) => {
      const list = [...prev.notificacao_vendedores];
      list[idx] = { ...list[idx], [field]: val };
      return { ...prev, notificacao_vendedores: list };
    });
  };

  const handleCepChange = async (val: string) => {
    const cleaned = val.replace(/\D/g, "");
    let formatted = cleaned;
    if (cleaned.length > 5) {
      formatted = `${cleaned.slice(0, 5)}-${cleaned.slice(5, 8)}`;
    }

    setForm((prev: any) => ({
      ...prev,
      ia_endereco: { ...prev.ia_endereco, cep: formatted },
    }));

    if (cleaned.length === 8) {
      try {
        setBuscandoCep(true);
        setCepErro("");
        const res = await fetch(`https://viacep.com.br/ws/${cleaned}/json/`);
        const data = await res.json();
        if (data.erro) {
          setCepErro("CEP não localizado");
        } else {
          setForm((prev: any) => ({
            ...prev,
            ia_endereco: {
              ...prev.ia_endereco,
              cep: formatted,
              rua: data.logradouro || prev.ia_endereco?.rua || "",
              bairro: data.bairro || prev.ia_endereco?.bairro || "",
              cidade: data.localidade || prev.ia_endereco?.cidade || "",
              estado: data.uf || prev.ia_endereco?.estado || "SP",
            },
          }));
        }
      } catch (err) {
        setCepErro("Erro ao consultar");
      } finally {
        setBuscandoCep(false);
      }
    } else {
      setCepErro("");
    }
  };

  const moveFluxoEtapa = (index: number, direction: "up" | "down") => {
    setForm((prev: any) => {
      const list = [...(prev.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS)];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      const temp = list[index];
      list[index] = list[targetIndex];
      list[targetIndex] = temp;
      const renumbered = list.map((item, idx) => ({ ...item, ordem: idx + 1 }));
      return { ...prev, fluxo_atendimento: renumbered };
    });
  };

  const toggleFluxoEtapa = (index: number) => {
    setForm((prev: any) => {
      const list = [...(prev.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS)];
      list[index] = { ...list[index], ativo: !list[index].ativo };
      return { ...prev, fluxo_atendimento: list };
    });
  };

  const updateFluxoEtapaInstrucao = (index: number, val: string) => {
    setForm((prev: any) => {
      const list = [...(prev.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS)];
      list[index] = { ...list[index], instrucao: val };
      return { ...prev, fluxo_atendimento: list };
    });
  };

  const addCustomFluxoEtapa = () => {
    const titulo = prompt("Digite o nome da nova etapa (Ex: Oferta de Seguro / Garantia Estendida):");
    if (!titulo || !titulo.trim()) return;
    setForm((prev: any) => {
      const list = [...(prev.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS)];
      const nova: FluxoEtapa = {
        id: `custom_${Date.now()}`,
        ordem: list.length + 1,
        titulo: `${list.length + 1}. ${titulo.trim()}`,
        subtitulo: "Etapa personalizada da concessionária",
        ativo: true,
        instrucao: `Instrução para a etapa "${titulo.trim()}": oriente o cliente sobre esta condição comercial específica da loja.`,
      };
      return { ...prev, fluxo_atendimento: [...list, nova] };
    });
  };

  const removeCustomFluxoEtapa = (index: number) => {
    if (!confirm("Deseja remover esta etapa do fluxo?")) return;
    setForm((prev: any) => {
      const list = prev.fluxo_atendimento.filter((_: any, i: number) => i !== index);
      const renumbered = list.map((item: any, idx: number) => ({ ...item, ordem: idx + 1 }));
      return { ...prev, fluxo_atendimento: renumbered };
    });
  };

  const resetFluxoPadrao = () => {
    if (!confirm("Restaurar o fluxo de atendimento para as 6 etapas padrão de alta conversão?")) return;
    setForm((prev: any) => ({ ...prev, fluxo_atendimento: DEFAULT_FLUXO_ETAPAS }));
  };

  const handleTestarEstoque = async () => {
    if (!selectedAgente) return;
    try {
      setTestandoEstoque(true);
      setResultadoEstoque(null);
      const inst = form.whatsapp_instancia || selectedAgente.slug;
      const res = await fetch(`/api/agente/estoque?instancia=${encodeURIComponent(inst)}&busca=${encodeURIComponent(termoBuscaEstoque)}`);
      const data = await res.json();
      setResultadoEstoque(data);
    } catch (err: any) {
      alert("Erro ao consultar estoque: " + err.message);
    } finally {
      setTestandoEstoque(false);
    }
  };

  const getCompiledSystemPrompt = () => {
    const endFormatado = [
      form.ia_endereco?.rua ? `${form.ia_endereco.rua}, ${form.ia_endereco.numero || "S/N"}` : "",
      form.ia_endereco?.complemento || "",
      form.ia_endereco?.bairro || "",
      form.ia_endereco?.cidade ? `${form.ia_endereco.cidade} - ${form.ia_endereco?.estado || "SP"}` : "",
      form.ia_endereco?.cep ? `CEP: ${form.ia_endereco.cep}` : "",
    ].filter(Boolean).join(" - ");

    const etapasAtivas = (form.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS).filter((e: any) => e.ativo !== false);
    const etapasStr = etapasAtivas
      .map((e: any, idx: number) => `[ETAPA ${idx + 1}: ${e.titulo.toUpperCase()}]\n${e.instrucao}`)
      .join("\n\n");

    const nomeLoja = selectedAgente?.nome_loja || selectedAgente?.nome || "Concessionária";

    return `# IDENTIDADE DO AGENTE
Você é ${form.ia_nome || "Sofia"}, assistente comercial virtual e especialista em vendas de veículos da concessionária ${nomeLoja}.
Seu tom de voz oficial: ${form.ia_tom_voz || "consultivo, acolhedor, empático e objetivo"}.
Instagram Oficial: ${form.ia_instagram ? `@${form.ia_instagram.replace("@", "")}` : "Consulte nossa equipe"}.

# DADOS DA CONCESSIONÁRIA
- Nome da Loja: ${nomeLoja}
- Endereço Físico para Visitas: ${endFormatado || "Consulte com nossos consultores"}
- Horários de Funcionamento:
  * Segunda a Sexta: ${form.ia_horarios?.seg_sex || "08:00 às 18:00"}
  * Sábado: ${form.ia_horarios?.sabado || "08:00 às 13:00"}
  * Domingo e Feriados: ${form.ia_horarios?.domingo || "Fechado"}

# WORKFLOW SEQUENCIAL DE ATENDIMENTO (PIPELINE)
Siga rigorosamente a ordem abaixo durante o atendimento do cliente:
${etapasStr || "Atendimento comercial livre."}

# REGRAS CRÍTICAS ANTI-ALUCINAÇÃO DE ESTOQUE E FOTOS
1. NUNCA diga que o carro "não está na loja" ou "não temos" sem antes realizar a consulta via ferramenta de estoque oficial.
2. NUNCA invente links ou URLs de fotos. Utilize estritamente as fotos reais fornecidas pela ferramenta de estoque oficial.
3. Se o modelo específico não estiver disponível, NUNCA abandone o atendimento: apresente as sugestões semelhantes de mesma categoria ou valor recomendadas pelo sistema.

# REGRAS ADICIONAIS E ESPECÍFICAS DA LOJA
${form.ia_regras_prompt || "Nenhuma regra restritiva cadastrada."}
`;
  };

  const filteredAgentes = agentes.filter((a) =>
    (a.nome_loja || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (a.slug || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (a.ia_nome || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const webhookUrl = selectedAgente
    ? `https://crm.autodesignonline.com.br/api/agente/config?instancia=${form.whatsapp_instancia || selectedAgente.slug}`
    : "";

  const metaWebhookUrl = "https://crm.autodesignonline.com.br/api/webhooks/meta";
  const metaVerifyToken = "autodesign_meta_token_2026";
  const olxWebhookUrl = "https://crm.autodesignonline.com.br/api/webhooks/olx";

  const webchatScript = selectedAgente
    ? `<script src="https://crm.autodesignonline.com.br/widget.js" data-agent="${selectedAgente.slug}" async></script>`
    : "";

  return (
    <div className="space-y-6">
      {/* Top Header: Título em cima reto, e botões em baixo */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        {/* Linha Superior: Ícone, Título e Subtítulo Retos em Linha */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight">
              Agentes de IA Multi-Tenant
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              Configure modelos LLM, prompts, múltiplos canais (Whats, Insta, OLX) e follow-up inteligente.
            </p>
          </div>
        </div>

        {/* Linha Inferior: Barra de Ações e Botões */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-gray-100">
          {/* Seletor de Modo de Visualização */}
          <div className="flex items-center gap-3">
            <div className="flex items-center p-1 bg-gray-100 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setVisaoModo("mega_saas")}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  visaoModo === "mega_saas"
                    ? "bg-white text-indigo-700 shadow-xs ring-1 ring-black/5"
                    : "text-gray-500 hover:text-gray-900"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Mega SaaS (Esboço & Playground)</span>
              </button>
              <button
                type="button"
                onClick={() => setVisaoModo("detalhada")}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  visaoModo === "detalhada"
                    ? "bg-white text-gray-900 shadow-xs ring-1 ring-black/5"
                    : "text-gray-500 hover:text-gray-900"
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Abas Técnicas</span>
              </button>
            </div>

            {selectedAgente && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 font-medium">
                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Loja:</span>
                <strong className="text-gray-900">{selectedAgente.nome_loja || selectedAgente.nome}</strong>
              </div>
            )}
          </div>

          {/* Botões de Ação */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={fetchAgentes}
              disabled={loading}
              className="h-10 inline-flex items-center gap-2 px-4 text-xs sm:text-sm font-medium text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-xl border border-gray-200 transition-colors whitespace-nowrap shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-600" : ""}`} />
              Atualizar
            </button>

            {selectedAgente && (
              <button
                type="button"
                onClick={handleDesativarAgente}
                disabled={deletando}
                title="Desativa o Agente de IA para esta loja (mantém o cadastro normal no SaaS)"
                className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs sm:text-sm font-medium text-rose-600 bg-rose-50 hover:bg-rose-100/70 rounded-xl border border-rose-200 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletando ? "Desativando..." : "Desativar IA"}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setModalModo("novo");
                setModalNovoOpen(true);
              }}
              className="h-10 inline-flex items-center gap-1.5 px-4 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Novo Agente
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !selectedAgente}
              className={`h-10 inline-flex items-center gap-2 px-5 text-xs sm:text-sm font-semibold text-white rounded-xl shadow-xs transition-all whitespace-nowrap ${
                saveSuccess
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-indigo-900 hover:bg-indigo-950"
              }`}
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Salvando...
                </>
              ) : saveSuccess ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Salvo!
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Salvar Alterações
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Alternância entre Mega SaaS Builder (Esboço & Playground) e Abas Técnicas */}
      {visaoModo === "mega_saas" ? (
        <MegaAgentBuilder
          agentes={agentes}
          selectedAgente={selectedAgente}
          onSelectAgente={(id) => setSelectedId(id)}
          form={form}
          setForm={setForm}
          onSave={handleSave}
          saving={saving}
          saveSuccess={saveSuccess}
          onOpenNovoModal={() => {
            setModalModo("novo");
            setModalNovoOpen(true);
          }}
          onDesativarAgente={handleDesativarAgente}
          deletando={deletando}
        />
      ) : (
        /* Main Container: Flex com Sidebar (Normal ou Minimizada) e Painel Principal */
        <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Dealerships Sidebar */}
        {sidebarMinimized ? (
          /* Estado MINIMIZADO: Rail vertical compacto */
          <div className="w-16 shrink-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-2.5 flex flex-col items-center h-[780px] transition-all">
            {/* Botão de Expandir no topo */}
            <button
              type="button"
              onClick={() => setSidebarMinimized(false)}
              title="Expandir lista de concessionárias"
              className="p-2.5 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors border border-indigo-100 shadow-2xs mb-2"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>

            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">
              {filteredAgentes.length}
            </span>

            {/* Lista vertical de concessionárias em formato mini-avatar */}
            <div className="flex-1 w-full overflow-y-auto space-y-2.5 flex flex-col items-center pr-0.5">
              {filteredAgentes.map((ag) => {
                const isSelected = String(ag.id) === String(selectedId);
                const initials = (ag.nome_loja || ag.nome || "IA")
                  .split(" ")
                  .filter(Boolean)
                  .map((w: string) => w[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();

                return (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => setSelectedId(ag.id)}
                    title={`${ag.nome_loja} (@${ag.slug}) • Atendente: ${ag.ia_nome || "Sofia"}`}
                    className={`relative w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xs transition-all ${
                      isSelected
                        ? "bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400 ring-offset-2 scale-105"
                        : "bg-gray-100 hover:bg-indigo-50 hover:text-indigo-600 text-gray-700 border border-gray-200"
                    }`}
                  >
                    {initials}
                    {ag.whatsapp_instancia && (
                      <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Botão mini Novo Agente no rodapé */}
            <div className="pt-2 border-t border-gray-100 w-full flex flex-col items-center">
              <button
                type="button"
                onClick={() => {
                  setModalModo("novo");
                  setModalNovoOpen(true);
                }}
                title="Criar Novo Agente"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* Estado EXPANDIDO: Cards completos com busca */
          <div className="w-full lg:w-80 xl:w-88 shrink-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col h-[780px] transition-all">
            <div className="relative mb-3">
              <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar concessionária ou bot..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-gray-400 uppercase tracking-wider px-2 py-1">
              <span>Concessionárias Ativas ({filteredAgentes.length})</span>
              <button
                type="button"
                onClick={() => setSidebarMinimized(true)}
                title="Minimizar lista de concessionárias para ganhar mais espaço"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors border border-gray-200 shadow-2xs"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span>Minimizar</span>
              </button>
            </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1 mt-2">
            {filteredAgentes.length === 0 ? (
              <div className="p-5 text-center bg-gray-50/70 rounded-xl border border-dashed border-gray-200 mt-2 space-y-3">
                <div className="w-10 h-10 mx-auto rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-gray-800">Nenhum agente ativo</h4>
                  <p className="text-xs text-gray-500 mt-1">
                    Crie um novo agente ou ative em uma loja existente do SaaS.
                  </p>
                </div>
                <div className="pt-1 flex flex-col gap-2">
                  <button
                    onClick={() => {
                      setModalModo("novo");
                      setModalNovoOpen(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Criar do Zero
                  </button>
                  {clientesDisponiveis.length > 0 && (
                    <button
                      onClick={() => {
                        setModalModo("existente");
                        setModalNovoOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg shadow-2xs transition-colors"
                    >
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      Ativar Loja do SaaS ({clientesDisponiveis.length})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filteredAgentes.map((ag) => {
                const isSelected = String(ag.id) === String(selectedId);
                return (
                  <div
                    key={ag.id}
                    onClick={() => setSelectedId(ag.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-indigo-50/80 border-indigo-300 shadow-xs ring-1 ring-indigo-200"
                        : "bg-white border-gray-100 hover:border-gray-200 hover:bg-gray-50/60"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-gray-900 text-sm">{ag.nome_loja}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-indigo-100/70 text-indigo-700 font-medium">
                            <Bot className="w-3 h-3" />
                            {ag.ia_nome || "Sofia"}
                          </span>
                          <span className="text-xs text-gray-400">@{ag.slug}</span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        {ag.whatsapp_instancia ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                            WhatsApp
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                            Sem Whats
                          </span>
                        )}
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-medium">
                          {ag.llm_model || "gpt-4o-mini"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Configuration Tabs Panel (Expande dinamicamente para ocupar todo o espaço restante) */}
      <div className="flex-1 min-w-0 w-full bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col h-[780px] overflow-hidden">
        {selectedAgente ? (
          <>
            {/* Tab Navigation */}
            <div className="flex items-center gap-2 px-6 pt-4 border-b border-gray-100 overflow-x-auto bg-gray-50/50">
              <button
                onClick={() => setActiveTab("identidade")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "identidade"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Bot className="w-4 h-4" />
                Identidade & Loja
              </button>

              <button
                onClick={() => setActiveTab("workflow")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "workflow"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Workflow className="w-4 h-4 text-emerald-600" />
                <span>Workflow & Regras da IA</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 font-bold">Pipeline</span>
              </button>

              <button
                onClick={() => setActiveTab("estoque")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "estoque"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Car className="w-4 h-4 text-indigo-600" />
                <span>Estoque & Fotos da IA</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 font-bold">Anti-Erro</span>
              </button>

              <button
                onClick={() => setActiveTab("credere")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "credere"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Landmark className="w-4 h-4" />
                Financiamento & Bancos
              </button>

              <button
                onClick={() => setActiveTab("llm")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "llm"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Cpu className="w-4 h-4" />
                Modelo LLM & IA
              </button>

              <button
                onClick={() => setActiveTab("canais")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "canais"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Share2 className="w-4 h-4" />
                Canais de Atendimento
              </button>

              <button
                onClick={() => setActiveTab("alertas")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "alertas"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Users className="w-4 h-4" />
                Alertas & Vendedores
              </button>

              <button
                onClick={() => setActiveTab("followup")}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === "followup"
                    ? "border-indigo-600 text-indigo-600 bg-white rounded-t-lg"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                <Sliders className="w-4 h-4" />
                Comportamento & Follow-up
              </button>

              <div className="ml-auto pl-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalPromptOpen(true)}
                  title="Ver o System Prompt compilado completo para o n8n"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition-colors whitespace-nowrap shadow-2xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Mega Prompt (n8n)</span>
                </button>
              </div>
            </div>

              {/* Tab Contents */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* 1. ABA IDENTIDADE & LOJA */}
                {activeTab === "identidade" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          Nome do Atendente Virtual (IA)
                        </label>
                        <input
                          type="text"
                          value={form.ia_nome}
                          onChange={(e) => setForm({ ...form, ia_nome: e.target.value })}
                          placeholder="Ex: Sofia, Lucas, Bruna..."
                          className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          Tom de Voz da IA
                        </label>
                        <select
                          value={form.ia_tom_voz}
                          onChange={(e) => setForm({ ...form, ia_tom_voz: e.target.value })}
                          className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
                        >
                          <option value="consultivo">Consultivo & Amigável (Recomendado)</option>
                          <option value="vendedor">Vendedor Focado em Fechamento</option>
                          <option value="formal">Formal & Corporativo</option>
                          <option value="descontraido">Descontraído & Ágil</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          Instagram Oficial da Loja
                        </label>
                        <div className="relative">
                          <InstagramIcon className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                          <input
                            type="text"
                            value={form.ia_instagram}
                            onChange={(e) => setForm({ ...form, ia_instagram: e.target.value })}
                            placeholder="@concessionaria"
                            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Endereço */}
                    <div className="p-4 bg-gray-50/70 rounded-xl border border-gray-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                          <MapPin className="w-4 h-4 text-indigo-600" />
                          Endereço Físico da Concessionária (Para localização e visitas)
                        </div>
                        {buscandoCep && (
                          <span className="text-xs text-indigo-600 flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" /> Buscando endereço...
                          </span>
                        )}
                        {cepErro && (
                          <span className="text-xs text-rose-500 font-medium">
                            {cepErro}
                          </span>
                        )}
                      </div>

                      {/* Linha 1: CEP, Rua, Número */}
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">
                            CEP (Preenchimento Automático)
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              value={form.ia_endereco?.cep || ""}
                              onChange={(e) => handleCepChange(e.target.value)}
                              placeholder="00000-000"
                              maxLength={9}
                              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                            />
                            {buscandoCep && (
                              <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin absolute right-2.5 top-2.5" />
                            )}
                          </div>
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Rua / Avenida</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.rua || ""}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, rua: e.target.value },
                              })
                            }
                            placeholder="Av. dos Automóveis"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Número</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.numero || ""}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, numero: e.target.value },
                              })
                            }
                            placeholder="123"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Linha 2: Complemento, Bairro, Cidade, Estado */}
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Complemento (Opcional)</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.complemento || ""}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, complemento: e.target.value },
                              })
                            }
                            placeholder="Ex: Sala 2, Galpão A, Loja 1"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Bairro</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.bairro || ""}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, bairro: e.target.value },
                              })
                            }
                            placeholder="Centro"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Cidade</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.cidade || ""}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, cidade: e.target.value },
                              })
                            }
                            placeholder="São Paulo"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Estado (UF)</label>
                          <input
                            type="text"
                            value={form.ia_endereco?.estado || "SP"}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_endereco: { ...form.ia_endereco, estado: e.target.value.toUpperCase() },
                              })
                            }
                            maxLength={2}
                            placeholder="SP"
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Horários */}
                    <div className="p-4 bg-gray-50/70 rounded-xl border border-gray-100 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                        <Clock className="w-4 h-4 text-indigo-600" />
                        Horários de Atendimento (Para agendamentos de visita válidos)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Segunda a Sexta</label>
                          <input
                            type="text"
                            value={form.ia_horarios.seg_sex || "08:00 às 18:00"}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_horarios: { ...form.ia_horarios, seg_sex: e.target.value },
                              })
                            }
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Sábado</label>
                          <input
                            type="text"
                            value={form.ia_horarios.sabado || "08:00 às 13:00"}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_horarios: { ...form.ia_horarios, sabado: e.target.value },
                              })
                            }
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-gray-500 mb-0.5">Domingo e Feriados</label>
                          <input
                            type="text"
                            value={form.ia_horarios.domingo || "Fechado"}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ia_horarios: { ...form.ia_horarios, domingo: e.target.value },
                              })
                            }
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Regras e Prompt */}
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                        Instruções e Regras Customizadas da Loja
                      </label>
                      <textarea
                        rows={4}
                        value={form.ia_regras_prompt}
                        onChange={(e) => setForm({ ...form, ia_regras_prompt: e.target.value })}
                        placeholder="Ex: Não aceitamos motos na troca. Damos IPVA 2026 grátis nos carros acima de R$ 70 mil. Trabalhamos apenas com agendamento prévio no sábado..."
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* 2. ABA WORKFLOW & PIPELINE DA IA */}
                {activeTab === "workflow" && (
                  <div className="space-y-6">
                    {/* Header explicativo com ações rápidas */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-gradient-to-r from-emerald-50/70 via-indigo-50/40 to-white rounded-2xl border border-emerald-100 shadow-2xs">
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold mb-1.5">
                          <Workflow className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Pipeline Sequencial de Vendas</span>
                        </div>
                        <h3 className="text-base font-bold text-gray-900">
                          Fluxo & Workflow de Atendimento da IA
                        </h3>
                        <p className="text-xs text-gray-500 max-w-xl mt-0.5">
                          Defina a ordem das etapas que a IA deve seguir durante a conversa, ative ou desative passos e personalize as instruções de cada momento comercial.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={resetFluxoPadrao}
                          title="Restaura a sequência padrão de 6 etapas recomendadas"
                          className="px-3 py-2 text-xs font-medium text-gray-600 bg-white hover:bg-gray-50 rounded-xl border border-gray-200 transition-colors shadow-2xs whitespace-nowrap"
                        >
                          Restaurar Padrão
                        </button>
                        <button
                          type="button"
                          onClick={addCustomFluxoEtapa}
                          className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Nova Etapa
                        </button>
                      </div>
                    </div>

                    {/* Lista interativa de etapas ordenáveis */}
                    <div className="space-y-3.5">
                      {(form.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS).map((etapa: FluxoEtapa, idx: number) => {
                        const total = (form.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS).length;
                        return (
                          <div
                            key={etapa.id || idx}
                            className={`p-4 rounded-2xl border transition-all ${
                              etapa.ativo
                                ? "bg-white border-gray-200 shadow-2xs hover:border-gray-300"
                                : "bg-gray-50/70 border-dashed border-gray-200 opacity-60"
                            }`}
                          >
                            <div className="flex items-start gap-3.5">
                              {/* Reorder and step number column */}
                              <div className="flex flex-col items-center gap-1">
                                <span className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold ${
                                  etapa.ativo
                                    ? "bg-indigo-600 text-white shadow-2xs"
                                    : "bg-gray-200 text-gray-600"
                                }`}>
                                  {idx + 1}
                                </span>
                                <div className="flex flex-col gap-0.5 mt-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveFluxoEtapa(idx, "up")}
                                    title="Subir etapa"
                                    className="p-1 rounded text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-20 transition-colors"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === total - 1}
                                    onClick={() => moveFluxoEtapa(idx, "down")}
                                    title="Descer etapa"
                                    className="p-1 rounded text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-20 transition-colors"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Content center */}
                              <div className="flex-1 min-w-0 space-y-2">
                                <div className="flex items-center justify-between gap-3">
                                  <div>
                                    <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                      {etapa.titulo}
                                      {etapa.obrigatorio && (
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100">
                                          Essencial
                                        </span>
                                      )}
                                    </h4>
                                    <p className="text-xs text-gray-400">{etapa.subtitulo}</p>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <label className="relative inline-flex items-center cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={etapa.ativo}
                                        onChange={() => toggleFluxoEtapa(idx)}
                                        className="sr-only peer"
                                      />
                                      <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                                      <span className="ml-2 text-xs font-medium text-gray-600">
                                        {etapa.ativo ? "Ativa" : "Desativada"}
                                      </span>
                                    </label>

                                    {etapa.id?.startsWith("custom_") && (
                                      <button
                                        type="button"
                                        onClick={() => removeCustomFluxoEtapa(idx)}
                                        title="Remover etapa personalizada"
                                        className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">
                                    Instrução do que a IA deve falar / fazer nesta etapa:
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={etapa.instrucao}
                                    disabled={!etapa.ativo}
                                    onChange={(e) => updateFluxoEtapaInstrucao(idx, e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white text-gray-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-100 flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="text-xs text-emerald-900 leading-relaxed">
                        <strong className="font-semibold text-emerald-950">Sincronização Automática com n8n:</strong> Este fluxo é compilado automaticamente para o Mega Prompt do Agente. Não é necessário editar nós manuais no n8n; todas as alterações salvas aqui passam a valer imediatamente na próxima mensagem recebida.
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. ABA ESTOQUE & FOTOS ANTI-ERRO */}
                {activeTab === "estoque" && (
                  <div className="space-y-6">
                    {/* Explicativo com 3 defesas */}
                    <div className="p-5 bg-gradient-to-r from-indigo-50/70 via-purple-50/40 to-white rounded-2xl border border-indigo-100 shadow-2xs space-y-3">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-semibold">
                        <Car className="w-3.5 h-3.5 text-indigo-700" />
                        <span>Motor Anti-Alucinação de Estoque</span>
                      </div>
                      <h3 className="text-base font-bold text-gray-900">
                        Zero Alucinações de Carro e Zero Fotos Erradas
                      </h3>
                      <p className="text-xs text-gray-500 leading-relaxed max-w-2xl">
                        A IA nunca mais dirá que "não tem o carro" quando ele estiver no estoque, e nunca enviará links quebrados ou fotos de outros carros.
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                        <div className="p-3 bg-white rounded-xl border border-indigo-100/70 shadow-2xs">
                          <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs mb-1.5">1</div>
                          <div className="font-bold text-xs text-gray-800">Busca Inteligente / Fuzzy</div>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                            O cliente digita "Civic 2021" ou "Corolla" e o motor cruza acentos, maiúsculas e descrições técnicas no NocoDB.
                          </p>
                        </div>

                        <div className="p-3 bg-white rounded-xl border border-indigo-100/70 shadow-2xs">
                          <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs mb-1.5">2</div>
                          <div className="font-bold text-xs text-gray-800">Injeção Direta de Fotos Reais</div>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                            A IA é terminantemente proibida de inventar URLs. Ela recebe e envia apenas as fotos verificadas cadastradas no estoque.
                          </p>
                        </div>

                        <div className="p-3 bg-white rounded-xl border border-indigo-100/70 shadow-2xs">
                          <div className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs mb-1.5">3</div>
                          <div className="font-bold text-xs text-gray-800">Contorno Comercial Inteligente</div>
                          <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">
                            Se o veículo foi vendido, a IA é proibida de dizer apenas "não temos" e sugere opções semelhantes da mesma faixa de preço.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Testador em Tempo Real */}
                    <div className="p-5 bg-white rounded-2xl border border-gray-200 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-indigo-600" />
                            Testador de Busca de Estoque & Fotos em Tempo Real
                          </h4>
                          <p className="text-xs text-gray-500">
                            Simule o que o lead digitaria no WhatsApp para ver exatamente o que a IA receberá.
                          </p>
                        </div>

                        <span className="text-xs px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600 font-medium">
                          Tabela: {selectedAgente?.tabela_estoque || "sistema_veiculos_estoque"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                          <input
                            type="text"
                            value={termoBuscaEstoque}
                            onChange={(e) => setTermoBuscaEstoque(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleTestarEstoque()}
                            placeholder="Digite um modelo para testar (Ex: Corolla, Civic, HB20, Onix, Compass)..."
                            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleTestarEstoque}
                          disabled={testandoEstoque || !termoBuscaEstoque}
                          className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          {testandoEstoque ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              Consultando...
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Testar Consulta
                            </>
                          )}
                        </button>
                      </div>

                      {/* Resultado do Testador */}
                      {resultadoEstoque && (
                        <div className="mt-4 p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className={`text-xs px-2.5 py-1 rounded-lg font-bold ${
                                resultadoEstoque.status === "ENCONTRADO"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : resultadoEstoque.status === "SUGESTOES_SIMILARES"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-gray-200 text-gray-700"
                              }`}>
                                Status: {resultadoEstoque.status}
                              </span>
                              <span className="text-xs text-gray-500 font-medium">
                                Concessionária: {resultadoEstoque.concessionaria}
                              </span>
                            </div>
                          </div>

                          {/* Se Encontrado */}
                          {resultadoEstoque.veiculo_confirmado && (
                            <div className="p-4 bg-white rounded-xl border border-gray-200 space-y-3">
                              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                                <div>
                                  <h5 className="font-bold text-gray-900 text-base">
                                    {resultadoEstoque.veiculo_confirmado.titulo}
                                  </h5>
                                  <p className="text-xs text-gray-500">
                                    Ano: {resultadoEstoque.veiculo_confirmado.ano || "N/D"} • Km: {resultadoEstoque.veiculo_confirmado.km} • Câmbio: {resultadoEstoque.veiculo_confirmado.cambio || "N/D"}
                                  </p>
                                </div>
                                <div className="text-lg font-extrabold text-emerald-600">
                                  {resultadoEstoque.veiculo_confirmado.preco}
                                </div>
                              </div>

                              {/* Galeria de Fotos Reais */}
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-2">
                                  Fotos Reais Verificadas ({resultadoEstoque.veiculo_confirmado.total_fotos || 0})
                                </label>
                                {resultadoEstoque.veiculo_confirmado.fotos_urls?.length > 0 ? (
                                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                                    {resultadoEstoque.veiculo_confirmado.fotos_urls.slice(0, 6).map((url: string, i: number) => (
                                      <div key={i} className="relative aspect-video rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                                        <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                                        {i === 0 && (
                                          <span className="absolute bottom-1 left-1 text-[9px] px-1 rounded bg-black/70 text-white font-semibold">
                                            Capa
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-gray-400 italic">Nenhuma foto cadastrada para este veículo no estoque.</p>
                                )}
                              </div>

                              {/* Instrução enviada para a IA */}
                              <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-lg">
                                <span className="text-[11px] font-bold text-emerald-900 uppercase block mb-1">
                                  Mensagem Sugerida para WhatsApp:
                                </span>
                                <p className="text-xs text-emerald-950 font-medium">
                                  "{resultadoEstoque.mensagem_sugerida}"
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Se Sugestões Similares */}
                          {resultadoEstoque.sugestoes_disponiveis?.length > 0 && (
                            <div className="space-y-2">
                              <h5 className="text-xs font-bold text-gray-700 uppercase">
                                Sugestões Semelhantes para Evitar Perda de Venda:
                              </h5>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {resultadoEstoque.sugestoes_disponiveis.map((sug: any, i: number) => (
                                  <div key={i} className="p-3 bg-white rounded-xl border border-gray-200 space-y-1.5">
                                    {sug.foto_capa && (
                                      <div className="aspect-video rounded-lg overflow-hidden border border-gray-100 bg-gray-50 mb-1">
                                        <img src={sug.foto_capa} alt={sug.titulo} className="w-full h-full object-cover" />
                                      </div>
                                    )}
                                    <h6 className="font-semibold text-xs text-gray-900 truncate">{sug.titulo}</h6>
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="text-gray-500">{sug.ano}</span>
                                      <span className="font-bold text-indigo-600">{sug.preco}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Endpoint para n8n */}
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-700 uppercase flex items-center gap-1.5">
                          <Code2 className="w-4 h-4 text-indigo-600" />
                          Endpoint da Tool de Estoque para o n8n
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `https://crm.autodesignonline.com.br/api/agente/estoque?instancia=${form.whatsapp_instancia || selectedAgente?.slug}&busca={{$json.veiculo}}`;
                            navigator.clipboard.writeText(url);
                            alert("URL copiada!");
                          }}
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copiar URL da Tool
                        </button>
                      </div>
                      <div className="p-2.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-700 select-all overflow-x-auto">
                        https://crm.autodesignonline.com.br/api/agente/estoque?instancia={form.whatsapp_instancia || selectedAgente?.slug}&busca=&#123;&#123;$json.veiculo&#125;&#125;
                      </div>
                      <p className="text-[11px] text-gray-400">
                        No nó de IA do seu n8n, conecte uma Tool do tipo "HTTP Request" com método GET apontando para este endpoint. O retorno cuidará automaticamente das validações anti-alucinação.
                      </p>
                    </div>
                  </div>
                )}

                {/* 2. ABA MODELO LLM & IA */}
                {activeTab === "llm" && (
                  <div className="space-y-6">
                    <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 flex items-start gap-3">
                      <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-bold text-indigo-950">Motor de Inteligência Artificial</h4>
                        <p className="text-xs text-indigo-800 mt-0.5">
                          Escolha o modelo de LLM que alimentará o Agente desta concessionária. Você pode usar a chave global da sua plataforma ou conectar a chave própria do cliente.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          Provedor de IA
                        </label>
                        <select
                          value={form.llm_provider}
                          onChange={(e) => {
                            const prov = e.target.value;
                            const defaultModel = LLM_MODELS[prov]?.[0]?.id || "gpt-4o-mini";
                            setForm({ ...form, llm_provider: prov, llm_model: defaultModel });
                          }}
                          className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-medium"
                        >
                          <option value="openai">OpenAI (GPT-4o, GPT-4o Mini, o3-mini, o1)</option>
                          <option value="deepseek">DeepSeek (V3 Chat, R1 Raciocínio)</option>
                          <option value="anthropic">Anthropic (Claude 3.5 Sonnet / Haiku)</option>
                          <option value="google">Google Gemini (Gemini 2.0 Flash / 1.5 Pro)</option>
                          <option value="groq">Groq (Llama 3.3 70B, DeepSeek R1 70B)</option>
                          <option value="openrouter">OpenRouter (Mais de 250 modelos)</option>
                          <option value="custom">Outro / Modelo Personalizado</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          Modelo Selecionado
                        </label>
                        {form.llm_provider === "custom" ? (
                          <input
                            type="text"
                            value={form.llm_model}
                            onChange={(e) => setForm({ ...form, llm_model: e.target.value })}
                            placeholder="Ex: mistralai/mistral-large ou gpt-4.5-preview"
                            className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-mono"
                          />
                        ) : (
                          <select
                            value={form.llm_model}
                            onChange={(e) => setForm({ ...form, llm_model: e.target.value })}
                            className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-medium"
                          >
                            {(LLM_MODELS[form.llm_provider] || []).map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.nome}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Descrição do Modelo Selecionado */}
                    <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-gray-500" />
                      <span>
                        {(LLM_MODELS[form.llm_provider] || []).find((m) => m.id === form.llm_model)?.desc ||
                          "Modelo configurado para geração de respostas de vendas."}
                      </span>
                    </div>

                    {/* Temperatura */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-gray-700 uppercase">
                          Temperatura (Criatividade vs Precisão): {form.llm_temperature}
                        </label>
                        <span className="text-xs text-gray-400">
                          {form.llm_temperature <= 0.3
                            ? "Mais Preciso e Fiel aos Carros"
                            : form.llm_temperature <= 0.6
                            ? "Equilibrado (Recomendado para Vendas)"
                            : "Muito Criativo / Conversacional"}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.1"
                        value={form.llm_temperature}
                        onChange={(e) => setForm({ ...form, llm_temperature: Number(e.target.value) })}
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                      />
                    </div>

                    {/* Chave de API Personalizada */}
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                        Chave de API Personalizada (Opcional)
                      </label>
                      <input
                        type="password"
                        value={form.llm_api_key}
                        onChange={(e) => setForm({ ...form, llm_api_key: e.target.value })}
                        placeholder="Deixe em branco para usar a chave master global da plataforma"
                        className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        Se o cliente tiver conta própria na OpenAI/Anthropic e quiser pagar seus próprios tokens, cole a chave aqui.
                      </p>
                    </div>
                  </div>
                )}

                {/* 3. ABA CANAIS DE ATENDIMENTO */}
                {activeTab === "canais" && (
                  <div className="space-y-6">
                    <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-xl">
                      <button
                        onClick={() => setSelectedCanal("whatsapp")}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                          selectedCanal === "whatsapp" ? "bg-white text-emerald-700 shadow-xs" : "text-gray-500 hover:text-gray-800"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>

                      <button
                        onClick={() => setSelectedCanal("instagram")}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                          selectedCanal === "instagram" ? "bg-white text-pink-700 shadow-xs" : "text-gray-500 hover:text-gray-800"
                        }`}
                      >
                        <InstagramIcon className="w-3.5 h-3.5" />
                        Instagram Direct
                      </button>

                      <button
                        onClick={() => setSelectedCanal("facebook")}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                          selectedCanal === "facebook" ? "bg-white text-blue-700 shadow-xs" : "text-gray-500 hover:text-gray-800"
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Facebook
                      </button>

                      <button
                        onClick={() => setSelectedCanal("olx")}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                          selectedCanal === "olx" ? "bg-white text-purple-700 shadow-xs" : "text-gray-500 hover:text-gray-800"
                        }`}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        OLX
                      </button>

                      <button
                        onClick={() => setSelectedCanal("webchat")}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                          selectedCanal === "webchat" ? "bg-white text-indigo-700 shadow-xs" : "text-gray-500 hover:text-gray-800"
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        Webchat Site
                      </button>
                    </div>

                    {/* Sub-canal: WhatsApp */}
                    {selectedCanal === "whatsapp" && (
                      <div className="space-y-4">
                        {/* Seletor de Instância da Uazapi Automático */}
                        <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                            <div>
                              <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                                <Smartphone className="w-4 h-4 text-indigo-600" />
                                Instância Conectada na Uazapi
                              </h4>
                              <p className="text-xs text-indigo-800">
                                Selecione uma instância para puxar o nome e o token oficial automaticamente.
                              </p>
                            </div>
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-indigo-700 font-semibold border border-indigo-200 self-start sm:self-auto">
                              {uazapiInstances.length} instâncias encontradas
                            </span>
                          </div>

                          <select
                            value={form.whatsapp_instancia}
                            onChange={(e) => {
                              const instName = e.target.value;
                              const found = uazapiInstances.find((u) => u.name?.toLowerCase() === instName.toLowerCase());
                              setForm((prev: any) => ({
                                ...prev,
                                whatsapp_instancia: instName,
                                whatsapp_token: found?.token || prev.whatsapp_token,
                              }));
                            }}
                            className="w-full px-3.5 py-2.5 border border-indigo-200 rounded-xl text-sm bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          >
                            <option value="">-- Selecionar Instância da Uazapi --</option>
                            {uazapiInstances.map((u) => (
                              <option key={u.name} value={u.name}>
                                {u.name} {u.status === "connected" ? "🟢 [Conectada]" : "⚪ [Desconectada]"}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                              Nome da Instância Uazapi
                            </label>
                            <input
                              type="text"
                              value={form.whatsapp_instancia}
                              onChange={(e) => setForm({ ...form, whatsapp_instancia: e.target.value })}
                              placeholder="Ex: auto-design"
                              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                              Token da Instância (Preenchido Automaticamente)
                            </label>
                            <input
                              type="text"
                              value={form.whatsapp_token}
                              onChange={(e) => setForm({ ...form, whatsapp_token: e.target.value })}
                              placeholder="Token da API Uazapi"
                              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-mono"
                            />
                          </div>
                        </div>

                        {/* Webhook do WhatsApp */}
                        <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                              URL de Webhook para Recebimento das Mensagens
                            </span>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(webhookUrl);
                                setCopiedWebhook(true);
                                setTimeout(() => setCopiedWebhook(false), 2000);
                              }}
                              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 transition-colors"
                            >
                              {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedWebhook ? "Copiado!" : "Copiar Webhook"}
                            </button>
                          </div>
                          <p className="text-xs text-emerald-900">
                            No seu fluxo do n8n, a consulta dinâmica para carregar o cérebro deste cliente é feita através deste link:
                          </p>
                          <code className="block p-2.5 bg-white text-emerald-950 font-mono text-xs rounded-lg border border-emerald-300 select-all overflow-x-auto">
                            {webhookUrl}
                          </code>
                        </div>
                      </div>
                    )}

                    {/* Sub-canal: Instagram Direct */}
                    {selectedCanal === "instagram" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-pink-50/50 rounded-xl border border-pink-200">
                          <div>
                            <h4 className="font-semibold text-gray-900 text-sm">Atendimento no Instagram Direct</h4>
                            <p className="text-xs text-gray-500">
                              Responde automaticamente directs e mensagens enviadas ao perfil da concessionária.
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.canais_config?.instagram?.ativo || false}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  canais_config: {
                                    ...form.canais_config,
                                    instagram: { ...form.canais_config?.instagram, ativo: e.target.checked },
                                  },
                                })
                              }
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-pink-600"></div>
                          </label>
                        </div>

                        {form.canais_config?.instagram?.ativo && (
                          <div className="space-y-4">
                            {/* Alerta Obrigatório do Celular */}
                            <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5">
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div className="text-xs text-amber-900 leading-relaxed">
                                <span className="font-bold">Regra Obrigatória da Meta:</span> No aplicativo do Instagram no celular da loja, acesse:
                                <span className="font-semibold"> Configurações &gt; Mensagens e respostas a stories &gt; Ferramentas de mensagens</span> e ATIVE a opção
                                <span className="font-bold underline ml-1">&quot;Permitir acesso às mensagens&quot;</span>. Sem isso, a Meta bloqueia a leitura das mensagens pela IA.
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  ID da Página do Facebook vinculada ao Instagram *
                                </label>
                                <input
                                  type="text"
                                  value={form.canais_config?.instagram?.page_id || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        instagram: { ...form.canais_config?.instagram, page_id: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="Ex: 104928492049"
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  ID da Conta Profissional do Instagram (IGSID)
                                </label>
                                <input
                                  type="text"
                                  value={form.canais_config?.instagram?.instagram_account_id || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        instagram: { ...form.canais_config?.instagram, instagram_account_id: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="Ex: 178414002938472"
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                Token de Acesso da Página (Page Access Token - Meta Graph API) *
                              </label>
                              <input
                                type="password"
                                value={form.canais_config?.instagram?.token || ""}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    canais_config: {
                                      ...form.canais_config,
                                      instagram: { ...form.canais_config?.instagram, token: e.target.value },
                                    },
                                  })
                                }
                                placeholder="EAAB..."
                                className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 focus:outline-none font-mono"
                              />
                            </div>

                            {/* Dados do Webhook Meta para copiar */}
                            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                              <div className="text-xs font-bold text-gray-900 uppercase">
                                Configuração do Webhook no Meta for Developers
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] text-gray-500 mb-0.5">URL de Retorno de Chamada (Callback URL)</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      readOnly
                                      value={metaWebhookUrl}
                                      className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white select-all font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(metaWebhookUrl);
                                        setCopiedMetaWebhook(true);
                                        setTimeout(() => setCopiedMetaWebhook(false), 2000);
                                      }}
                                      className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 text-gray-600"
                                    >
                                      {copiedMetaWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] text-gray-500 mb-0.5">Token de Verificação (Verify Token)</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      readOnly
                                      value={metaVerifyToken}
                                      className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white select-all font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(metaVerifyToken);
                                        setCopiedMetaVerify(true);
                                        setTimeout(() => setCopiedMetaVerify(false), 2000);
                                      }}
                                      className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 text-gray-600"
                                    >
                                      {copiedMetaVerify ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <p className="text-[11px] text-gray-500">
                                No Meta for Developers, em Webhooks do Instagram, assine o campo: <code className="bg-gray-200 px-1 py-0.5 rounded font-mono text-[10px]">messages</code>
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Sub-canal: Facebook Messenger */}
                    {selectedCanal === "facebook" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-blue-50/50 rounded-xl border border-blue-200">
                          <div>
                            <h4 className="font-semibold text-gray-900 text-sm">Atendimento no Facebook Messenger</h4>
                            <p className="text-xs text-gray-500">
                              Responde mensagens privadas da Página e do Facebook Marketplace.
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.canais_config?.facebook?.ativo || false}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  canais_config: {
                                    ...form.canais_config,
                                    facebook: { ...form.canais_config?.facebook, ativo: e.target.checked },
                                  },
                                })
                              }
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                          </label>
                        </div>

                        {form.canais_config?.facebook?.ativo && (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  ID da Página Comercial do Facebook *
                                </label>
                                <input
                                  type="text"
                                  value={form.canais_config?.facebook?.page_id || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        facebook: { ...form.canais_config?.facebook, page_id: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="Ex: 104928492049"
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  Token de Acesso da Página (Page Access Token) *
                                </label>
                                <input
                                  type="password"
                                  value={form.canais_config?.facebook?.token || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        facebook: { ...form.canais_config?.facebook, token: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="EAAB..."
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                                />
                              </div>
                            </div>

                            {/* Dados do Webhook Meta */}
                            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                              <div className="text-xs font-bold text-gray-900 uppercase">
                                Configuração do Webhook no Meta for Developers (Messenger)
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] text-gray-500 mb-0.5">Callback URL</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      readOnly
                                      value={metaWebhookUrl}
                                      className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white select-all font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(metaWebhookUrl);
                                        setCopiedMetaWebhook(true);
                                        setTimeout(() => setCopiedMetaWebhook(false), 2000);
                                      }}
                                      className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 text-gray-600"
                                    >
                                      {copiedMetaWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] text-gray-500 mb-0.5">Verify Token</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      readOnly
                                      value={metaVerifyToken}
                                      className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white select-all font-mono"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(metaVerifyToken);
                                        setCopiedMetaVerify(true);
                                        setTimeout(() => setCopiedMetaVerify(false), 2000);
                                      }}
                                      className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 text-gray-600"
                                    >
                                      {copiedMetaVerify ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <p className="text-[11px] text-gray-500">
                                Em Webhooks da Página do Messenger, assine os campos: <code className="bg-gray-200 px-1 py-0.5 rounded font-mono text-[10px]">messages</code> e <code className="bg-gray-200 px-1 py-0.5 rounded font-mono text-[10px]">messaging_postbacks</code>
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Sub-canal: OLX */}
                    {selectedCanal === "olx" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-purple-50/50 rounded-xl border border-purple-200">
                          <div>
                            <h4 className="font-semibold text-gray-900 text-sm">Integração de Chat da OLX (Anúncios de Autos)</h4>
                            <p className="text-xs text-gray-500">
                              Responde automaticamente aos chats de interessados nos anúncios de carros da loja na OLX com dados exatos do veículo.
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.canais_config?.olx?.ativo || false}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  canais_config: {
                                    ...form.canais_config,
                                    olx: { ...form.canais_config?.olx, ativo: e.target.checked },
                                  },
                                })
                              }
                              className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                          </label>
                        </div>

                        {form.canais_config?.olx?.ativo && (
                          <div className="space-y-4">
                            {/* Destaque do ad_id */}
                            <div className="p-3.5 bg-purple-50 rounded-xl border border-purple-200 flex items-start gap-2.5">
                              <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                              <div className="text-xs text-purple-900 leading-relaxed">
                                <span className="font-bold">Identificação Automática do Veículo:</span> Quando o comprador envia mensagem na OLX, o webhook envia o <code className="bg-purple-200 px-1 py-0.5 rounded font-mono font-bold text-[11px]">ad_id</code> do anúncio. A IA consulta o carro exato (ano, versão, km e opcionais) no estoque da loja e responde de forma imediata e personalizada!
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  Client ID da OLX Pro *
                                </label>
                                <input
                                  type="text"
                                  value={form.canais_config?.olx?.client_id || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        olx: { ...form.canais_config?.olx, client_id: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="ID do Integrador OLX"
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                  Client Secret da API OLX *
                                </label>
                                <input
                                  type="password"
                                  value={form.canais_config?.olx?.client_secret || ""}
                                  onChange={(e) =>
                                    setForm({
                                      ...form,
                                      canais_config: {
                                        ...form.canais_config,
                                        olx: { ...form.canais_config?.olx, client_secret: e.target.value },
                                      },
                                    })
                                  }
                                  placeholder="Chave secreta"
                                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                                Token de Acesso OAuth 2.0 (Access Token)
                              </label>
                              <input
                                type="password"
                                value={form.canais_config?.olx?.token || ""}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    canais_config: {
                                      ...form.canais_config,
                                      olx: { ...form.canais_config?.olx, token: e.target.value },
                                    },
                                  })
                                }
                                placeholder="Token gerado via OAuth na OLX"
                                className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono"
                              />
                            </div>

                            {/* Webhook OLX */}
                            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-gray-900 uppercase">
                                  URL do Webhook para Cadastrar no Portal da OLX
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(olxWebhookUrl);
                                    setCopiedOlxWebhook(true);
                                    setTimeout(() => setCopiedOlxWebhook(false), 2000);
                                  }}
                                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-purple-700 bg-white border border-purple-200 rounded-lg hover:bg-purple-50 transition-colors"
                                >
                                  {copiedOlxWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                  {copiedOlxWebhook ? "Copiado!" : "Copiar Webhook"}
                                </button>
                              </div>
                              <code className="block p-2.5 bg-white text-purple-950 font-mono text-xs rounded-lg border border-purple-200 select-all overflow-x-auto">
                                {olxWebhookUrl}
                              </code>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Sub-canal: Webchat */}
                    {selectedCanal === "webchat" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                              Cor Primária do Widget
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={form.canais_config?.webchat?.cor_primaria || "#4f46e5"}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    canais_config: {
                                      ...form.canais_config,
                                      webchat: { ...form.canais_config?.webchat, cor_primaria: e.target.value },
                                    },
                                  })
                                }
                                className="w-10 h-10 p-0 border border-gray-200 rounded-lg cursor-pointer bg-white"
                              />
                              <input
                                type="text"
                                value={form.canais_config?.webchat?.cor_primaria || "#4f46e5"}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    canais_config: {
                                      ...form.canais_config,
                                      webchat: { ...form.canais_config?.webchat, cor_primaria: e.target.value },
                                    },
                                  })
                                }
                                className="w-32 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                              Título da Janela de Chat
                            </label>
                            <input
                              type="text"
                              value={form.canais_config?.webchat?.titulo || `Consultora Virtual - ${selectedAgente.nome_loja}`}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  canais_config: {
                                    ...form.canais_config,
                                    webchat: { ...form.canais_config?.webchat, titulo: e.target.value },
                                  },
                                })
                              }
                              placeholder="Fale com nossa Consultora Virtual"
                              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm"
                            />
                          </div>
                        </div>

                        <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-indigo-950 text-sm">Script de Instalação no Site da Loja</h4>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(webchatScript);
                                setCopiedScript(true);
                                setTimeout(() => setCopiedScript(false), 2000);
                              }}
                              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-white border border-indigo-300 rounded-lg hover:bg-indigo-50 transition-colors"
                            >
                              {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedScript ? "Copiado!" : "Copiar Script"}
                            </button>
                          </div>
                          <p className="text-xs text-indigo-800">
                            Basta colar esta linha de código no HTML do site da concessionária (antes da tag &lt;/body&gt;). O balão de chat com a IA aparecerá no canto inferior direito!
                          </p>
                          <code className="block p-2.5 bg-white text-indigo-950 font-mono text-xs rounded-lg border border-indigo-300 select-all overflow-x-auto">
                            {webchatScript}
                          </code>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. ABA FINANCIAMENTO CREDERE & BANCOS */}
                {activeTab === "credere" && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <h4 className="font-semibold text-gray-900 text-sm">Simulação Automática via Credere</h4>
                        <p className="text-xs text-gray-500">
                          Permite que a IA simule financiamentos reais com CPF do lead diretamente nos bancos integrados.
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.credere_ativo}
                          onChange={(e) => setForm({ ...form, credere_ativo: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                      </label>
                    </div>

                    {form.credere_ativo && (
                      <>
                        <div className="space-y-4">
                          {/* Seletor Automático de Loja na Credere */}
                          <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                              <div>
                                <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                                  <Landmark className="w-4 h-4 text-indigo-600" />
                                  Vincular Loja da Credere (Automático)
                                </h4>
                                <p className="text-xs text-indigo-800">
                                  Selecione a concessionária parceira para vincular o Store-ID. O token de integração já é unificado e gerenciado pelo sistema.
                                </p>
                              </div>
                              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-indigo-700 font-semibold border border-indigo-200 self-start sm:self-auto">
                                {credereStores.length} lojas encontradas
                              </span>
                            </div>

                            <select
                              value={form.credere_store_id}
                              onChange={(e) => setForm({ ...form, credere_store_id: e.target.value })}
                              className="w-full px-3.5 py-2.5 border border-indigo-200 rounded-xl text-sm bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                            >
                              <option value="">-- Selecione a concessionária na Credere --</option>
                              {credereStores.map((s) => (
                                <option key={s.id} value={String(s.id)}>
                                  {s.name} (Store-ID: {s.id}) {s.city ? `— ${s.city}/${s.uf}` : ""}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="max-w-xs">
                            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                              Store-ID da Credere
                            </label>
                            <input
                              type="text"
                              value={form.credere_store_id}
                              onChange={(e) => setForm({ ...form, credere_store_id: e.target.value })}
                              placeholder="Ex: 21428"
                              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 uppercase mb-2">
                            Bancos Habilitados para Simulação ({form.credere_bancos.length} selecionados)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {BANCOS_FEBRABAN.map((banco) => {
                              const isChecked = form.credere_bancos.includes(banco.code);
                              return (
                                <div
                                  key={banco.code}
                                  onClick={() => toggleBanco(banco.code)}
                                  className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                                    isChecked
                                      ? "bg-indigo-50/70 border-indigo-400 text-indigo-900 shadow-xs"
                                      : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                                  }`}
                                >
                                  <div>
                                    <div className="font-medium text-xs">{banco.nome}</div>
                                    <span className="text-[10px] text-gray-400 font-mono">Código: {banco.code}</span>
                                  </div>
                                  <div
                                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                                      isChecked ? "bg-indigo-600 border-indigo-600 text-white" : "border-gray-300 bg-white"
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3.5 h-3.5" />}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* 5. ABA ALERTAS & VENDEDORES */}
                {activeTab === "alertas" && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase mb-2">
                        Modo de Envio dos Alertas (Visita Agendada, Simulação e Pagamento à Vista)
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div
                          onClick={() => setForm({ ...form, notificacao_modo: "loja_fixo" })}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                            form.notificacao_modo === "loja_fixo"
                              ? "bg-indigo-50/70 border-indigo-400 text-indigo-950 ring-1 ring-indigo-200"
                              : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <div className="font-semibold text-xs mb-1">WhatsApp Fixo da Loja</div>
                          <p className="text-[11px] text-gray-500">
                            Envia todos os alertas para um único número (ex: Gerente de Vendas).
                          </p>
                        </div>

                        <div
                          onClick={() => setForm({ ...form, notificacao_modo: "roleta" })}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                            form.notificacao_modo === "roleta"
                              ? "bg-indigo-50/70 border-indigo-400 text-indigo-950 ring-1 ring-indigo-200"
                              : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <div className="font-semibold text-xs mb-1">Roleta de Vendedores</div>
                          <p className="text-[11px] text-gray-500">
                            Distribui entre os vendedores, mantendo o mesmo vendedor fixo por lead.
                          </p>
                        </div>

                        <div
                          onClick={() => setForm({ ...form, notificacao_modo: "central_nossa" })}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                            form.notificacao_modo === "central_nossa"
                              ? "bg-indigo-50/70 border-indigo-400 text-indigo-950 ring-1 ring-indigo-200"
                              : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <div className="font-semibold text-xs mb-1">Central Padrão do SaaS</div>
                          <p className="text-[11px] text-gray-500">
                            Usa nossa central caso a loja não tenha telefone configurado.
                          </p>
                        </div>
                      </div>
                    </div>

                    {form.notificacao_modo === "loja_fixo" && (
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                          WhatsApp do Gerente / Loja (Com DDD)
                        </label>
                        <input
                          type="text"
                          value={form.notificacao_whatsapp}
                          maxLength={15}
                          onChange={(e) => setForm({ ...form, notificacao_whatsapp: formatWhatsApp(e.target.value) })}
                          placeholder="(11) 99999-9999"
                          className="w-full max-w-md px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium"
                        />
                        <p className="text-[11px] text-gray-400 mt-1">Formato automático: (DDD) 9XXXX-XXXX</p>
                      </div>
                    )}

                    {form.notificacao_modo === "roleta" && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-semibold text-gray-700 uppercase">
                            Equipe de Vendedores da Loja
                          </label>
                          <button
                            onClick={addVendedor}
                            className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar Vendedor
                          </button>
                        </div>

                        <div className="space-y-2">
                          {form.notificacao_vendedores.map((vendedor: Vendedor, idx: number) => (
                            <div key={idx} className="flex items-center gap-3 p-2 bg-gray-50 rounded-xl border border-gray-200">
                              <span className="text-xs font-bold text-gray-400 w-6 text-center">#{idx + 1}</span>
                              <input
                                type="text"
                                placeholder="Nome do Vendedor (ex: Carlos)"
                                value={vendedor.nome}
                                onChange={(e) => updateVendedor(idx, "nome", e.target.value)}
                                className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                              />
                              <input
                                type="text"
                                placeholder="WhatsApp (11) 99999-9999"
                                value={vendedor.telefone}
                                maxLength={15}
                                onChange={(e) => updateVendedor(idx, "telefone", formatWhatsApp(e.target.value))}
                                className="w-56 px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white font-medium"
                              />
                              <button
                                onClick={() => removeVendedor(idx)}
                                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}

                          {form.notificacao_vendedores.length === 0 && (
                            <div className="text-center py-6 text-gray-400 text-xs border border-dashed border-gray-200 rounded-xl">
                              Nenhum vendedor cadastrado. Clique em &quot;Adicionar Vendedor&quot; para iniciar a roleta.
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 6. ABA COMPORTAMENTO & FOLLOW-UP */}
                {activeTab === "followup" && (
                  <div className="space-y-6">
                    {/* Seção 1: Agrupador de Mensagens (Debounce) */}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold text-gray-900 text-sm">
                            Agrupador de Mensagens do Lead (Buffer Debounce)
                          </h4>
                          <p className="text-xs text-gray-500">
                            Quando o cliente manda 3 ou 4 mensagens picadas seguidas (&quot;oi&quot;, &quot;vi o carro&quot;, &quot;quanto é?&quot;), o sistema agrupa tudo em uma só antes de entregar para a IA responder.
                          </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.comportamento.agrupador_ativo}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                comportamento: { ...form.comportamento, agrupador_ativo: e.target.checked },
                              })
                            }
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>

                      {form.comportamento.agrupador_ativo && (
                        <div className="pt-3 border-t border-gray-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <label className="text-xs font-semibold text-gray-700 uppercase">
                                Janela de Espera (Buffer Debounce)
                              </label>
                              <p className="text-[11px] text-gray-400">
                                Tempo em segundos que o sistema aguarda para agrupar mensagens sucessivas antes de disparar a IA.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1 shadow-2xs">
                              <input
                                type="number"
                                min="1"
                                max="300"
                                value={form.comportamento.debounce_segundos}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    comportamento: { ...form.comportamento, debounce_segundos: Math.max(1, Number(e.target.value) || 1) },
                                  })
                                }
                                className="w-12 text-center text-sm font-bold text-indigo-600 focus:outline-none"
                              />
                              <span className="text-xs text-gray-500 font-medium">segundos</span>
                            </div>
                          </div>

                          {/* Quick selection pills */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[11px] font-medium text-gray-400">Atalhos rápidos:</span>
                            {[
                              { label: "5s (Rápido)", val: 5 },
                              { label: "8s (Recomendado)", val: 8 },
                              { label: "15s (Padrão)", val: 15 },
                              { label: "30s (Mais calmo)", val: 30 },
                              { label: "60s (Áudios/Textos longos)", val: 60 },
                              { label: "120s (2 minutos)", val: 120 },
                            ].map((pill) => (
                              <button
                                key={pill.val}
                                type="button"
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    comportamento: { ...form.comportamento, debounce_segundos: pill.val },
                                  })
                                }
                                className={`text-[11px] px-2.5 py-1 rounded-lg font-medium border transition-all ${
                                  form.comportamento.debounce_segundos === pill.val
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                                    : "bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:bg-gray-100/70"
                                }`}
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>

                          {/* Range slider up to 120 seconds */}
                          <div className="pt-1">
                            <input
                              type="range"
                              min="2"
                              max="120"
                              step="1"
                              value={Math.min(form.comportamento.debounce_segundos, 120)}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  comportamento: { ...form.comportamento, debounce_segundos: Number(e.target.value) },
                                })
                              }
                              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                            />
                            <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                              <span>2s (Ultra instantâneo)</span>
                              <span>30s</span>
                              <span>60s (1 min)</span>
                              <span>120s (2 min)</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Seção 2: Divisão de Respostas */}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold text-gray-900 text-sm">Dividir Respostas Longas em Balões Separados</h4>
                          <p className="text-xs text-gray-500">
                            Evita textos gigantes em um único balão, simulando digitação humana natural no WhatsApp.
                          </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.comportamento.quebrar_mensagens}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                comportamento: { ...form.comportamento, quebrar_mensagens: e.target.checked },
                              })
                            }
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>

                      {form.comportamento.quebrar_mensagens && (
                        <div className="pt-2 border-t border-gray-200">
                          <label className="block text-[11px] font-semibold text-gray-700 uppercase mb-1">
                            Velocidade de Digitação (Delay entre balões)
                          </label>
                          <select
                            value={form.comportamento.delay_segundos}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                comportamento: { ...form.comportamento, delay_segundos: Number(e.target.value) },
                              })
                            }
                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                          >
                            <option value={1.5}>Rápida (1.5 segundos)</option>
                            <option value={2.5}>Natural / Humana (2.5 segundos - Recomendado)</option>
                            <option value={4.0}>Calma (4.0 segundos)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Seção 3: Modo de Follow-up (IA Decide vs Template) */}
                    <div>
                      <div className="mb-3">
                        <h4 className="font-semibold text-gray-900 text-sm">Régua de Follow-up Automático (Até 5 Tentativas)</h4>
                        <p className="text-xs text-gray-500">
                          Disparado quando o lead não responde. Após a 5ª tentativa sem retorno, aplica a etiqueta &quot;Perdido | Desqualificado&quot;.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                        <div
                          onClick={() => setForm({ ...form, followup_modo: "ia_contextual" })}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                            form.followup_modo === "ia_contextual"
                              ? "bg-indigo-50/80 border-indigo-400 text-indigo-950 ring-1 ring-indigo-200"
                              : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-xs mb-1 text-indigo-900">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                            A IA Decide Contextualmente (Recomendado)
                          </div>
                          <p className="text-[11px] text-gray-500">
                            A IA lê o histórico da conversa e formula uma abordagem personalizada baseada no último assunto falado com o cliente.
                          </p>
                        </div>

                        <div
                          onClick={() => setForm({ ...form, followup_modo: "template" })}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                            form.followup_modo === "template"
                              ? "bg-indigo-50/80 border-indigo-400 text-indigo-950 ring-1 ring-indigo-200"
                              : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-xs mb-1 text-gray-800">
                            <MessageSquare className="w-3.5 h-3.5 text-gray-500" />
                            Modelos Fixos / Templates
                          </div>
                          <p className="text-[11px] text-gray-500">
                            Envia exatamente o texto padrão definido em cada tentativa, substituindo variáveis como {"{nome}"} e {"{veiculo}"}.
                          </p>
                        </div>
                      </div>

                      {/* Lista de 5 Etapas */}
                      <div className="space-y-3">
                        {form.followup.map((f: FollowupItem, idx: number) => (
                          <div key={idx} className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                                Tentativa #{f.etapa}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-500">Disparar após:</span>
                                <input
                                  type="number"
                                  value={f.tempo_horas}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setForm((prev: any) => {
                                      const updated = [...prev.followup];
                                      updated[idx] = { ...updated[idx], tempo_horas: val };
                                      return { ...prev, followup: updated };
                                    });
                                  }}
                                  className="w-16 px-2 py-1 border border-gray-200 rounded-md text-xs bg-white text-center font-bold"
                                />
                                <span className="text-xs text-gray-500">horas de silêncio</span>
                              </div>
                            </div>

                            {form.followup_modo === "ia_contextual" ? (
                              <div>
                                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                                  Objetivo / Instrução para a IA nesta etapa:
                                </label>
                                <input
                                  type="text"
                                  value={f.objetivo || ""}
                                  onChange={(e) => {
                                    const text = e.target.value;
                                    setForm((prev: any) => {
                                      const updated = [...prev.followup];
                                      updated[idx] = { ...updated[idx], objetivo: text };
                                      return { ...prev, followup: updated };
                                    });
                                  }}
                                  placeholder="Ex: Retomar contato com foco no carro que o cliente demonstrou interesse..."
                                  className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                                />
                              </div>
                            ) : (
                              <div>
                                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                                  Texto Fixo do Follow-up:
                                </label>
                                <textarea
                                  rows={2}
                                  value={f.template}
                                  onChange={(e) => {
                                    const text = e.target.value;
                                    setForm((prev: any) => {
                                      const updated = [...prev.followup];
                                      updated[idx] = { ...updated[idx], template: text };
                                      return { ...prev, followup: updated };
                                    });
                                  }}
                                  className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-lg mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mb-4 shadow-xs">
                <Bot className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Ambiente Pronto: Crie do Zero</h3>
              <p className="text-sm text-gray-500 mb-6 leading-relaxed">
                Nenhum Agente de IA está ativo no momento. Você pode criar um agente exclusivo para uma nova loja ou ativar a IA em uma das concessionárias cadastradas no SaaS.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                <button
                  type="button"
                  onClick={() => {
                    setModalModo("novo");
                    setModalNovoOpen(true);
                  }}
                  className="p-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm text-left transition-all hover:scale-[1.02] flex flex-col justify-between"
                >
                  <div>
                    <Plus className="w-5 h-5 mb-2" />
                    <div className="font-semibold text-sm">Criar do Zero</div>
                    <div className="text-xs text-indigo-100 mt-1">Cadastrar uma nova concessionária com agente exclusivo.</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalModo("existente");
                    setModalNovoOpen(true);
                  }}
                  className="p-4 bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 rounded-xl shadow-sm text-left transition-all hover:scale-[1.02] flex flex-col justify-between"
                >
                  <div>
                    <Building2 className="w-5 h-5 text-indigo-600 mb-2" />
                    <div className="font-semibold text-sm">Ativar Loja do SaaS</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {clientesDisponiveis.length} concessionárias cadastradas no SaaS prontas para ativação.
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Modal Criar Novo Agente / Loja */}
      {modalNovoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-600" />
                Novo Agente de IA
              </h3>
              <button
                onClick={() => setModalNovoOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-gray-100">
              <button
                type="button"
                onClick={() => setModalModo("novo")}
                className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  modalModo === "novo"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                }`}
              >
                Criar Loja do Zero
              </button>
              <button
                type="button"
                onClick={() => setModalModo("existente")}
                className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  modalModo === "existente"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                }`}
              >
                Ativar do SaaS ({clientesDisponiveis.length})
              </button>
            </div>

            {modalModo === "existente" ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Selecione a Loja Existente *
                  </label>
                  {clientesDisponiveis.length === 0 ? (
                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-500 text-center">
                      Todas as lojas cadastradas no SaaS já possuem Agente de IA ativo!
                    </div>
                  ) : (
                    <select
                      value={clienteExistenteSelecionado}
                      onChange={(e) => setClienteExistenteSelecionado(e.target.value)}
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm bg-white font-medium"
                    >
                      <option value="">Selecione uma loja...</option>
                      {clientesDisponiveis.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome} (@{c.slug}) {c.whatsapp_instancia ? `[Whats: ${c.whatsapp_instancia}]` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-[11px] text-gray-400 mt-1">
                    A IA será ativada para esta concessionária com todas as regras comerciais padrão.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Nome Oficial da Concessionária *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Auto Design Online"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    autoFocus
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    Basta digitar o nome da loja. Todas as configurações da IA (atendente, WhatsApp, modelos e estoque) você configura nas abas em seguida.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                onClick={() => setModalNovoOpen(false)}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleCriarNovoAgente}
                disabled={criandoAgente || (modalModo === "existente" ? !clienteExistenteSelecionado : !novoNome)}
                className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors disabled:opacity-50"
              >
                {criandoAgente ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {modalModo === "existente" ? "Ativar Agente na Loja" : "Criar Concessionária"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Visualizar Mega Prompt Compilado */}
      {modalPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex items-start justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                  <Workflow className="w-5 h-5 text-indigo-600" />
                  Mega Prompt Compilado (System Prompt do Agente)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Este é o prompt estruturado gerado em tempo real para a concessionária <strong className="text-gray-700">{selectedAgente?.nome_loja}</strong>.
                </p>
              </div>
              <button
                onClick={() => setModalPromptOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-gray-50 p-2.5 rounded-xl border border-gray-200 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-gray-700">Modelo:</span>
                <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-mono font-bold">
                  {form.llm_model}
                </span>
                <span className="text-gray-400">•</span>
                <span className="font-semibold text-gray-700">Temperatura:</span>
                <span className="font-mono text-gray-900">{form.llm_temperature}</span>
                <span className="text-gray-400">•</span>
                <span className="font-semibold text-gray-700">Etapas Ativas:</span>
                <span className="font-bold text-emerald-700">
                  {(form.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS).filter((e: any) => e.ativo !== false).length} de {(form.fluxo_atendimento || DEFAULT_FLUXO_ETAPAS).length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(getCompiledSystemPrompt());
                  setCopiedPrompt(true);
                  setTimeout(() => setCopiedPrompt(false), 2500);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-xs ${
                  copiedPrompt
                    ? "bg-emerald-600 text-white"
                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                }`}
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar Prompt Completo
                  </>
                )}
              </button>
            </div>

            <div className="flex-1 overflow-hidden rounded-xl border border-gray-800 bg-gray-950 p-4">
              <pre className="text-gray-200 text-xs font-mono leading-relaxed whitespace-pre-wrap h-full overflow-y-auto pr-2 select-all">
                {getCompiledSystemPrompt()}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-400">
              <span>Endpoint de consulta dinâmica: <code className="text-indigo-600 font-mono">/api/agente/config?instancia={form.whatsapp_instancia || selectedAgente?.slug}</code></span>
              <button
                onClick={() => setModalPromptOpen(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
