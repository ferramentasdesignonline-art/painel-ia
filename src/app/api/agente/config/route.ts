import { NextResponse } from "next/server";
import { getNocoDBClientes, getNocoDBClienteById } from "@/lib/nocodb/sistema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const instancia = searchParams.get("instancia") || searchParams.get("instance");
    const id = searchParams.get("id");
    const slug = searchParams.get("slug");
    const token = searchParams.get("token");

    if (!instancia && !id && !slug && !token) {
      return NextResponse.json(
        { success: false, error: "Informe ao menos um parâmetro: instancia, id, slug ou token." },
        { status: 400 }
      );
    }

    let cliente: any = null;

    if (id) {
      cliente = await getNocoDBClienteById(id);
    } else {
      const clientes = await getNocoDBClientes();
      cliente = clientes.find((c: any) => {
        if (instancia) {
          const inst = (c.whatsapp_instancia || c.nome_instancia || "").trim().toLowerCase();
          if (inst === instancia.trim().toLowerCase()) return true;
        }
        if (slug) {
          if ((c.slug || "").trim().toLowerCase() === slug.trim().toLowerCase()) return true;
        }
        if (token) {
          if (c.whatsapp_token === token || c.uuid_antigo === token) return true;
        }
        return false;
      });
    }

    if (!cliente) {
      return NextResponse.json(
        { success: false, error: "Concessionária / Agente não encontrado para este identificador." },
        { status: 404 }
      );
    }

    let endereco = { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "SP" };
    let horarios = { seg_sex: "08:00 às 18:00", sabado: "08:00 às 13:00", domingo: "Fechado" };
    let vendedores: any[] = [];
    let credereBancos: string[] = ["033", "655", "341", "394", "M14", "422", "336", "carbank", "342"];
    let canais = { instagram: { ativo: false }, facebook: { ativo: false }, olx: { ativo: false }, webchat: { ativo: false } };
    let comportamento = {
      agrupador_ativo: true,
      debounce_segundos: 6,
      quebrar_mensagens: true,
      delay_segundos: 2.5,
    };
    let followup: any[] = [];
    let numerosTeste: string[] = [];
    let diasResposta: any = null;

    try {
      if (cliente.ia_dias_resposta) {
        diasResposta = typeof cliente.ia_dias_resposta === "string" ? JSON.parse(cliente.ia_dias_resposta) : cliente.ia_dias_resposta;
      }
    } catch {}

    try {
      if (cliente.ia_numeros_teste) {
        const parsed = typeof cliente.ia_numeros_teste === "string" ? JSON.parse(cliente.ia_numeros_teste) : cliente.ia_numeros_teste;
        if (Array.isArray(parsed)) numerosTeste = parsed;
      }
    } catch {}

    try {
      if (cliente.ia_endereco) endereco = typeof cliente.ia_endereco === "string" ? JSON.parse(cliente.ia_endereco) : cliente.ia_endereco;
    } catch {}
    try {
      if (cliente.ia_horarios) horarios = typeof cliente.ia_horarios === "string" ? JSON.parse(cliente.ia_horarios) : cliente.ia_horarios;
    } catch {}
    try {
      if (cliente.notificacao_vendedores) vendedores = typeof cliente.notificacao_vendedores === "string" ? JSON.parse(cliente.notificacao_vendedores) : cliente.notificacao_vendedores;
    } catch {}
    try {
      if (cliente.credere_bancos) credereBancos = typeof cliente.credere_bancos === "string" ? JSON.parse(cliente.credere_bancos) : cliente.credere_bancos;
    } catch {}
    try {
      if (cliente.comportamento_envio) {
        const parsed = typeof cliente.comportamento_envio === "string" ? JSON.parse(cliente.comportamento_envio) : cliente.comportamento_envio;
        comportamento = { ...comportamento, ...parsed };
      }
    } catch {}
    try {
      if (cliente.canais_config) {
        const parsed = typeof cliente.canais_config === "string" ? JSON.parse(cliente.canais_config) : cliente.canais_config;
        canais = { ...canais, ...parsed };
      }
    } catch {}
    let followupConfig: any = null;
    try {
      if (cliente.followup_config) {
        const parsed = typeof cliente.followup_config === "string" ? JSON.parse(cliente.followup_config) : cliente.followup_config;
        const normalizeEtapas = (rawList: any[]) =>
          rawList.map((e: any, idx: number) => ({
            id: e?.id ? String(e.id) : `fu-${idx + 1}`,
            ordem: idx + 1,
            tempo_valor: e?.tempo_valor !== undefined ? Number(e.tempo_valor) || 1 : (e?.tempo_horas !== undefined ? Number(e.tempo_horas) || 1 : 1),
            tempo_unidade: (e?.tempo_unidade === "minutos" || e?.tempo_unidade === "horas" || e?.tempo_unidade === "dias") ? e.tempo_unidade : "horas",
            tipo_mensagem: (e?.tipo_mensagem === "ia_contextual" || e?.tipo_mensagem === "fixo")
              ? e.tipo_mensagem
              : (e?.template && !e?.instrucao_ia ? "fixo" : "ia_contextual"),
            instrucao_ia: e?.instrucao_ia || e?.template || "",
            mensagem_fixa: e?.mensagem_fixa || e?.template || "",
          }));
        if (parsed && typeof parsed === "object") {
          if (Array.isArray(parsed)) {
            followup = normalizeEtapas(parsed);
            followupConfig = { ativo: true, etapas: followup };
          } else {
            followupConfig = parsed;
            followup = Array.isArray(parsed.etapas) ? normalizeEtapas(parsed.etapas) : [];
          }
        }
      }
    } catch {}

    let fluxoAtendimento: any[] = [];
    try {
      if (cliente.fluxo_atendimento) {
        const parsed = typeof cliente.fluxo_atendimento === "string" ? JSON.parse(cliente.fluxo_atendimento) : cliente.fluxo_atendimento;
        if (Array.isArray(parsed) && parsed.length > 0) fluxoAtendimento = parsed;
      }
    } catch {}

    const enderecoFormatado = [
      endereco.rua ? `${endereco.rua}, ${endereco.numero || "S/N"}` : "",
      endereco.complemento || "",
      endereco.bairro || "",
      endereco.cidade ? `${endereco.cidade} - ${endereco.estado || "SP"}` : "",
      endereco.cep ? `CEP: ${endereco.cep}` : "",
    ].filter(Boolean).join(" - ");

    // Compilação do Mega Prompt / System Prompt Estruturado para o Agente n8n
    const etapasAtivas = fluxoAtendimento.filter((e) => e.ativo !== false);
    const etapasTexto = etapasAtivas.length > 0
      ? etapasAtivas.map((e, idx) => `[ETAPA ${idx + 1}: ${e.titulo.toUpperCase()}]\n${e.instrucao}`).join("\n\n")
      : `[ETAPA 1: BOAS-VINDAS & ACOLHIMENTO]\nCumprimente o cliente calorosamente com linguagem natural e informal de WhatsApp. Apresente-se como ${cliente.ia_nome || "Sofia"} da concessionária ${cliente.nome}.\n\n[ETAPA 2: IDENTIFICAÇÃO DO VEÍCULO]\nPergunte qual veículo procura ou valide o modelo citado. Consulte o estoque oficial antes de qualquer resposta.\n\n[ETAPA 3: VEÍCULO NA TROCA & ENTRADA]\nPergunte se o cliente pretende dar algum carro ou moto na troca e se tem valor de entrada planejado.\n\n[ETAPA 4: SIMULAÇÃO DE FINANCIAMENTO]\nSe houver interesse em financiar, colete sutilmente CPF e Data de Nascimento para simulação bancária imediata.\n\n[ETAPA 5: AGENDAMENTO DE VISITA & TEST-DRIVE]\nConvide o cliente para vir até a loja conhecer o carro e realizar um test-drive.\n\n[ETAPA 6: ALERTA & PASSAGEM AO VENDEDOR]\nQuando o lead demonstrar intenção real de compra ou visita agendada, alerte a equipe comercial e passe o bastão.`;

    const compiledSystemPrompt = `# IDENTIDADE DO AGENTE
Você é ${cliente.ia_nome || "Sofia"}, assistente comercial e especialista em vendas de veículos da concessionária ${cliente.nome}.
Seu tom de voz é: ${cliente.ia_tom_voz || "consultivo, empático, objetivo e acolhedor"}.
Instagram da Loja: ${cliente.ia_instagram ? `@${cliente.ia_instagram.replace("@", "")}` : "Consulte com a equipe"}.

# DADOS DA CONCESSIONÁRIA
- Nome Oficial: ${cliente.nome}
- Endereço Físico: ${enderecoFormatado || "Consulte com nossos consultores"}
- Horários de Atendimento:
  * Segunda a Sexta: ${horarios.seg_sex}
  * Sábado: ${horarios.sabado}
  * Domingo e Feriados: ${horarios.domingo}

# JORNADA SEQUENCIAL DE ATENDIMENTO (PIPELINE)
Siga rigorosamente a ordem abaixo durante a conversa:
${etapasTexto}

# REGRAS CRÍTICAS ANTI-ALUCINAÇÃO DE ESTOQUE E FOTOS
1. NUNCA diga que o carro "não está na loja" ou "não temos" sem antes realizar a consulta via ferramenta/endpoint de estoque oficial.
2. NUNCA invente links ou URLs de fotos. Utilize estritamente as fotos reais fornecidas pela ferramenta de estoque oficial.
3. Se o veículo específico não estiver no estoque, NUNCA abandone o atendimento: apresente as sugestões semelhantes de mesmo valor ou categoria fornecidas no retorno da busca.

# REGRAS ADICIONAIS E ESPECÍFICAS DA LOJA
${cliente.ia_regras_prompt || "Nenhuma regra restritiva cadastrada."}
`;

    return NextResponse.json({
      success: true,
      cliente_id: cliente.id || cliente.Id,
      nome_loja: cliente.nome,
      slug: cliente.slug,
      llm: {
        provider: cliente.llm_provider || "openai",
        model: cliente.llm_model || "gpt-4o-mini",
        temperature: cliente.llm_temperature !== null && cliente.llm_temperature !== undefined ? Number(cliente.llm_temperature) : 0.4,
        api_key: cliente.llm_api_key || null,
        modelos_openai: {
          'gpt-4o-mini': cliente['gpt-4o-mini'] || cliente.gpt_4o_mini || '',
          'gpt-4.1-mini': cliente['gpt-4.1-mini'] || cliente.gpt_4_1_mini || '',
          'gpt-4o': cliente['gpt-4o'] || cliente.gpt_4o || '',
          'gpt-5.4': cliente['gpt-5.4'] || cliente.gpt_5_4 || '',
          'gpt-5.4-mini': cliente['gpt-5.4-mini'] || cliente.gpt_5_4_mini || '',
        },
      },
      agente: {
        ativa: cliente.ia_ativa !== false,
        dias_resposta: diasResposta,
        numeros_autorizados_teste: numerosTeste,
        nome: cliente.ia_nome || "Sofia",
        tom_voz: cliente.ia_tom_voz || "consultivo",
        prompt_regras: cliente.ia_regras_prompt || "",
        instagram: cliente.ia_instagram || "",
        endereco: endereco,
        endereco_texto: enderecoFormatado,
        horarios: horarios,
      },
      canais: {
        whatsapp: {
          instancia: cliente.whatsapp_instancia || cliente.nome_instancia || "",
          token: cliente.whatsapp_token || "",
          url: cliente.whatsapp_api_url || "https://designonline.uazapi.com",
        },
        ...canais,
      },
      estoque: {
        tabela: cliente.tabela_estoque || "sistema_veiculos_estoque",
        tipo: cliente.tabela_estoque ? "custom" : "central",
      },
      credere: {
        ativo: Boolean(cliente.modulo_bancos_habilitado),
        store_id: cliente.credere_store_id || "",
        token: cliente.credere_token || "",
        bancos: credereBancos,
        config_simulacao: cliente.config_simulacao || null,
      },
      notificacoes: {
        modo: cliente.notificacao_modo || "loja_fixo",
        whatsapp_fixo: cliente.notificacao_whatsapp || "",
        vendedores: Array.isArray(vendedores) ? vendedores : [],
        instancia_disparadora: {
          nome: cliente.notificacao_instancia_nome || "",
          token: cliente.notificacao_instancia_token || "",
        },
      },
      comportamento,
      followup: {
        ativo: followupConfig?.ativo !== false && Array.isArray(followup) && followup.length > 0,
        modo: cliente.followup_modo || followupConfig?.modo || "ia_contextual",
        respeitar_horario_comercial: followupConfig?.respeitar_horario_comercial !== false,
        cancelar_ao_responder: followupConfig?.cancelar_ao_responder !== false,
        acao_ao_esgotar: followupConfig?.acao_ao_esgotar || "nenhuma",
        etapas: Array.isArray(followup) ? followup : [],
      },
      fluxo_atendimento: fluxoAtendimento,
      system_prompt: compiledSystemPrompt,
      tools: {
        consultar_estoque: {
          endpoint: `https://crm.autodesignonline.com.br/api/agente/estoque?instancia=${cliente.whatsapp_instancia || cliente.slug}`,
          descricao: "Busca veículos ativos no estoque da concessionária, realiza correspondência inteligente e retorna fotos reais verificadas para evitar alucinações.",
        },
      },
    });
  } catch (err: any) {
    console.error("Erro em GET /api/agente/config:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
