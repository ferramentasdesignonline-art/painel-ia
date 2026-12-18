"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  Sparkles,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Users,
  Smartphone,
  Send,
  RefreshCw,
  Plus,
  Trash2,
  ExternalLink,
  ShieldAlert,
  HelpCircle,
  Car,
  Landmark,
  ChevronRight,
  ChevronDown,
  Sliders,
  X,
  MessageSquare,
  Building2,
  Play,
  RotateCcw,
  Zap,
  Tag,
  AlertCircle,
  FileSpreadsheet,
  Calendar,
} from "lucide-react";

interface MegaAgentBuilderProps {
  agentes: any[];
  selectedAgente: any;
  onSelectAgente: (id: any) => void;
  form: any;
  setForm: React.Dispatch<React.SetStateAction<any>>;
  onSave: () => Promise<void>;
  saving: boolean;
  saveSuccess: boolean;
  onOpenNovoModal: () => void;
  onDesativarAgente?: () => void;
  deletando?: boolean;
}

interface ChatMessage {
  id: string;
  sender: "user" | "sofia";
  text: string;
  time: string;
  fotos?: string[];
  regras?: { tipo: string; descricao: string }[];
  estoque?: any;
}

const PRESET_REGRAS = [
  "Nunca falar preço de troca. Chamar o vendedor.",
  "Nunca prometer desconto ou taxa de financiamento sem Credere.",
  "Sempre oferecer visita e test-drive ao final da resposta.",
  "Nunca aceitar motos na troca sem autorização do gerente.",
  "Para carros acima de R$ 80 mil, oferecer IPVA 2026 grátis como benefício.",
  "Explicar que trabalhamos com agendamento prévio aos sábados.",
];

export function MegaAgentBuilder({
  agentes,
  selectedAgente,
  onSelectAgente,
  form,
  setForm,
  onSave,
  saving,
  saveSuccess,
  onOpenNovoModal,
  onDesativarAgente,
  deletando,
}: MegaAgentBuilderProps) {
  // Navigation active section
  const [activeSection, setActiveSection] = useState<string>("identidade");

  // Local state for builder options (initialized from form or defaults)
  const [objetivoPrincipal, setObjetivoPrincipal] = useState<string>(
    form.objetivo_principal || "agendar_visita"
  );
  const [tomVoz, setTomVoz] = useState<string>(form.ia_tom_voz || "amigavel");
  const [perguntasObrigatorias, setPerguntasObrigatorias] = useState<string[]>(
    form.perguntas_obrigatorias || ["qual_carro", "forma_pagamento", "tem_troca"]
  );
  const [regrasLoja, setRegrasLoja] = useState<string[]>(
    form.regras_loja?.length
      ? form.regras_loja
      : [
          "Nunca falar preço de troca. Chamar o vendedor.",
          "Nunca prometer desconto ou taxa de financiamento.",
          "Sempre oferecer visita ao final.",
        ]
  );
  const [novaRegraInput, setNovaRegraInput] = useState<string>("");
  const [menuRegrasAberto, setMenuRegrasAberto] = useState(false);
  const [modoAvancadoPrompt, setModoAvancadoPrompt] = useState(false);

  // Gatilhos humano
  const [gatilhosHumano, setGatilhosHumano] = useState({
    troca_desconto: true,
    irritacao: true,
    pede_pessoa: true,
    duvida_tecnica: true,
  });

  const [distribuicaoVendedores, setDistribuicaoVendedores] = useState<string>(
    form.notificacao_modo === "roleta" ? "rodizio" : "rodizio"
  );

  // Follow-up e Horários
  const [reativarLead, setReativarLead] = useState(true);
  const [lembrarVisita, setLembrarVisita] = useState(true);
  const [responder24h, setResponder24h] = useState(true);
  const [foraExpedienteSoColeta, setForaExpedienteSoColeta] = useState(false);
  const [atrasoHumano, setAtrasoHumano] = useState(true);

  // Status de publicação
  const [statusPublicado, setStatusPublicado] = useState(true);

  // --- PLAYGROUND STATE ---
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "1",
      sender: "user",
      text: "Quanto vocês pagam no meu Onix 2018?",
      time: "10:42",
    },
    {
      id: "2",
      sender: "sofia",
      text: "Pra avaliar direito o seu Onix 2018, vou chamar o Marcos, nosso consultor especialista em seminovos da Auto Design. Um instante que ele já assume!",
      time: "10:42",
      regras: [
        { tipo: "regra_loja", descricao: "Regra aplicada: Nunca falar preço de troca. Chamar o vendedor." },
        { tipo: "transbordo_humano", descricao: "Gatilho acionado: Lead pediu avaliação de usado -> Roleta acionada (Vendedor: Marcos)" },
      ],
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [simulando, setSimulando] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, simulando]);

  // Sincroniza estado de regras com form
  useEffect(() => {
    setForm((prev: any) => ({
      ...prev,
      ia_tom_voz: tomVoz,
      objetivo_principal: objetivoPrincipal,
      perguntas_obrigatorias: perguntasObrigatorias,
      regras_loja: regrasLoja,
      gatilhos_humano: gatilhosHumano,
    }));
  }, [tomVoz, objetivoPrincipal, perguntasObrigatorias, regrasLoja, gatilhosHumano, setForm]);

  const togglePergunta = (item: string) => {
    setPerguntasObrigatorias((prev) =>
      prev.includes(item) ? prev.filter((p) => p !== item) : [...prev, item]
    );
  };

  const handleAddRegra = (regra: string) => {
    if (!regra.trim()) return;
    if (regrasLoja.includes(regra.trim())) return;
    setRegrasLoja((prev) => [...prev, regra.trim()]);
    setNovaRegraInput("");
    setMenuRegrasAberto(false);
  };

  const handleRemoveRegra = (idx: number) => {
    setRegrasLoja((prev) => prev.filter((_, i) => i !== idx));
  };

  // Enviar mensagem no Playground
  const handleSendSimulacao = async (textoManual?: string) => {
    const texto = (textoManual || chatInput).trim();
    if (!texto || simulando) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: "user",
      text: texto,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    if (!textoManual) setChatInput("");
    setSimulando(true);

    try {
      const res = await fetch("/api/agente/simular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensagem: texto,
          config: {
            ia_nome: form.ia_nome || "Sofia",
            nome_loja: selectedAgente?.nome_loja || "Auto Design Online",
            tom_voz: tomVoz,
            objetivo_principal: objetivoPrincipal,
            regras_loja: regrasLoja,
            gatilhos_humano: gatilhosHumano,
            vendedores: form.notificacao_vendedores?.length
              ? form.notificacao_vendedores
              : [{ nome: "Marcos" }, { nome: "Carla" }, { nome: "Diego" }],
            tabela_estoque: form.tabela_estoque || selectedAgente?.tabela_estoque || "auto_design_estoque",
            whatsapp_instancia: form.whatsapp_instancia || selectedAgente?.slug || "auto-design",
            endereco: form.ia_endereco,
            horarios: form.ia_horarios,
          },
        }),
      });

      const data = await res.json();
      if (data.success) {
        const botMsg: ChatMessage = {
          id: String(Date.now() + 1),
          sender: "sofia",
          text: data.resposta,
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          fotos: data.fotos || [],
          regras: data.regras_aplicadas || [],
          estoque: data.estoque_consultado || null,
        };
        setChatMessages((prev) => [...prev, botMsg]);
      } else {
        setChatMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            sender: "sofia",
            text: "Desculpe, tive um problema ao processar sua resposta no simulador.",
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch (err: any) {
      console.error("Erro na simulação:", err);
    } finally {
      setSimulando(false);
    }
  };

  const handleClearChat = () => {
    setChatMessages([
      {
        id: String(Date.now()),
        sender: "sofia",
        text: `Olá! Sou a ${form.ia_nome || "Sofia"} da ${selectedAgente?.nome_loja || "Auto Design Online"}. Como posso te ajudar hoje?`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        regras: [{ tipo: "boas_vindas", descricao: "Acolhimento inicial padrão da concessionária" }],
      },
    ]);
  };

  const handlePublicar = async () => {
    setStatusPublicado(true);
    await onSave();
  };

  const navItems = [
    { id: "identidade", label: "1 Identidade" },
    { id: "comportamento", label: "2 Comportamento" },
    { id: "humano", label: "3 Humano" },
    { id: "conhecimento", label: "4 Conhecimento" },
    { id: "followup", label: "5 Follow-up" },
    { id: "horarios", label: "6 Horários" },
  ];

  return (
    <div className="space-y-5">
      {/* SELETOR SUPERIOR DE CONCESSIONÁRIA E STATUS */}
      <div className="bg-white px-5 py-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-gray-900">
                {form.ia_nome || "Sofia"} · Pré-atendimento
              </h2>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                statusPublicado
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}>
                {statusPublicado ? "Ativo em Produção" : "Rascunho"}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
              <span>{selectedAgente?.nome_loja || "Auto Design Online"}</span>
              <span>•</span>
              <span className="font-mono text-gray-600">
                WhatsApp: {form.whatsapp_instancia || selectedAgente?.slug || "conectado"}
              </span>
            </p>
          </div>
        </div>

        {/* Troca Rápida de Loja + Botão Nova Loja */}
        <div className="flex items-center gap-2.5">
          <select
            value={selectedAgente?.id || ""}
            onChange={(e) => onSelectAgente(e.target.value)}
            className="h-9 px-3 text-xs font-semibold bg-gray-50 border border-gray-200 rounded-xl text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {agentes.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.nome_loja} (@{ag.slug})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenNovoModal}
            className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl border border-indigo-200 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Loja
          </button>
        </div>
      </div>

      {/* QUICK ANCHOR PILLS NAV */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveSection(item.id);
              document.getElementById(`section-${item.id}`)?.scrollIntoView({ behavior: "smooth" });
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shadow-2xs border ${
              activeSection === item.id
                ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:text-gray-900"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* MEGA GRID: ESQUERDA (60%) CONFIGURAÇÕES | DIREITA (40%) PLAYGROUND WHATSAPP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA: CONFIGURAÇÃO MODULAR (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. CARD: IDENTIDADE */}
          <div id="section-identidade" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Bot className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Identidade do Agente
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Nome do agente
              </label>
              <input
                type="text"
                value={form.ia_nome}
                onChange={(e) => setForm({ ...form, ia_nome: e.target.value })}
                placeholder="Ex: Sofia, Lucas, Beatriz..."
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Objetivo principal da IA
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: "agendar_visita", label: "Agendar visita", desc: "Prioriza trazer para o showroom" },
                  { id: "qualificar_lead", label: "Qualificar lead", desc: "Coleta entrada, troca e CPF" },
                  { id: "passar_vendedor", label: "Passar pro vendedor", desc: "Transborda rápido pro humano" },
                ].map((obj) => (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => setObjetivoPrincipal(obj.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      objetivoPrincipal === obj.id
                        ? "bg-indigo-50/80 border-indigo-400 text-indigo-900 ring-1 ring-indigo-300 font-semibold shadow-2xs"
                        : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                    }`}
                  >
                    <div className="text-xs font-bold">{obj.label}</div>
                    <div className="text-[10px] text-gray-400 mt-0.5 leading-tight">{obj.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Tom de voz
              </label>
              <div className="flex items-center gap-2">
                {[
                  { id: "formal", label: "Formal" },
                  { id: "amigavel", label: "Amigável" },
                  { id: "direto", label: "Direto" },
                ].map((tom) => (
                  <button
                    key={tom.id}
                    type="button"
                    onClick={() => setTomVoz(tom.id)}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-xl border transition-all text-center ${
                      tomVoz === tom.id
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                    }`}
                  >
                    {tom.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-2">
                Começou de um modelo pronto de concessionária. Dá pra trocar tudo a qualquer momento.
              </p>
            </div>
          </div>

          {/* 2. CARD: COMPORTAMENTO & REGRAS DA LOJA */}
          <div id="section-comportamento" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Comportamento
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Perguntas que a IA deve fazer antes de passar o lead:
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { id: "qual_carro", label: "Qual carro" },
                  { id: "forma_pagamento", label: "Forma de pagamento" },
                  { id: "tem_troca", label: "Tem troca" },
                  { id: "quando_visitar", label: "Quando pode visitar" },
                ].map((item) => {
                  const ativo = perguntasObrigatorias.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePergunta(item.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-all ${
                        ativo
                          ? "bg-indigo-50 border-indigo-300 text-indigo-700 ring-1 ring-indigo-200"
                          : "bg-gray-50 border-gray-200 text-gray-400 hover:text-gray-700"
                      }`}
                    >
                      {ativo ? "✓ " : "+ "}
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-gray-700">
                  Regras da loja (Diretrizes invioláveis):
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuRegrasAberto(!menuRegrasAberto)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar regra
                  </button>

                  {/* Dropdown de presets prontos */}
                  {menuRegrasAberto && (
                    <div className="absolute right-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-gray-100 p-2 z-30 space-y-1">
                      <div className="text-[10px] font-bold text-gray-400 px-2 py-1 uppercase">
                        Sugestões de Concessionária:
                      </div>
                      {PRESET_REGRAS.map((preset, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => handleAddRegra(preset)}
                          className="w-full text-left px-2 py-1.5 text-xs text-gray-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg transition-colors leading-tight"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Lista de regras em cards */}
              <div className="space-y-2">
                {regrasLoja.map((regra, rIdx) => (
                  <div
                    key={rIdx}
                    className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-200 text-xs text-gray-800 group hover:border-gray-300 transition-all"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-gray-400 font-mono text-xs cursor-grab">::</span>
                      <span className="font-medium">{regra}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRegra(rIdx)}
                      className="text-gray-400 hover:text-rose-600 opacity-60 group-hover:opacity-100 transition-opacity p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Input para adicionar regra personalizada */}
              <div className="flex items-center gap-2 mt-2.5">
                <input
                  type="text"
                  value={novaRegraInput}
                  onChange={(e) => setNovaRegraInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddRegra(novaRegraInput)}
                  placeholder="Digite uma regra nova e aperte Enter..."
                  className="flex-1 px-3 py-1.5 text-xs border border-gray-200 rounded-xl focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddRegra(novaRegraInput)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-2xs"
                >
                  Adicionar
                </button>
              </div>

              {/* Toggle Modo Avançado */}
              <div className="pt-3 border-t border-gray-100 mt-3">
                <button
                  type="button"
                  onClick={() => setModoAvancadoPrompt(!modoAvancadoPrompt)}
                  className="text-xs font-medium text-gray-500 hover:text-indigo-600 flex items-center gap-1.5"
                >
                  <ChevronRight className={`w-3.5 h-3.5 transition-transform ${modoAvancadoPrompt ? "rotate-90" : ""}`} />
                  Modo avançado: editar o prompt completo
                </button>

                {modoAvancadoPrompt && (
                  <div className="mt-2 space-y-2">
                    <textarea
                      rows={5}
                      value={form.ia_regras_prompt}
                      onChange={(e) => setForm({ ...form, ia_regras_prompt: e.target.value })}
                      placeholder="Instruções personalizadas avançadas que serão injetadas diretamente no System Prompt do n8n..."
                      className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. CARD: QUANDO CHAMAR UM HUMANO (TRANSBORDO) */}
          <div id="section-humano" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Users className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Quando chamar um humano (Transbordo)
              </h3>
            </div>

            <div className="space-y-3">
              {[
                {
                  key: "troca_desconto",
                  label: "Lead pede avaliação ou desconto",
                  desc: "Chama vendedor para formalizar proposta de troca ou preço",
                },
                {
                  key: "irritacao",
                  label: "Lead demonstra irritação ou reclamação",
                  desc: "Alerta imediato para a gerência intervir",
                },
                {
                  key: "pede_pessoa",
                  label: "Lead pede para falar com pessoa",
                  desc: "Transborda sem insistir quando o cliente quer humano",
                },
                {
                  key: "duvida_tecnica",
                  label: "IA não sabe responder com certeza",
                  desc: "Evita alucinações e transfere a dúvida técnica",
                },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between p-3 bg-gray-50/70 rounded-xl border border-gray-100">
                  <div>
                    <div className="text-xs font-bold text-gray-900">{item.label}</div>
                    <div className="text-[11px] text-gray-400">{item.desc}</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(gatilhosHumano as any)[item.key]}
                      onChange={() =>
                        setGatilhosHumano((prev: any) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Distribuir entre vendedores:
              </label>
              <div className="flex items-center gap-2 mb-2">
                {[
                  { id: "rodizio", label: "Rodízio" },
                  { id: "por_carro", label: "Por carro" },
                  { id: "fila_unica", label: "Fila única" },
                ].map((dist) => (
                  <button
                    key={dist.id}
                    type="button"
                    onClick={() => setDistribuicaoVendedores(dist.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all ${
                      distribuicaoVendedores === dist.id
                        ? "bg-indigo-50 border-indigo-300 text-indigo-700 ring-1 ring-indigo-200"
                        : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                    }`}
                  >
                    {dist.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500">
                Vendedores ativos:{" "}
                <strong className="text-gray-800">
                  {form.notificacao_vendedores?.length
                    ? form.notificacao_vendedores.map((v: any) => v.nome).filter(Boolean).join(", ")
                    : "Carla, Marcos, Diego"}
                </strong>{" "}
                <span className="text-[11px] text-indigo-600 underline cursor-pointer ml-1">
                  (configurar na aba Alertas)
                </span>
              </p>
            </div>
          </div>

          {/* 4. CARD: CONHECIMENTO (KNOWLEDGE HUB) */}
          <div id="section-conhecimento" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Conhecimento (Fontes de Dados)
              </h3>
            </div>

            <div className="space-y-2.5">
              {/* Estoque */}
              <div className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-200 text-xs">
                <div className="flex items-center gap-2">
                  <Car className="w-4 h-4 text-indigo-600" />
                  <span className="font-semibold text-gray-900">Estoque de Veículos</span>
                </div>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                  30 veículos • sincronizado
                </span>
              </div>

              {/* Endereço */}
              <div className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-200 text-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <span className="font-semibold text-gray-900">Endereço e Contatos</span>
                </div>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                  ok
                </span>
              </div>

              {/* Financiamento */}
              <div className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-200 text-xs">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-indigo-600" />
                  <span className="font-semibold text-gray-900">Financiamento e Bancos (Credere)</span>
                </div>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                  9 bancos habilitados
                </span>
              </div>

              {/* FAQs */}
              <div className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-200 text-xs">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-indigo-600" />
                  <span className="font-semibold text-gray-900">Perguntas Frequentes (FAQ)</span>
                </div>
                <span className="font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-lg">
                  12 itens
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => alert("Upload de documentos e tabelas adicionais para a base de conhecimento RAG.")}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-gray-300 text-xs font-semibold text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Enviar documento ou planilha para o cérebro da IA
            </button>
          </div>

          {/* 5. CARD: FOLLOW-UP AUTOMÁTICO */}
          <div id="section-followup" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Clock className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Follow-up Automático
              </h3>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">Reativar lead que parou de responder</div>
                  <div className="text-[11px] text-gray-400">Régua de reengajamento inteligente</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reativarLead}
                    onChange={() => setReativarLead(!reativarLead)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {reativarLead && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200 text-center">
                    <div className="text-[10px] text-gray-400">1ª mensagem</div>
                    <div className="text-xs font-bold text-gray-800">após 2 horas</div>
                  </div>
                  <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200 text-center">
                    <div className="text-[10px] text-gray-400">2ª mensagem</div>
                    <div className="text-xs font-bold text-gray-800">após 1 dia</div>
                  </div>
                  <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200 text-center">
                    <div className="text-[10px] text-gray-400">Parar após</div>
                    <div className="text-xs font-bold text-gray-800">3 dias</div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                <div>
                  <div className="text-xs font-bold text-gray-900">Lembrar o lead antes da visita</div>
                  <div className="text-[11px] text-gray-400">Dispara lembrete 2h antes do agendamento</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lembrarVisita}
                    onChange={() => setLembrarVisita(!lembrarVisita)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>
          </div>

          {/* 6. CARD: HORÁRIOS */}
          <div id="section-horarios" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-50">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">
                Horários de Atendimento & Humanização
              </h3>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">Responder 24 horas</div>
                  <div className="text-[11px] text-gray-400">Atende e tira dúvidas dia e noite</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={responder24h}
                    onChange={() => setResponder24h(!responder24h)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">Fora do expediente, só coletar dados e agendar</div>
                  <div className="text-[11px] text-gray-400">Não faz simulações bancárias de madrugada</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={foraExpedienteSoColeta}
                    onChange={() => setForaExpedienteSoColeta(!foraExpedienteSoColeta)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900">Atraso humano nas respostas (2 a 6 s)</div>
                  <div className="text-[11px] text-gray-400">Simula digitação real para não parecer robô</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={atrasoHumano}
                    onChange={() => setAtrasoHumano(!atrasoHumano)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>
          </div>

          {/* BOTÕES INFERIORES: SALVAR RASCUNHO / PUBLICAR AGENTE */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setStatusPublicado(false);
                onSave();
              }}
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-xl transition-colors shadow-2xs"
            >
              Salvar rascunho
            </button>

            <button
              type="button"
              onClick={handlePublicar}
              disabled={saving}
              className="flex-1 max-w-xs h-11 inline-flex items-center justify-center gap-2 px-6 text-sm font-bold text-white bg-gray-950 hover:bg-black rounded-xl shadow-md transition-all"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Publicando...
                </>
              ) : saveSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Agente Publicado!
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                  Publicar agente
                </>
              )}
            </button>
          </div>
        </div>

        {/* COLUNA DIREITA: PLAYGROUND WHATSAPP (5 cols - Sticky) */}
        <div className="lg:col-span-5 sticky top-6">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-xl overflow-hidden flex flex-col h-[760px]">
            {/* Header do WhatsApp simulado */}
            <div className="bg-emerald-700 p-3.5 text-white flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm">
                    {form.ia_nome?.[0] || "S"}
                  </div>
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white" />
                </div>
                <div>
                  <h4 className="font-bold text-xs leading-tight">
                    {form.ia_nome || "Sofia"} • Pré-atendimento
                  </h4>
                  <p className="text-[10px] text-emerald-100 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                    Online • {selectedAgente?.nome_loja || "Auto Design"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClearChat}
                title="Limpar conversa para novo teste"
                className="p-1.5 hover:bg-emerald-600/60 rounded-lg text-emerald-100 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Sub-header do Playground */}
            <div className="px-3.5 py-1.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
              <span className="font-semibold text-gray-700 flex items-center gap-1">
                <Play className="w-3 h-3 text-indigo-600" /> Testar antes de publicar
              </span>
              <span className="text-[10px] text-gray-400">Ambiente de teste local</span>
            </div>

            {/* Chat Messages Feed */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#efeae2]/50">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-3 text-xs shadow-2xs leading-relaxed ${
                      msg.sender === "user"
                        ? "bg-[#d9fdd3] text-gray-900 rounded-br-xs"
                        : "bg-white text-gray-900 rounded-bl-xs border border-gray-100"
                    }`}
                  >
                    <div className="text-[11px] font-bold text-gray-500 mb-0.5">
                      {msg.sender === "user" ? "Você" : form.ia_nome || "Sofia"}
                    </div>
                    <div>{msg.text}</div>

                    {/* Fotos se houver */}
                    {msg.fotos && msg.fotos.length > 0 && (
                      <div className="grid grid-cols-2 gap-1 mt-2 rounded-lg overflow-hidden">
                        {msg.fotos.slice(0, 4).map((f, i) => (
                          <img
                            key={i}
                            src={f}
                            alt="Veículo"
                            className="aspect-video w-full object-cover bg-gray-100"
                          />
                        ))}
                      </div>
                    )}

                    <div className="text-[9px] text-gray-400 text-right mt-1">
                      {msg.time}
                    </div>
                  </div>

                  {/* INSPETOR DE REGRAS (DEBUG TAG) - Grande destaque */}
                  {msg.regras && msg.regras.length > 0 && (
                    <div className="mt-1 space-y-0.5 max-w-[85%]">
                      {msg.regras.map((r, rIdx) => (
                        <div
                          key={rIdx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/70 text-[10px] font-medium"
                        >
                          <Tag className="w-2.5 h-2.5 text-amber-600" />
                          <span>{r.descricao}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {simulando && (
                <div className="flex items-center gap-1.5 p-2 bg-white rounded-xl text-xs text-gray-500 border border-gray-100 w-28">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.4s]" />
                  <span className="text-[10px] text-gray-400">Digitando...</span>
                </div>
              )}

              <div ref={chatBottomRef} />
            </div>

            {/* Sugestões de Teste em 1 Clique */}
            <div className="p-2 bg-white border-t border-gray-100 flex items-center gap-1.5 overflow-x-auto text-[11px]">
              {[
                "Quanto vocês pagam no meu Onix 2018?",
                "Tem Onix 2023 disponível?",
                "Consigo financiar sem entrada?",
                "Quero falar com uma pessoa",
              ].map((sugestao, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => handleSendSimulacao(sugestao)}
                  className="px-2.5 py-1 rounded-lg bg-gray-50 hover:bg-indigo-50 hover:text-indigo-700 border border-gray-200 text-gray-600 whitespace-nowrap text-[10px] font-medium transition-colors"
                >
                  {sugestao}
                </button>
              ))}
            </div>

            {/* Input de Envio do Chat */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendSimulacao();
              }}
              className="p-2.5 bg-gray-50 border-t border-gray-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Escreva como um cliente..."
                className="flex-1 px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
              <button
                type="submit"
                disabled={simulando || !chatInput.trim()}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl shadow-xs transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
