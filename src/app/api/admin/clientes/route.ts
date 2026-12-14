import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { criarFunilPadrao } from "@/lib/funil/criar-funil-padrao"
import { createNocoDBCliente, criarFunilPadraoNocoDB } from "@/lib/nocodb/sistema"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { 
      nome, 
      slug, 
      email, 
      password, 
      tabela_leads, 
      tabela_bloqueios, 
      tabela_memoria,
      tabela_estoque,
      supabase_url,
      supabase_anon_key,
      supabase_service_role_key,
      whatsapp_token,
      tipo_atendimento = 'com_ia',
      nome_instancia,
      modulo_bancos_habilitado = false,
      credere_store_id,
      config_simulacao,
      js_simulacao_credere,
      modulo_zinix_habilitado = false,
      id_loja_zinix,
      js_simulacao_zinix,
    } = body

    const isSemIA = tipo_atendimento === 'sem_ia'

    let finalConfigJson: string | null = null;
    if (config_simulacao) {
      if (typeof config_simulacao === 'string' && config_simulacao.includes('"simulation"')) {
        finalConfigJson = config_simulacao;
      } else {
        const { generateN8nSimulationJson } = await import('@/lib/credere/simulation-template');
        finalConfigJson = generateN8nSimulationJson(config_simulacao);
      }
    }

    // 1. Criar no NocoDB (Sistema Dash IA)
    let nocoClient: any = null
    try {
      nocoClient = await createNocoDBCliente({
        nome,
        slug,
        email,
        senha: password,
        active: true,
        tabela_leads: isSemIA ? 'semia_contatos' : tabela_leads,
        tabela_bloqueios: isSemIA ? null : tabela_bloqueios,
        tabela_memoria: isSemIA ? null : tabela_memoria,
        tabela_estoque: tabela_estoque || null,
        supabase_url: isSemIA ? null : supabase_url,
        supabase_anon_key: isSemIA ? null : supabase_anon_key,
        supabase_service_role_key: isSemIA ? null : supabase_service_role_key,
        whatsapp_token: whatsapp_token || null,
        tipo_atendimento: isSemIA ? 'sem_ia' : 'com_ia',
        nome_instancia: nome_instancia || null,
        whatsapp_instancia: body.whatsapp_instancia || (nome_instancia ? String(nome_instancia).trim() : null),
        whatsapp_provider: body.whatsapp_provider || (nome_instancia ? 'uazapi' : null),
        whatsapp_api_url: body.whatsapp_api_url || (nome_instancia ? 'https://designonline.uazapi.com' : null),
        modulo_bancos_habilitado: Boolean(modulo_bancos_habilitado),
        credere_store_id: credere_store_id ? String(credere_store_id) : null,
        config_simulacao: finalConfigJson,
        js_simulacao_credere: js_simulacao_credere !== undefined ? (js_simulacao_credere ? String(js_simulacao_credere) : null) : null,
        modulo_zinix_habilitado: Boolean(modulo_zinix_habilitado),
        id_loja_zinix: id_loja_zinix ? String(id_loja_zinix).trim() : null,
        js_simulacao_zinix: js_simulacao_zinix !== undefined ? (js_simulacao_zinix ? String(js_simulacao_zinix) : null) : null,
        ia_nome: isSemIA ? null : (body.ia_nome || "Sofia"),
        ia_site: isSemIA ? null : (body.ia_site ? String(body.ia_site).trim() : null),
        ia_prompt_modo: isSemIA ? null : (body.ia_prompt_modo === 'personalizado' ? 'personalizado' : 'padrao'),
        ia_prompt: isSemIA ? null : (body.ia_prompt_modo === 'personalizado' && body.ia_prompt ? String(body.ia_prompt) : null),
        ia_horarios: isSemIA ? null : body.ia_horarios,
        ia_dias_resposta: isSemIA ? null : body.ia_dias_resposta,
        ia_instagram: isSemIA ? null : body.ia_instagram,
        ia_endereco: isSemIA ? null : body.ia_endereco,
        notificacao_modo: isSemIA ? null : (body.notificacao_modo || "loja_fixo"),
        notificacao_whatsapp: isSemIA ? null : (body.notificacao_modo === 'roleta' ? null : (body.notificacao_whatsapp ? String(body.notificacao_whatsapp).trim() : null)),
        notificacao_vendedores: isSemIA ? null : (body.notificacao_modo === 'roleta' ? (Array.isArray(body.notificacao_vendedores) && body.notificacao_vendedores.length > 0 ? body.notificacao_vendedores : null) : null),
        notificacao_instancia_nome: isSemIA ? null : (body.notificacao_modo === 'instancia_fixa' ? (body.notificacao_instancia_nome ? String(body.notificacao_instancia_nome).trim() : null) : null),
        notificacao_instancia_token: isSemIA ? null : (body.notificacao_modo === 'instancia_fixa' ? (body.notificacao_instancia_token ? String(body.notificacao_instancia_token).trim() : null) : null),
        ia_ativa: isSemIA ? false : (body.ia_ativa !== undefined ? Boolean(body.ia_ativa) : false),
        ia_falar_assistente_virtual: isSemIA ? false : (body.ia_falar_assistente_virtual !== undefined ? Boolean(body.ia_falar_assistente_virtual) : true),
        ia_numeros_teste: isSemIA ? null : (body.ia_numeros_teste || body.numeros_teste || null),
        openai_token: isSemIA ? null : (body.openai_token || body.llm_api_key || null),
        llm_api_key: isSemIA ? null : (body.openai_token || body.llm_api_key || null),
        'gpt-4o-mini': isSemIA ? null : (body['gpt-4o-mini'] !== undefined ? body['gpt-4o-mini'] : (body.gpt_4o_mini || null)),
        'gpt-4.1-mini': isSemIA ? null : (body['gpt-4.1-mini'] !== undefined ? body['gpt-4.1-mini'] : (body.gpt_4_1_mini || null)),
        'gpt-4o': isSemIA ? null : (body['gpt-4o'] !== undefined ? body['gpt-4o'] : (body.gpt_4o || null)),
        'gpt-5.4': isSemIA ? null : (body['gpt-5.4'] !== undefined ? body['gpt-5.4'] : (body.gpt_5_4 || null)),
        'gpt-5.4-mini': isSemIA ? null : (body['gpt-5.4-mini'] !== undefined ? body['gpt-5.4-mini'] : (body.gpt_5_4_mini || null)),
        followup_config: isSemIA ? null : (body.followup_config !== undefined ? (typeof body.followup_config === 'object' && body.followup_config !== null ? JSON.stringify(body.followup_config) : body.followup_config) : null),
        followup_modo: isSemIA ? null : (body.followup_modo || 'ia_contextual'),
        estoque_sync_config: body.estoque_sync_config !== undefined ? (typeof body.estoque_sync_config === 'object' && body.estoque_sync_config !== null ? JSON.stringify(body.estoque_sync_config) : body.estoque_sync_config) : null,
      })

      if (nocoClient?.Id) {
        // Criar funil padrão e 8 etapas no NocoDB
        await criarFunilPadraoNocoDB(nocoClient.Id)

        // Gerar e salvar o prompt oficial preenchido automaticamente (somente clientes com IA)
        if (!isSemIA) {
          try {
            const { syncClientePrompt } = await import('@/lib/ia/prompt-builder')
            await syncClientePrompt(nocoClient.Id)
          } catch (promptErr) {
            console.warn("Aviso ao gerar ia_prompt na criação do cliente:", promptErr)
          }
        }
      }
    } catch (nocoErr) {
      console.error("Erro ao criar cliente no NocoDB:", nocoErr)
    }

    // 2. Tentar criar no Supabase para compatibilidade legada
    let dbData: any = null
    try {
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      )

      // Criar o usuário Auth no Supabase
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })

      if (authData?.user) {
        const { data: insertedDb, error: dbError } = await supabaseAdmin
          .from('sistema-dash-ia_clientes')
          .insert([
            {
              auth_user_id: authData.user.id,
              nome,
              slug,
              email,
              tabela_leads: isSemIA ? 'semia_contatos' : tabela_leads,
              tabela_bloqueios: isSemIA ? null : tabela_bloqueios,
              tabela_memoria: isSemIA ? null : tabela_memoria,
              tabela_estoque: tabela_estoque || null,
              supabase_url: isSemIA ? null : supabase_url,
              supabase_anon_key: isSemIA ? null : supabase_anon_key,
              supabase_service_role_key: isSemIA ? null : supabase_service_role_key,
              whatsapp_token: whatsapp_token || null,
              tipo_atendimento: isSemIA ? 'sem_ia' : 'com_ia',
              nome_instancia: nome_instancia || null,
              active: true
            }
          ])
          .select()
          .single()

        dbData = insertedDb

        if (insertedDb?.id) {
          await criarFunilPadrao(insertedDb.id, supabaseAdmin)
        }
      }
    } catch (sbErr) {
      console.warn("Aviso: criação legada no Supabase não foi concluída:", sbErr)
    }

    // Se criou no NocoDB ou Supabase, sucesso
    const finalClient = nocoClient || dbData
    if (!finalClient) {
      return NextResponse.json({ error: "Falha ao criar cliente no sistema" }, { status: 400 })
    }

    // 4. Se houver nome_instancia, vincular com o token real da Uazapi (SEM duplicar na Uazapi)
    //    E se for cliente Com IA, configura automaticamente o webhook oficial da IA Concessionária.
    //    (A sincronização das 21 etiquetas padrão é feita manualmente no painel após o WhatsApp
    //    terminar de carregar as etiquetas antigas do aparelho, evitando colisão de IDs na Uazapi.)
    const clientIdRef = nocoClient?.Id || dbData?.id
    let webhookConfigured = false
    if (nome_instancia && clientIdRef) {
      try {
        const {
          syncOrLinkUazapiInstance,
          configureUazapiWebhook,
          IA_CONCESSIONARIA_WEBHOOK_URL,
        } = await import('@/lib/wacloud/uazapi')
        const linkedInst = await syncOrLinkUazapiInstance(nome_instancia, clientIdRef)

        const resolvedToken = String(whatsapp_token || linkedInst?.token || '').trim()
        if (!isSemIA && resolvedToken) {
          const whResult = await configureUazapiWebhook(resolvedToken, IA_CONCESSIONARIA_WEBHOOK_URL)
          webhookConfigured = whResult.ok
          if (!whResult.ok) {
            console.warn("Aviso ao configurar webhook IA na criação do cliente:", whResult.data)
          }
        }

        // Supabase sync fallback
        try {
          const { getWacloudSupabaseAdmin } = await import('@/lib/wacloud/supabase')
          const wacloudAdmin = getWacloudSupabaseAdmin()
          const { data: existingInst } = await wacloudAdmin
            .from('wacloud_instancias')
            .select('id')
            .eq('nome_instancia', nome_instancia)
            .maybeSingle()

          if (existingInst) {
            await wacloudAdmin
              .from('wacloud_instancias')
              .update({ cliente_id: clientIdRef, ativo: true })
              .eq('nome_instancia', nome_instancia)
          }
        } catch (_) {}
      } catch (linkErr) {
        console.warn("Aviso ao vincular wacloud_instancias:", linkErr)
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: finalClient,
        webhook_configured: webhookConfigured,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error("Server Error:", error)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}
