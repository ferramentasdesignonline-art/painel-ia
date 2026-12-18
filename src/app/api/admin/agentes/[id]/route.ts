import { NextResponse } from "next/server";
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema";
import { generateN8nSimulationJson, parseSimulationConfigFromJson } from "@/lib/credere/simulation-template";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const c = await getNocoDBClienteById(id);
    if (!c) {
      return NextResponse.json({ success: false, error: "Cliente não encontrado" }, { status: 404 });
    }

    let endereco = { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "SP" };
    let horarios = {
      seg_sex: "08:00 às 18:00",
      sabado: "08:00 às 13:00",
      domingo: "Fechado",
    };
    let vendedores: any[] = [];
    let credereBancos: string[] = ["033", "655", "341", "394", "M14", "422", "336", "carbank", "342"];
    let canais = {
      instagram: { ativo: false, page_id: "", token: "" },
      facebook: { ativo: false, page_id: "", token: "" },
      olx: { ativo: false, client_id: "", client_secret: "" },
      webchat: { ativo: false, cor_primaria: "#4f46e5" },
    };
    let comportamento = {
      agrupador_ativo: true,
      debounce_segundos: 6,
      quebrar_mensagens: true,
      delay_segundos: 2.5,
    };
    let followup = [
      { etapa: 1, tempo_horas: 2, objetivo: "Retomar contato com pergunta aberta sobre o veículo", template: "Oi {nome}, tudo bem? Ficou alguma dúvida sobre o {veiculo}?" },
      { etapa: 2, tempo_horas: 24, objetivo: "Oferecer fotos adicionais, vídeo ou condição de entrada", template: "Fala {nome}! Passando para avisar que aquele {veiculo} ainda está no pátio. Gostaria de ver mais fotos ou um vídeo?" },
      { etapa: 3, tempo_horas: 48, objetivo: "Propor simulação de taxa ou test-drive presencial", template: "Olá {nome}, conseguimos taxas excelentes para o {veiculo} hoje. Quer que eu faça uma simulação rápida sem compromisso?" },
      { etapa: 4, tempo_horas: 96, objetivo: "Confirmar se ainda tem interesse ou se já fechou outro negócio", template: "Oi {nome}, você ainda tem interesse na compra do {veiculo} ou prefere que eu encerre seu atendimento por aqui?" },
      { etapa: 5, tempo_horas: 168, objetivo: "Despedida educada e encerramento (aplica tag Perdido)", template: "{nome}, como não tive seu retorno, vou encerrar nosso atendimento por enquanto para não incomodar. Se precisar de algo, é só me chamar!" },
    ];

    try {
      if (c.ia_endereco) {
        const parsed = typeof c.ia_endereco === "string" ? JSON.parse(c.ia_endereco) : c.ia_endereco;
        endereco = { ...endereco, ...parsed };
      }
    } catch {}

    try {
      if (c.ia_horarios) {
        const parsed = typeof c.ia_horarios === "string" ? JSON.parse(c.ia_horarios) : c.ia_horarios;
        horarios = { ...horarios, ...parsed };
      }
    } catch {}

    try {
      if (c.notificacao_vendedores) {
        const parsed = typeof c.notificacao_vendedores === "string" ? JSON.parse(c.notificacao_vendedores) : c.notificacao_vendedores;
        if (Array.isArray(parsed)) vendedores = parsed;
      }
    } catch {}

    try {
      if (c.credere_bancos) {
        const parsed = typeof c.credere_bancos === "string" ? JSON.parse(c.credere_bancos) : c.credere_bancos;
        if (Array.isArray(parsed) && parsed.length > 0) credereBancos = parsed;
      } else if (c.config_simulacao) {
        const parsed = parseSimulationConfigFromJson(c.config_simulacao);
        if (parsed.bank_febraban_codes && parsed.bank_febraban_codes.length > 0) {
          credereBancos = parsed.bank_febraban_codes;
        }
      }
    } catch {}

    try {
      if (c.comportamento_envio) {
        const parsed = typeof c.comportamento_envio === "string" ? JSON.parse(c.comportamento_envio) : c.comportamento_envio;
        comportamento = { ...comportamento, ...parsed };
      }
    } catch {}

    try {
      if (c.canais_config) {
        const parsed = typeof c.canais_config === "string" ? JSON.parse(c.canais_config) : c.canais_config;
        canais = { ...canais, ...parsed };
      }
    } catch {}

    try {
      if (c.followup_config) {
        const parsed = typeof c.followup_config === "string" ? JSON.parse(c.followup_config) : c.followup_config;
        if (Array.isArray(parsed) && parsed.length > 0) followup = parsed;
      }
    } catch {}

    let fluxoAtendimento: any[] = [];

    try {
      if (c.fluxo_atendimento) {
        const parsed = typeof c.fluxo_atendimento === "string" ? JSON.parse(c.fluxo_atendimento) : c.fluxo_atendimento;
        if (Array.isArray(parsed) && parsed.length > 0) fluxoAtendimento = parsed;
      }
    } catch {}

    return NextResponse.json({
      success: true,
      agente: {
        id: c.id || c.Id,
        nome_loja: c.nome,
        slug: c.slug,
        email: c.email,
        active: c.active !== false,
        ia_ativa: c.ia_ativa !== false,
        ia_numeros_teste: c.ia_numeros_teste || null,
        ia_nome: c.ia_nome || "Sofia",
        ia_tom_voz: c.ia_tom_voz || "consultivo",
        ia_regras_prompt: c.ia_regras_prompt || "",
        ia_instagram: c.ia_instagram || "",
        ia_endereco: endereco,
        ia_horarios: horarios,
        llm_provider: c.llm_provider || "openai",
        llm_model: c.llm_model || "gpt-4o-mini",
        llm_temperature: c.llm_temperature !== null && c.llm_temperature !== undefined ? Number(c.llm_temperature) : 0.4,
        llm_api_key: c.llm_api_key || "",
        whatsapp_instancia: c.whatsapp_instancia || c.nome_instancia || "",
        whatsapp_token: c.whatsapp_token || "",
        whatsapp_api_url: c.whatsapp_api_url || "https://designonline.uazapi.com",
        canais_config: canais,
        tabela_estoque: c.tabela_estoque || "",
        credere_ativo: Boolean(c.modulo_bancos_habilitado),
        credere_store_id: c.credere_store_id || "",
        credere_token: c.credere_token || "",
        credere_bancos: credereBancos,
        notificacao_modo: c.notificacao_modo || "loja_fixo",
        notificacao_whatsapp: c.notificacao_whatsapp || "",
        notificacao_vendedores: vendedores,
        comportamento,
        followup_modo: c.followup_modo || "ia_contextual",
        followup,
        fluxo_atendimento: fluxoAtendimento,
      },
    });
  } catch (err: any) {
    console.error("Erro em GET /api/admin/agentes/[id]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await request.json();

    const updatePayload: any = {};

    if (body.ia_nome !== undefined) updatePayload.ia_nome = body.ia_nome;
    if (body.ia_configurada !== undefined) updatePayload.ia_configurada = Boolean(body.ia_configurada);
    if (body.ia_ativa !== undefined) updatePayload.ia_ativa = Boolean(body.ia_ativa);
    if (body.ia_numeros_teste !== undefined || body.numeros_teste !== undefined) {
      const raw = body.ia_numeros_teste !== undefined ? body.ia_numeros_teste : body.numeros_teste;
      updatePayload.ia_numeros_teste = typeof raw === 'object' ? JSON.stringify(raw) : (raw ? String(raw) : null);
    }
    if (body.ia_tom_voz !== undefined) updatePayload.ia_tom_voz = body.ia_tom_voz;
    if (body.ia_regras_prompt !== undefined) updatePayload.ia_regras_prompt = body.ia_regras_prompt;
    if (body.ia_instagram !== undefined) updatePayload.ia_instagram = body.ia_instagram;
    if (body.ia_endereco !== undefined) updatePayload.ia_endereco = body.ia_endereco;
    if (body.ia_horarios !== undefined) updatePayload.ia_horarios = body.ia_horarios;

    if (body.llm_provider !== undefined) updatePayload.llm_provider = body.llm_provider;
    if (body.llm_model !== undefined) updatePayload.llm_model = body.llm_model;
    if (body.llm_temperature !== undefined) updatePayload.llm_temperature = Number(body.llm_temperature);
    if (body.llm_api_key !== undefined) updatePayload.llm_api_key = body.llm_api_key;

    if (body.whatsapp_instancia !== undefined) updatePayload.whatsapp_instancia = body.whatsapp_instancia;
    if (body.whatsapp_token !== undefined) updatePayload.whatsapp_token = body.whatsapp_token;
    if (body.whatsapp_api_url !== undefined) updatePayload.whatsapp_api_url = body.whatsapp_api_url;

    if (body.canais_config !== undefined) updatePayload.canais_config = body.canais_config;
    if (body.tabela_estoque !== undefined) updatePayload.tabela_estoque = body.tabela_estoque;

    if (body.credere_ativo !== undefined) updatePayload.modulo_bancos_habilitado = Boolean(body.credere_ativo);
    if (body.credere_store_id !== undefined) updatePayload.credere_store_id = body.credere_store_id;
    if (body.credere_token !== undefined) updatePayload.credere_token = body.credere_token;
    if (body.credere_bancos !== undefined) {
      updatePayload.credere_bancos = body.credere_bancos;
      const uf = body.ia_endereco?.estado || "SP";
      const cidade = body.ia_endereco?.cidade || "";
      const generatedJson = generateN8nSimulationJson({
        licensing_uf: uf,
        licensing_city: cidade,
        bank_febraban_codes: body.credere_bancos,
        min_return: 3,
        max_return: 6,
      });
      updatePayload.config_simulacao = generatedJson;
    }

    if (body.notificacao_modo !== undefined) updatePayload.notificacao_modo = body.notificacao_modo;
    if (body.notificacao_whatsapp !== undefined) updatePayload.notificacao_whatsapp = body.notificacao_whatsapp;
    if (body.notificacao_vendedores !== undefined) updatePayload.notificacao_vendedores = body.notificacao_vendedores;

    if (body.comportamento !== undefined) updatePayload.comportamento_envio = body.comportamento;
    if (body.followup_modo !== undefined) updatePayload.followup_modo = body.followup_modo;
    if (body.followup !== undefined) updatePayload.followup_config = body.followup;
    if (body.fluxo_atendimento !== undefined) updatePayload.fluxo_atendimento = body.fluxo_atendimento;

    const ok = await updateNocoDBCliente(id, updatePayload);
    if (!ok) {
      return NextResponse.json({ success: false, error: "Falha ao atualizar no NocoDB" }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: "Agente atualizado com sucesso" });
  } catch (err: any) {
    console.error("Erro em PATCH /api/admin/agentes/[id]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    // Desativa a IA para esta concessionária (sem deletar o cadastro do cliente no SaaS)
    await updateNocoDBCliente(id, { ia_configurada: false });
    return NextResponse.json({ success: true, message: "Agente de IA desativado com sucesso." });
  } catch (err: any) {
    console.error("Erro em DELETE /api/admin/agentes/[id]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
