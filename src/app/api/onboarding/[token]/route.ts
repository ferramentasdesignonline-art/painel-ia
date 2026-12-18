import { NextResponse } from "next/server"
import { getNocoDBOnboardingByToken, updateNocoDBOnboarding } from "@/lib/nocodb/sistema"
import { WACLOUD_CONFIG } from "@/lib/wacloud/config"

export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: { token: string } }) {
  try {
    const onboarding = await getNocoDBOnboardingByToken(params.token)
    if (!onboarding) {
      return NextResponse.json({ error: "Onboarding não encontrado ou expirado" }, { status: 404 })
    }

    return NextResponse.json({ onboarding })
  } catch (err: any) {
    console.error("Erro ao buscar onboarding por token:", err)
    return NextResponse.json({ error: "Erro interno" }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: { token: string } }) {
  try {
    const onboarding = await getNocoDBOnboardingByToken(params.token)
    if (!onboarding) {
      return NextResponse.json({ error: "Onboarding não encontrado" }, { status: 404 })
    }

    const body = await request.json()
    const { action } = body

    // 0. Salvar progresso parcial por etapa (para o cliente retomar de onde parou)
    if (action === "save_progress") {
      let currentDados: Record<string, any> = {}
      try {
        currentDados =
          typeof onboarding.respostas_json === "string"
            ? JSON.parse(onboarding.respostas_json || "{}")
            : onboarding.respostas_json || {}
      } catch {
        currentDados = {}
      }

      const mergedDados = {
        ...currentDados,
        ...(body.dados && typeof body.dados === "object" ? body.dados : {}),
        ...(body.step_atual !== undefined ? { step_atual: body.step_atual } : {}),
      }

      const patchPayload: Record<string, any> = {
        respostas_json: JSON.stringify(mergedDados),
      }
      if (body.instancia_whatsapp) patchPayload.instancia_whatsapp = String(body.instancia_whatsapp)
      if (body.token_whatsapp) patchPayload.token_whatsapp = String(body.token_whatsapp)
      if (body.numero_whatsapp) patchPayload.numero_whatsapp = String(body.numero_whatsapp)

      await updateNocoDBOnboarding(onboarding.id, patchPayload)
      return NextResponse.json({ success: true, step_atual: mergedDados.step_atual })
    }

    // 0b. Adicionar veículo manual no estoque durante o onboarding
    if (action === "add_estoque_manual") {
      const instancia = String(
        body.instancia || onboarding.instancia_whatsapp || ""
      ).trim()
      if (!instancia) {
        return NextResponse.json(
          { error: "Conecte o WhatsApp na Etapa 2 antes de cadastrar veículos." },
          { status: 400 }
        )
      }
      const v = body.veiculo || {}
      if (!v.marca || !v.modelo) {
        return NextResponse.json(
          { error: "Marca e modelo são obrigatórios." },
          { status: 400 }
        )
      }
      const TABLE_ESTOQUE = process.env.NOCODB_TABLE_ESTOQUE || "m9udtapg7mx4jrh"
      const NOCODB_URL = (
        process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
      ).replace(/\/$/, "")
      const NOCODB_TOKEN =
        process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

      const resEst = await fetch(`${NOCODB_URL}/api/v2/tables/${TABLE_ESTOQUE}/records`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xc-token": NOCODB_TOKEN,
        },
        body: JSON.stringify({
          instancia,
          chave_externa: `manual-${Date.now()}`,
          tipo: v.tipo || "Carro",
          marca: String(v.marca).trim(),
          modelo: String(v.modelo).trim(),
          versao: String(v.versao || "").trim(),
          ano: String(v.ano || "").trim(),
          cor: String(v.cor || "").trim(),
          quilometragem: v.quilometragem ? Number(String(v.quilometragem).replace(/\D/g, "")) : null,
          combustivel: String(v.combustivel || "").trim(),
          cambio: String(v.cambio || "").trim(),
          valor_venda: v.valor_venda
            ? Number(String(v.valor_venda).replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", "."))
            : null,
          fotos: JSON.stringify(
            Array.isArray(v.fotos)
              ? v.fotos
              : typeof v.fotos === "string" && v.fotos.trim()
                ? v.fotos.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
                : []
          ),
          opcionais: JSON.stringify(
            Array.isArray(v.opcionais)
              ? v.opcionais
              : typeof v.opcionais === "string" && v.opcionais.trim()
                ? v.opcionais.split(",").map((s: string) => s.trim()).filter(Boolean)
                : []
          ),
          origem: "crm_proprio",
        }),
      })
      if (!resEst.ok) {
        return NextResponse.json({ error: "Erro ao salvar veículo no estoque." }, { status: 500 })
      }
      const created = await resEst.json().catch(() => ({}))
      return NextResponse.json({ success: true, veiculo: created })
    }

    // 0c. Testar e sincronizar prévia de estoque de sistema externo no onboarding
    if (action === "sync_estoque_preview") {
      const { fetchInventoryByConnector } = await import("@/lib/estoque/connectors")
      const cfg = body.config || {}
      const list = await fetchInventoryByConnector(cfg)
      return NextResponse.json({
        success: true,
        total: list.length,
        veiculos: list.slice(0, 12),
      })
    }

    // 0d. Garantir/criar loja bancária na Etapa 6 do onboarding
    if (action === "ensure_zinix_store") {
      const { ensureBankingLegalEntity } = await import("@/lib/zinix/api")
      const cnpjLimpo = String(body.cnpj || "").replace(/\D/g, "")
      const nomeLoja = String(body.nome || onboarding.nome_cliente || "").trim()
      if (cnpjLimpo.length !== 14) {
        return NextResponse.json(
          { error: "Informe um CNPJ válido (14 dígitos) na Etapa 1 para conectar os bancos." },
          { status: 400 }
        )
      }
      const resLoja = await ensureBankingLegalEntity({ cnpj: cnpjLimpo, nome: nomeLoja })
      if (!resLoja?.id) {
        return NextResponse.json(
          { error: "Não foi possível criar/vincular a loja bancária. Verifique o CNPJ." },
          { status: 400 }
        )
      }
      return NextResponse.json({ success: true, id_loja_zinix: resLoja.id })
    }

    // 1. Ação para gerar Instância e Código de Pareamento (Pairing Code via telefone)
    if (action === "create_instance" || action === "connect_phone") {
      const { nome_instancia, phone, token: existingToken } = body
      const cleanInst = String(nome_instancia || onboarding.instancia_whatsapp || "").trim()

      if (!cleanInst && !existingToken) {
        return NextResponse.json({ error: "Nome da instância é obrigatório" }, { status: 400 })
      }

      const rawDigits = String(phone || "").replace(/\D/g, "")
      if (!rawDigits || rawDigits.length < 10) {
        return NextResponse.json(
          { error: "Informe um número de WhatsApp válido com DDD (ex: 11 99999-9999)." },
          { status: 400 }
        )
      }
      const phoneWithDdi =
        rawDigits.startsWith("55") && rawDigits.length >= 12 ? rawDigits : `55${rawDigits}`

      let instanceToken = existingToken ? String(existingToken).trim() : ""
      let alreadyConnected = false

      if (body.force_recreate && instanceToken) {
        await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance`, {
          method: "DELETE",
          headers: { Accept: "application/json", token: instanceToken },
          cache: "no-store",
        }).catch(() => {})
        instanceToken = ""
      }

      if (!instanceToken) {
        const {
          fetchAllUazapiInstances,
          createWacloudInstance,
          configureUazapiWebhook,
          IA_CONCESSIONARIA_WEBHOOK_URL,
        } = await import("@/lib/wacloud/uazapi")

        // Verifica se a instância já existe na Uazapi para não duplicar
        const allUaz = await fetchAllUazapiInstances()
        const found = allUaz.find(
          (u: any) => String(u?.name || "").trim().toLowerCase() === cleanInst.toLowerCase()
        )

        if (found?.token) {
          instanceToken = found.token
          alreadyConnected = found.status === "connected"
          // Garante o webhook padrão da IA Concessionária
          await configureUazapiWebhook(instanceToken, IA_CONCESSIONARIA_WEBHOOK_URL).catch(() => {})
        } else {
          const result = await createWacloudInstance(
            cleanInst,
            undefined,
            IA_CONCESSIONARIA_WEBHOOK_URL
          )
          instanceToken = result?.instance?.token || ""
        }
      }

      if (!instanceToken) {
        return NextResponse.json(
          { error: "Não foi possível obter o token da instância na Uazapi." },
          { status: 500 }
        )
      }

      if (alreadyConnected) {
        await updateNocoDBOnboarding(onboarding.token || params.token, {
          instancia_whatsapp: cleanInst,
          whatsapp_conectado: true,
        })
        return NextResponse.json({
          success: true,
          token: instanceToken,
          paircode: null,
          connected: true,
        })
      }

      // Solicita o Código de Pareamento (Pairing Code) na Uazapi passando { phone }
      const connectRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/connect`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          token: instanceToken,
        },
        body: JSON.stringify({ phone: phoneWithDdi }),
        cache: "no-store",
      })

      const connectData = await connectRes.json().catch(() => null)
      const isConnectedNow = Boolean(
        connectData?.connected ||
        connectData?.status?.connected ||
        connectData?.instance?.status === "connected"
      )

      const paircode =
        connectData?.instance?.paircode ||
        connectData?.paircode ||
        connectData?.pairingCode ||
        connectData?.code ||
        null

      let finalToken = instanceToken
      let finalPaircode = paircode
      let finalConnected = isConnectedNow

      if (!connectRes.ok && !finalPaircode && !finalConnected) {
        console.warn("[Onboarding] Uazapi /instance/connect falhou, recriando instância limpa:", connectRes.status)
        try {
          await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance`, {
            method: "DELETE",
            headers: { Accept: "application/json", token: instanceToken },
            cache: "no-store",
          }).catch(() => {})

          const reinitRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/init`, {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              admintoken: WACLOUD_CONFIG.uazapiAdminToken,
            },
            body: JSON.stringify({ name: cleanInst }),
            cache: "no-store",
          })
          const reinitData = await reinitRes.json().catch(() => null)
          const freshToken = reinitData?.token || reinitData?.instance?.token
          if (reinitRes.ok && freshToken) {
            finalToken = freshToken
            const retryRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/connect`, {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                token: finalToken,
              },
              body: JSON.stringify({ phone: phoneWithDdi }),
              cache: "no-store",
            })
            const retryData = await retryRes.json().catch(() => null)
            finalConnected = Boolean(
              retryData?.connected ||
              retryData?.status?.connected ||
              retryData?.instance?.status === "connected"
            )
            finalPaircode =
              retryData?.instance?.paircode ||
              retryData?.paircode ||
              retryData?.pairingCode ||
              retryData?.code ||
              null
          }
        } catch (retryErr) {
          console.error("[Onboarding] Erro ao recriar instância:", retryErr)
        }
      }

      if (!finalPaircode && !finalConnected) {
        console.error("[Onboarding] Uazapi /instance/connect erro:", connectRes.status, connectData)
        return NextResponse.json(
          {
            error:
              connectData?.message ||
              connectData?.error ||
              "Não foi possível gerar o código de conexão. Confira o número digitado e tente novamente.",
          },
          { status: 400 }
        )
      }

      await updateNocoDBOnboarding(onboarding.token || params.token, {
        instancia_whatsapp: cleanInst,
        ...(finalConnected ? { whatsapp_conectado: true } : {}),
      })

      return NextResponse.json({
        success: true,
        token: finalToken,
        paircode: finalPaircode,
        connected: finalConnected,
        phone: phoneWithDdi,
      })
    }

    // 2. Ação para checar status da conexão
    if (action === "check_status") {
      const { token: instToken } = body
      if (!instToken) {
        return NextResponse.json({ error: "Token não fornecido" }, { status: 400 })
      }

      const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/status`, {
        method: "GET",
        headers: { Accept: "application/json", token: instToken },
      })
      const data = await res.json()
      const connected = Boolean(data?.status?.connected)
      const ownerPhone =
        data?.instance?.owner ||
        data?.status?.jid?.split("@")?.[0] ||
        null

      if (connected) {
        await updateNocoDBOnboarding(onboarding.token || params.token, {
          whatsapp_conectado: true,
        })
      }

      return NextResponse.json({
        connected,
        owner: ownerPhone ? String(ownerPhone).replace(/\D/g, "") : null,
        raw: data,
      })
    }

    // 3. Ação para submeter o formulário completo e provisionar o cliente automaticamente
    if (action === "submit") {
      const {
        nome_empresa,
        razao_social,
        cnpj,
        email_acesso,
        senha_acesso,
        nome_ia,
        instagram,
        site,
        falar_assistente_virtual = true,
        endereco,
        horarios,
        ia_dias_resposta,
        notificacao_modo = "loja_fixo",
        notificacao_whatsapps_fixos,
        notificacao_vendedores,
        followup_config,
        ia_numeros_teste,
        instancia_whatsapp,
        whatsapp_token,
        whatsapp_conectado,
        whatsapp_numero_conectado,
        ativar_modulo_bancario = true,
        simulacao_resposta_cliente = "bancos_aprovados",
        sistema_estoque = "crm_proprio",
      } = body

      if (!nome_empresa?.trim()) {
        return NextResponse.json({ error: "Nome fantasia da concessionária é obrigatório." }, { status: 400 })
      }
      if (!email_acesso?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email_acesso).trim())) {
        return NextResponse.json({ error: "E-mail válido para acesso ao painel é obrigatório." }, { status: 400 })
      }
      if (!senha_acesso?.trim() || String(senha_acesso).trim().length < 6) {
        return NextResponse.json({ error: "A senha de acesso ao painel deve ter no mínimo 6 caracteres." }, { status: 400 })
      }
      if (!whatsapp_conectado) {
        return NextResponse.json({ error: "É obrigatório conectar o WhatsApp para concluir." }, { status: 400 })
      }
      if (!nome_ia?.trim()) {
        return NextResponse.json({ error: "Nome da atendente IA é obrigatório." }, { status: 400 })
      }
      if (!instagram?.trim()) {
        return NextResponse.json({ error: "Instagram da concessionária é obrigatório." }, { status: 400 })
      }

      // Validação dos avisos (e trava contra repetir o mesmo número conectado na Uazapi)
      const normDigits = (val: string) => {
        const d = String(val || "").replace(/\D/g, "")
        return d.startsWith("55") && d.length >= 12 ? d.slice(2) : d
      }
      const connectedDigits = normDigits(whatsapp_numero_conectado || "")

      const fixosList: string[] = Array.isArray(notificacao_whatsapps_fixos)
        ? notificacao_whatsapps_fixos.map((n: any) => String(n || "").trim()).filter(Boolean)
        : []
      const vendedoresList: Array<{ nome: string; telefone: string }> = Array.isArray(notificacao_vendedores)
        ? notificacao_vendedores
            .map((v: any) => ({
              nome: String(v?.nome || "").trim(),
              telefone: String(v?.telefone || "").trim(),
            }))
            .filter((v) => v.nome || v.telefone)
        : []

      if (notificacao_modo === "roleta") {
        if (vendedoresList.length === 0 || vendedoresList.some((v) => normDigits(v.telefone).length < 10)) {
          return NextResponse.json({ error: "Cadastre pelo menos 1 vendedor com WhatsApp válido na roleta." }, { status: 400 })
        }
        if (connectedDigits && vendedoresList.some((v) => normDigits(v.telefone) === connectedDigits)) {
          return NextResponse.json(
            { error: "O número conectado na IA não pode ser usado nos avisos de vendedores. Informe um número diferente." },
            { status: 400 }
          )
        }
      } else if (notificacao_modo !== "instancia_fixa") {
        if (fixosList.length === 0 || fixosList.some((n) => normDigits(n).length < 10)) {
          return NextResponse.json({ error: "Informe pelo menos 1 WhatsApp válido para receber os avisos." }, { status: 400 })
        }
        if (connectedDigits && fixosList.some((n) => normDigits(n) === connectedDigits)) {
          return NextResponse.json(
            { error: "O número conectado na IA não pode ser o mesmo número dos avisos. Informe um telefone diferente." },
            { status: 400 }
          )
        }
      }

      const cleanEmail = String(email_acesso).trim().toLowerCase()
      const cleanNome = String(nome_empresa).trim()
      const slug = cleanNome
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "")

      const cleanInstancia = String(instancia_whatsapp || onboarding.instancia_whatsapp || slug).trim()

      // Limita Follow-up a no máximo 5 etapas
      const sanitizedFollowup = followup_config
        ? {
            ativo: followup_config.ativo !== false,
            nao_enviar_madrugada: followup_config.nao_enviar_madrugada !== false,
            etapas: (Array.isArray(followup_config.etapas) ? followup_config.etapas : [])
              .slice(0, 5)
              .map((e: any, idx: number) => ({
                ...e,
                id: e.id || `fu-${idx + 1}`,
                ordem: idx + 1,
                tempo_valor: Math.max(1, Number(e.tempo_valor) || 1),
                tempo_unidade: e.tempo_unidade || "horas",
                tipo_mensagem: e.tipo_mensagem || "ia_contextual",
              })),
          }
        : null

      const testNumbers: string[] = Array.isArray(ia_numeros_teste) && ia_numeros_teste.length > 0
        ? ia_numeros_teste.map((n: any) => String(n).trim()).filter(Boolean)
        : ["(11) 93915-1925"]

      // 3A. Criar loja bancária automaticamente (100% white-label) se CNPJ informado
      let idLojaBancaria: string | null = null
      const cnpjDigits = String(cnpj || "").replace(/\D/g, "")
      if (ativar_modulo_bancario && cnpjDigits.length === 14) {
        try {
          const { ensureBankingLegalEntity } = await import("@/lib/zinix/api")
          idLojaBancaria = await ensureBankingLegalEntity({
            cnpj: cnpjDigits,
            legal_name: String(razao_social || cleanNome).trim(),
            trade_name: cleanNome,
            email: cleanEmail,
            phone: fixosList[0] ? normDigits(fixosList[0]) : undefined,
            address: endereco
              ? {
                  postal_code: String(endereco.cep || "").replace(/\D/g, "") || undefined,
                  street: endereco.rua || undefined,
                  number: endereco.numero || undefined,
                  complement: endereco.complemento || undefined,
                  district: endereco.bairro || undefined,
                  city: endereco.cidade || undefined,
                  state: endereco.estado || undefined,
                }
              : null,
          })
        } catch (bankErr) {
          console.warn("[Onboarding] Aviso ao criar/vincular loja bancária automática:", bankErr)
        }
      }

      // 3B. Criar cliente completo no NocoDB com tabelas unificadas fixas
      const { createNocoDBCliente, criarFunilPadraoNocoDB, updateNocoDBCliente } = await import("@/lib/nocodb/sistema")
      const { getJsSimulacaoPorModo } = await import("@/lib/zinix/js-templates")
      const { createClient } = await import("@supabase/supabase-js")

      let resolvedWhatsappToken = whatsapp_token ? String(whatsapp_token).trim() : null
      try {
        const { fetchAllUazapiInstances, configureUazapiWebhook, IA_CONCESSIONARIA_WEBHOOK_URL } = await import("@/lib/wacloud/uazapi")
        if (!resolvedWhatsappToken && cleanInstancia) {
          const allUaz = await fetchAllUazapiInstances()
          const found = allUaz.find((u: any) => String(u?.name || "").trim().toLowerCase() === cleanInstancia.toLowerCase())
          if (found?.token) resolvedWhatsappToken = found.token
        }
        if (resolvedWhatsappToken) {
          await configureUazapiWebhook(resolvedWhatsappToken, IA_CONCESSIONARIA_WEBHOOK_URL).catch(() => {})
        }
      } catch {}

      let instanciaFixaNome: string | null = null
      let instanciaFixaToken: string | null = null
      let instanciaFixaWhatsapp: string | null = null

      if (notificacao_modo === "instancia_fixa") {
        try {
          const { fetchAllUazapiInstances } = await import("@/lib/wacloud/uazapi")
          const allUaz = await fetchAllUazapiInstances()
          const daviInst =
            allUaz.find((u: any) => String(u?.name || "").trim().toLowerCase() === "davi") ||
            allUaz.find((u: any) => String(u?.name || "").trim().toLowerCase().includes("davi"))
          instanciaFixaNome = daviInst?.name || "davi"
          instanciaFixaToken = daviInst?.token || null

          const lojaInst = allUaz.find(
            (u: any) =>
              (resolvedWhatsappToken && u?.token === resolvedWhatsappToken) ||
              (cleanInstancia && String(u?.name || "").trim().toLowerCase() === cleanInstancia.toLowerCase())
          )
          const rawOwner = String(lojaInst?.owner || whatsapp_numero_conectado || "").replace(/\D/g, "")
          instanciaFixaWhatsapp = rawOwner
            ? rawOwner.startsWith("55") && rawOwner.length >= 12
              ? rawOwner.slice(2)
              : rawOwner
            : null
        } catch (uazErr) {
          console.warn("[Onboarding] Erro ao buscar instância Davi na Uazapi:", uazErr)
          instanciaFixaNome = "davi"
          instanciaFixaWhatsapp = connectedDigits || null
        }
      }

      const { syncClientePrompt, buildFollowupPrompt } = await import("@/lib/ia/prompt-builder")
      const initialPromptFollowup = buildFollowupPrompt({
        ia_nome: String(nome_ia).trim(),
        nome: cleanNome,
        followup_config: sanitizedFollowup,
      })

      const nocoClient = await createNocoDBCliente({
        nome: cleanNome,
        slug,
        cnpj: cnpjDigits || null,
        email: cleanEmail,
        senha: String(senha_acesso).trim(),
        active: true,
        tipo_atendimento: "com_ia",
        tabela_leads: "ia_concessionarias_leads",
        tabela_bloqueios: "ia_concessionarias_bloqueio_de_mensagens",
        tabela_memoria: "ia_concessionarias_memoria_mensagem",
        tabela_estoque: "ia_concessionarias_estoque",
        supabase_url: "nocodb",
        nome_instancia: cleanInstancia,
        whatsapp_instancia: cleanInstancia,
        whatsapp_token: resolvedWhatsappToken,
        ia_ativa: false,
        ia_autorizada: false, // Sempre inicia pausada por segurança
        ia_configurada: true,
        ia_nome: String(nome_ia).trim(),
        ia_instagram: String(instagram).trim(),
        ia_site: site ? String(site).trim() : null,
        ia_falar_assistente_virtual: Boolean(falar_assistente_virtual),
        ia_endereco: endereco || null,
        ia_horarios: horarios || null,
        ia_dias_resposta: ia_dias_resposta || null,
        notificacao_modo: notificacao_modo || "loja_fixo",
        ...(notificacao_modo === "instancia_fixa"
          ? {
              notificacao_instancia_nome: instanciaFixaNome,
              notificacao_instancia_token: instanciaFixaToken,
            }
          : {}),
        notificacao_whatsapp:
          notificacao_modo === "roleta"
            ? null
            : notificacao_modo === "instancia_fixa"
            ? instanciaFixaWhatsapp
            : fixosList.join(", "),
        notificacao_vendedores: notificacao_modo === "roleta" ? vendedoresList : null,
        followup_config: sanitizedFollowup,
        followup_modo: "ia_contextual",
        prompt_followup: initialPromptFollowup,
        ia_numeros_teste: testNumbers,
        modulo_zinix_habilitado: Boolean(ativar_modulo_bancario),
        id_loja_zinix: ativar_modulo_bancario ? idLojaBancaria : null,
        simulacao_resposta_cliente: ativar_modulo_bancario ? String(simulacao_resposta_cliente || "bancos_aprovados") : null,
        js_simulacao_zinix:
          ativar_modulo_bancario && idLojaBancaria
            ? getJsSimulacaoPorModo(String(simulacao_resposta_cliente || "bancos_aprovados"))
            : null,
      })

      const clientIdRef = nocoClient?.Id || nocoClient?.id

      if (clientIdRef) {
        await criarFunilPadraoNocoDB(clientIdRef).catch(() => {})

        // Gerar prompt oficial inicial + prompt_followup
        try {
          await syncClientePrompt(clientIdRef)
        } catch (promptErr) {
          console.error("[Onboarding] Erro ao sincronizar prompts iniciais:", promptErr)
        }

        // Criar usuário Auth no Supabase para login no painel
        try {
          const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!,
            { auth: { autoRefreshToken: false, persistSession: false } }
          )
          await supabaseAdmin.auth.admin.createUser({
            email: cleanEmail,
            password: String(senha_acesso).trim(),
            email_confirm: true,
          })
        } catch {}

        // 3C. Disparar webhook n8n para provisionar projeto/API OpenAI
        try {
          const origin = new URL(request.url).origin
          const secret = process.env.ONBOARDING_CALLBACK_SECRET || process.env.ESTOQUE_SYNC_SECRET || "autodesign-estoque-sync-2026"
          const callbackUrl = `${origin}/api/onboarding/openai-callback?secret=${encodeURIComponent(secret)}`
          const openaiRes = await fetch("https://n8n-webhook.vpsdesignonline.com.br/webhook/cria-api-openai-cliente", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cliente_id: clientIdRef,
              nome_empresa: cleanNome,
              slug,
              instancia: cleanInstancia,
              callback_url: callbackUrl,
            }),
          })
          if (openaiRes.ok) {
            const oaiData = await openaiRes.json().catch(() => null)
            const apiKey = oaiData?.openai_token || oaiData?.llm_api_key || oaiData?.api_key
            if (apiKey) {
              await updateNocoDBCliente(clientIdRef, {
                openai_token: String(apiKey).trim(),
                llm_api_key: String(apiKey).trim(),
                ...(oaiData["gpt-4o-mini"] ? { "gpt-4o-mini": oaiData["gpt-4o-mini"] } : {}),
                ...(oaiData["gpt-4.1-mini"] ? { "gpt-4.1-mini": oaiData["gpt-4.1-mini"] } : {}),
                ...(oaiData["gpt-4o"] ? { "gpt-4o": oaiData["gpt-4o"] } : {}),
                ...(oaiData["gpt-5.4"] ? { "gpt-5.4": oaiData["gpt-5.4"] } : {}),
                ...(oaiData["gpt-5.4-mini"] ? { "gpt-5.4-mini": oaiData["gpt-5.4-mini"] } : {}),
              })
            }
          }
        } catch (oaiErr) {
          console.warn("[Onboarding] Aviso ao chamar webhook OpenAI:", oaiErr)
        }
      }

      const respostas = {
        nome_empresa: cleanNome,
        razao_social: razao_social || cleanNome,
        cnpj: cnpj || "",
        email_acesso: cleanEmail,
        nome_ia,
        instagram,
        site: site || "",
        falar_assistente_virtual: Boolean(falar_assistente_virtual),
        endereco,
        horarios,
        ia_dias_resposta,
        notificacao_modo,
        notificacao_whatsapps_fixos: fixosList,
        notificacao_vendedores: vendedoresList,
        followup_config: sanitizedFollowup,
        ia_numeros_teste: testNumbers,
        instancia_whatsapp: cleanInstancia,
        cliente_id_criado: clientIdRef || null,
        id_loja_bancaria: idLojaBancaria,
      }

      const updated = await updateNocoDBOnboarding(onboarding.token || params.token, {
        status: "concluido",
        nome_ia: nome_ia || null,
        whatsapp_avisos: fixosList[0] || vendedoresList[0]?.telefone || null,
        instancia_whatsapp: cleanInstancia,
        whatsapp_conectado: true,
        respostas_json: respostas,
        concluido_em: new Date().toISOString(),
      })

      return NextResponse.json({
        success: true,
        onboarding: updated,
        cliente_id: clientIdRef,
        loja_bancaria_criada: Boolean(idLojaBancaria),
      })
    }

    return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
  } catch (err: any) {
    console.error("Erro na rota pública de onboarding:", err)
    return NextResponse.json({ error: err.message || "Erro interno" }, { status: 500 })
  }
}
