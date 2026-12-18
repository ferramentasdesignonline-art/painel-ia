import { NextResponse } from "next/server";
import { getNocoDBClientes, createNocoDBCliente, updateNocoDBCliente, criarFunilPadraoNocoDB } from "@/lib/nocodb/sistema";
import { listCredereStores } from "@/lib/credere/api";
import { fetchAllUazapiInstances } from "@/lib/wacloud/uazapi";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [allClientes, credereStores, uazapiInstances] = await Promise.all([
      getNocoDBClientes(),
      listCredereStores().catch(() => []),
      fetchAllUazapiInstances().catch(() => []),
    ]);

    // Filtra apenas os clientes que têm agente de IA configurado
    const clientesComIA = allClientes.filter((c: any) => Boolean(c.ia_configurada));

    // Clientes do SaaS que ainda não têm agente ativado (para poder ativar em 1 clique)
    const clientesDisponiveis = allClientes
      .filter((c: any) => !c.ia_configurada)
      .map((c: any) => ({
        id: c.id || c.Id,
        nome: c.nome,
        slug: c.slug,
        whatsapp_instancia: c.whatsapp_instancia || c.nome_instancia || "",
      }));

    const agentes = clientesComIA.map((c: any) => {
      let endereco = null;
      let horarios = null;
      let vendedores = [];
      let credereBancos = [];
      let canais = { instagram: { ativo: false }, facebook: { ativo: false }, olx: { ativo: false }, webchat: { ativo: false } };
      let comportamento = {
        agrupador_ativo: true,
        debounce_segundos: 6,
        quebrar_mensagens: true,
        delay_segundos: 2.5,
      };

      try {
        if (c.ia_endereco) endereco = typeof c.ia_endereco === "string" ? JSON.parse(c.ia_endereco) : c.ia_endereco;
      } catch {}
      try {
        if (c.ia_horarios) horarios = typeof c.ia_horarios === "string" ? JSON.parse(c.ia_horarios) : c.ia_horarios;
      } catch {}
      try {
        if (c.notificacao_vendedores) vendedores = typeof c.notificacao_vendedores === "string" ? JSON.parse(c.notificacao_vendedores) : c.notificacao_vendedores;
      } catch {}
      try {
        if (c.credere_bancos) credereBancos = typeof c.credere_bancos === "string" ? JSON.parse(c.credere_bancos) : c.credere_bancos;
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

      let fluxoAtendimento = null;
      try {
        if (c.fluxo_atendimento) {
          fluxoAtendimento = typeof c.fluxo_atendimento === "string" ? JSON.parse(c.fluxo_atendimento) : c.fluxo_atendimento;
        }
      } catch {}

      return {
        id: c.id || c.Id,
        nome_loja: c.nome,
        slug: c.slug,
        email: c.email,
        active: c.active !== false,
        ia_configurada: true,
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
        notificacao_vendedores: Array.isArray(vendedores) ? vendedores : [],
        comportamento,
        followup_modo: c.followup_modo || "ia_contextual",
        fluxo_atendimento: Array.isArray(fluxoAtendimento) ? fluxoAtendimento : [],
      };
    });

    return NextResponse.json({
      success: true,
      agentes,
      clientesDisponiveis,
      credereStores: credereStores.map((s: any) => ({
        id: s.id,
        name: s.name || s.display_name,
        city: s.city,
        uf: s.uf,
        cnpj: s.cnpj,
      })),
      uazapiInstances: uazapiInstances.map((u: any) => ({
        name: u.name,
        token: u.token,
        status: u.status,
      })),
    });
  } catch (err: any) {
    console.error("Erro em GET /api/admin/agentes:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { cliente_existente_id, nome, slug, ia_nome = "Sofia", whatsapp_instancia } = body;

    // Caso 1: Ativar IA em uma loja já existente do SaaS
    if (cliente_existente_id) {
      await updateNocoDBCliente(cliente_existente_id, {
        ia_configurada: true,
        ia_nome: ia_nome || "Sofia",
        llm_provider: "openai",
        llm_model: "gpt-4o-mini",
        llm_temperature: 0.4,
        followup_modo: "ia_contextual",
        comportamento_envio: {
          agrupador_ativo: true,
          debounce_segundos: 6,
          quebrar_mensagens: true,
          delay_segundos: 2.5,
        },
      });
      return NextResponse.json({ success: true, message: "IA ativada para o cliente existente com sucesso." });
    }

    // Caso 2: Criar nova loja do zero com IA
    if (!nome) {
      return NextResponse.json({ success: false, error: "Nome da concessionária é obrigatório" }, { status: 400 });
    }

    const finalSlug = slug || nome.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    const newClient = await createNocoDBCliente({
      nome,
      slug: finalSlug,
      email: `${finalSlug}@autodesignonline.com.br`,
      ia_configurada: true,
      ia_nome,
      nome_instancia: whatsapp_instancia || finalSlug,
      whatsapp_instancia: whatsapp_instancia || finalSlug,
      whatsapp_api_url: "https://designonline.uazapi.com",
      whatsapp_provider: "uazapi",
      tipo_atendimento: "com_ia",
      active: true,
      llm_provider: "openai",
      llm_model: "gpt-4o-mini",
      llm_temperature: 0.4,
      followup_modo: "ia_contextual",
      comportamento_envio: {
        agrupador_ativo: true,
        debounce_segundos: 6,
        quebrar_mensagens: true,
        delay_segundos: 2.5,
      },
    });

    if (newClient?.id) {
      try {
        await criarFunilPadraoNocoDB(newClient.id);
      } catch (fErr) {
        console.warn("Aviso ao criar funil padrão:", fErr);
      }
    }

    return NextResponse.json({ success: true, cliente: newClient });
  } catch (err: any) {
    console.error("Erro em POST /api/admin/agentes:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
