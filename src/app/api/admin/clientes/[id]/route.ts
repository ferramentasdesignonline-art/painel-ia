import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"

export async function GET(request: Request, { params }: { params: { id: string } }) {
  // 1. Tenta buscar no NocoDB
  try {
    const client = await getNocoDBClienteById(params.id)
    if (client) {
      return NextResponse.json(client)
    }
  } catch (err) {
    console.warn("Erro ao buscar cliente no NocoDB:", err)
  }

  // 2. Fallback Supabase
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data, error } = await supabaseAdmin
    .from('sistema-dash-ia_clientes')
    .select('*')
    .eq('id', params.id)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: "Cliente não encontrado" }, { status: 404 })
  }

  return NextResponse.json(data)
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = await request.json()
    const { 
      nome, 
      slug, 
      email, 
      tabela_leads, 
      tabela_bloqueios, 
      tabela_memoria,
      tabela_estoque,
      supabase_url,
      whatsapp_token,
      tipo_atendimento,
      nome_instancia,
      modulo_bancos_habilitado,
      credere_store_id,
      config_simulacao,
      js_simulacao_credere,
      ia_nome,
      ia_horarios,
      ia_instagram,
      ia_endereco,
      notificacao_modo,
      notificacao_whatsapp,
      notificacao_vendedores,
      notificacao_instancia_nome,
      notificacao_instancia_token,
      ia_ativa,
      ia_autorizada,
      ia_ativacao_solicitada,
      ia_falar_assistente_virtual,
      ia_numeros_teste,
      numeros_teste,
      openai_token,
      llm_api_key,
      ia_dias_resposta,
      followup_config,
      followup_modo,
      estoque_sync_config,
    } = body

    const updatePayload: any = {
      nome,
      slug,
      email,
      tabela_leads: tipo_atendimento === 'sem_ia' ? 'semia_contatos' : tabela_leads,
      tabela_bloqueios: tipo_atendimento === 'sem_ia' ? null : tabela_bloqueios,
      tabela_memoria: tipo_atendimento === 'sem_ia' ? null : tabela_memoria,
      tabela_estoque,
    }
    if (supabase_url !== undefined) updatePayload.supabase_url = supabase_url
    if (whatsapp_token !== undefined) updatePayload.whatsapp_token = whatsapp_token
    if (tipo_atendimento !== undefined) updatePayload.tipo_atendimento = tipo_atendimento
    if (nome_instancia !== undefined) updatePayload.nome_instancia = nome_instancia
    if (body.whatsapp_instancia !== undefined) updatePayload.whatsapp_instancia = body.whatsapp_instancia
    if (body.whatsapp_provider !== undefined) updatePayload.whatsapp_provider = body.whatsapp_provider
    if (body.whatsapp_api_url !== undefined) updatePayload.whatsapp_api_url = body.whatsapp_api_url
    if (modulo_bancos_habilitado !== undefined) updatePayload.modulo_bancos_habilitado = Boolean(modulo_bancos_habilitado)
    if (credere_store_id !== undefined) updatePayload.credere_store_id = credere_store_id ? String(credere_store_id) : null
    if (ia_nome !== undefined) updatePayload.ia_nome = ia_nome
    if (body.ia_site !== undefined) updatePayload.ia_site = body.ia_site ? String(body.ia_site).trim() : null
    if (body.ia_prompt_modo !== undefined) updatePayload.ia_prompt_modo = body.ia_prompt_modo === 'personalizado' ? 'personalizado' : 'padrao'
    if (body.ia_prompt !== undefined && body.ia_prompt_modo === 'personalizado') {
      updatePayload.ia_prompt = body.ia_prompt ? String(body.ia_prompt) : null
    }
    if (ia_falar_assistente_virtual !== undefined) updatePayload.ia_falar_assistente_virtual = Boolean(ia_falar_assistente_virtual)
    if (ia_horarios !== undefined) updatePayload.ia_horarios = typeof ia_horarios === 'object' ? JSON.stringify(ia_horarios) : ia_horarios
    if (ia_dias_resposta !== undefined) updatePayload.ia_dias_resposta = typeof ia_dias_resposta === 'object' ? JSON.stringify(ia_dias_resposta) : ia_dias_resposta
    if (ia_instagram !== undefined) updatePayload.ia_instagram = ia_instagram
    if (ia_endereco !== undefined) updatePayload.ia_endereco = typeof ia_endereco === 'object' ? JSON.stringify(ia_endereco) : ia_endereco
    if (notificacao_modo !== undefined) {
      if (notificacao_modo === 'roleta') {
        updatePayload.notificacao_modo = 'roleta'
        updatePayload.notificacao_whatsapp = null
        updatePayload.notificacao_instancia_nome = null
        updatePayload.notificacao_instancia_token = null
        if (Array.isArray(notificacao_vendedores) && notificacao_vendedores.length > 0) {
          updatePayload.notificacao_vendedores = JSON.stringify(notificacao_vendedores)
        } else if (typeof notificacao_vendedores === 'string' && notificacao_vendedores.trim() !== '' && notificacao_vendedores !== '[]' && notificacao_vendedores !== 'null') {
          updatePayload.notificacao_vendedores = notificacao_vendedores
        } else {
          updatePayload.notificacao_vendedores = null
        }
      } else if (notificacao_modo === 'loja_fixo') {
        updatePayload.notificacao_modo = 'loja_fixo'
        updatePayload.notificacao_whatsapp = notificacao_whatsapp ? String(notificacao_whatsapp).trim() : null
        updatePayload.notificacao_vendedores = null
        updatePayload.notificacao_instancia_nome = null
        updatePayload.notificacao_instancia_token = null
      } else if (notificacao_modo === 'instancia_fixa') {
        updatePayload.notificacao_modo = 'instancia_fixa'
        updatePayload.notificacao_whatsapp = notificacao_whatsapp ? String(notificacao_whatsapp).trim() : null
        updatePayload.notificacao_vendedores = null
        const instNome = (body.notificacao_instancia_nome !== undefined ? body.notificacao_instancia_nome : notificacao_instancia_nome)
        const instToken = (body.notificacao_instancia_token !== undefined ? body.notificacao_instancia_token : notificacao_instancia_token)
        updatePayload.notificacao_instancia_nome = instNome ? String(instNome).trim() : null
        updatePayload.notificacao_instancia_token = instToken ? String(instToken).trim() : null
      } else {
        updatePayload.notificacao_modo = null
        updatePayload.notificacao_whatsapp = null
        updatePayload.notificacao_vendedores = null
        updatePayload.notificacao_instancia_nome = null
        updatePayload.notificacao_instancia_token = null
      }
    } else {
      if (notificacao_whatsapp !== undefined) updatePayload.notificacao_whatsapp = notificacao_whatsapp ? String(notificacao_whatsapp).trim() : null
      if (notificacao_vendedores !== undefined) {
        if (Array.isArray(notificacao_vendedores) && notificacao_vendedores.length > 0) {
          updatePayload.notificacao_vendedores = JSON.stringify(notificacao_vendedores)
        } else if (typeof notificacao_vendedores === 'string' && notificacao_vendedores.trim() !== '' && notificacao_vendedores !== '[]' && notificacao_vendedores !== 'null') {
          updatePayload.notificacao_vendedores = notificacao_vendedores
        } else {
          updatePayload.notificacao_vendedores = null
        }
      }
      if (body.notificacao_instancia_nome !== undefined || notificacao_instancia_nome !== undefined) {
        const instNome = body.notificacao_instancia_nome !== undefined ? body.notificacao_instancia_nome : notificacao_instancia_nome
        updatePayload.notificacao_instancia_nome = instNome ? String(instNome).trim() : null
      }
      if (body.notificacao_instancia_token !== undefined || notificacao_instancia_token !== undefined) {
        const instToken = body.notificacao_instancia_token !== undefined ? body.notificacao_instancia_token : notificacao_instancia_token
        updatePayload.notificacao_instancia_token = instToken ? String(instToken).trim() : null
      }
    }
    if (ia_ativa !== undefined) updatePayload.ia_ativa = Boolean(ia_ativa)
    if (ia_autorizada !== undefined) updatePayload.ia_autorizada = Boolean(ia_autorizada)
    if (ia_ativacao_solicitada !== undefined) updatePayload.ia_ativacao_solicitada = Boolean(ia_ativacao_solicitada)
    if (ia_numeros_teste !== undefined || numeros_teste !== undefined) {
      const rawNum = ia_numeros_teste !== undefined ? ia_numeros_teste : numeros_teste
      updatePayload.ia_numeros_teste = typeof rawNum === 'object' ? JSON.stringify(rawNum) : (rawNum ? String(rawNum) : null)
    }
    if (openai_token !== undefined || llm_api_key !== undefined) {
      const tokenVal = openai_token !== undefined ? openai_token : llm_api_key
      updatePayload.openai_token = tokenVal
      updatePayload.llm_api_key = tokenVal
    }
    if (body['gpt-4o-mini'] !== undefined || body.gpt_4o_mini !== undefined) {
      updatePayload['gpt-4o-mini'] = body['gpt-4o-mini'] !== undefined ? body['gpt-4o-mini'] : body.gpt_4o_mini
    }
    if (body['gpt-4.1-mini'] !== undefined || body.gpt_4_1_mini !== undefined) {
      updatePayload['gpt-4.1-mini'] = body['gpt-4.1-mini'] !== undefined ? body['gpt-4.1-mini'] : body.gpt_4_1_mini
    }
    if (body['gpt-4o'] !== undefined || body.gpt_4o !== undefined) {
      updatePayload['gpt-4o'] = body['gpt-4o'] !== undefined ? body['gpt-4o'] : body.gpt_4o
    }
    if (body['gpt-5.4'] !== undefined || body.gpt_5_4 !== undefined) {
      updatePayload['gpt-5.4'] = body['gpt-5.4'] !== undefined ? body['gpt-5.4'] : body.gpt_5_4
    }
    if (body['gpt-5.4-mini'] !== undefined || body.gpt_5_4_mini !== undefined) {
      updatePayload['gpt-5.4-mini'] = body['gpt-5.4-mini'] !== undefined ? body['gpt-5.4-mini'] : body.gpt_5_4_mini
    }
    if (config_simulacao !== undefined) {
      let finalJsonStr: string | null = null;
      if (config_simulacao) {
        if (typeof config_simulacao === 'string' && config_simulacao.includes('"simulation"')) {
          finalJsonStr = config_simulacao;
        } else {
          const { generateN8nSimulationJson } = await import('@/lib/credere/simulation-template');
          finalJsonStr = generateN8nSimulationJson(config_simulacao);
        }
      }
      updatePayload.config_simulacao = finalJsonStr;
    }
    if (js_simulacao_credere !== undefined) {
      updatePayload.js_simulacao_credere = js_simulacao_credere ? String(js_simulacao_credere) : null;
    }
    if (body.modulo_zinix_habilitado !== undefined) {
      updatePayload.modulo_zinix_habilitado = Boolean(body.modulo_zinix_habilitado);
    }
    if (body.id_loja_zinix !== undefined) {
      updatePayload.id_loja_zinix = body.id_loja_zinix ? String(body.id_loja_zinix).trim() : null;
    }
    if (body.js_simulacao_zinix !== undefined) {
      updatePayload.js_simulacao_zinix = body.js_simulacao_zinix ? String(body.js_simulacao_zinix) : null;
    }

    if (followup_config !== undefined) {
      updatePayload.followup_config = typeof followup_config === 'object' && followup_config !== null
        ? JSON.stringify(followup_config)
        : (followup_config || null)
    }
    if (followup_modo !== undefined) {
      updatePayload.followup_modo = followup_modo || 'ia_contextual'
    }
    if (estoque_sync_config !== undefined) {
      updatePayload.estoque_sync_config = typeof estoque_sync_config === 'object' && estoque_sync_config !== null
        ? JSON.stringify(estoque_sync_config)
        : (estoque_sync_config || null)
    }

    // 1. Atualizar no NocoDB
    try {
      await updateNocoDBCliente(params.id, updatePayload)
    } catch (nocoErr) {
      console.warn("Aviso ao atualizar cliente no NocoDB:", nocoErr)
    }

    // 1B. Atualizar automaticamente o ia_prompt com os dados cadastrais + estoque exclusivo do cliente
    if (tipo_atendimento !== 'sem_ia') {
      try {
        const { syncClientePrompt } = await import('@/lib/ia/prompt-builder')
        await syncClientePrompt(params.id, {
          overrideModo:
            body.ia_prompt_modo === 'personalizado'
              ? 'personalizado'
              : body.ia_prompt_modo === 'padrao'
              ? 'padrao'
              : undefined,
          overridePrompt:
            body.ia_prompt_modo === 'personalizado' && body.ia_prompt !== undefined
              ? body.ia_prompt
              : undefined,
        })
      } catch (promptErr) {
        console.warn("Aviso ao atualizar ia_prompt na edição do cliente:", promptErr)
      }
    }

    // 2. Se houver nome_instancia, garante vínculo e token real da Uazapi sem duplicar
    if (nome_instancia) {
      try {
        const { syncOrLinkUazapiInstance } = await import('@/lib/wacloud/uazapi')
        const linked = await syncOrLinkUazapiInstance(nome_instancia, params.id)
        if (whatsapp_token && linked?.id) {
          const { updateWacloudInstancia } = await import('@/lib/nocodb/wacloud')
          await updateWacloudInstancia(linked.id, { token: whatsapp_token })
        }
      } catch (instErr) {
        console.warn("Aviso ao sincronizar instância na edição:", instErr)
      }
    }

    // 3. Atualizar no Supabase (se registro existir)
    try {
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { autoRefreshToken: false, persistSession: false } }
      )

      await supabaseAdmin
        .from('sistema-dash-ia_clientes')
        .update(updatePayload)
        .eq('id', params.id)
    } catch (sbErr) {
      console.warn("Aviso ao atualizar cliente no Supabase:", sbErr)
    }

    return NextResponse.json({ success: true })
  } catch (e: any) {
    console.error("Erro ao atualizar cliente:", e)
    return NextResponse.json({ error: e.message || "Erro interno" }, { status: 500 })
  }
}
