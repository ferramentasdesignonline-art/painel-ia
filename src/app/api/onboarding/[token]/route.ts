import { NextResponse } from "next/server"
import { getNocoDBOnboardingByToken, updateNocoDBOnboarding } from "@/lib/nocodb/sistema"
import { WACLOUD_CONFIG } from "@/lib/wacloud/config"

export const dynamic = "force-dynamic"
// O envio final cria o cliente e já roda a 1ª sincronização do estoque
export const maxDuration = 60

export async function GET(request: Request, { params }: { params: { token: string } }) {
  try {
    const onboarding = await getNocoDBOnboardingByToken(params.token)
    if (!onboarding) {
      return NextResponse.json({ error: "Onboarding não encontrado ou expirado" }, { status: 404 })
    }

    let estoque_ativos: any[] = []
    let numero_whatsapp_conectado: string | null = null
    try {
      const savedObj =
        typeof onboarding.respostas_json === "string"
          ? JSON.parse(onboarding.respostas_json || "{}")
          : onboarding.respostas_json || {}
      const inst = String(
        onboarding.instancia_whatsapp || savedObj?.instanciaWhatsapp || ""
      ).trim()
      if (inst) {
        const { listarEstoqueCliente } = await import("@/lib/estoque/service")
        const est = await listarEstoqueCliente("ia_concessionarias_estoque", inst)
        estoque_ativos = Array.isArray(est?.ativos) ? est.ativos : []
      }

      numero_whatsapp_conectado =
        String(savedObj?.whatsappNumeroConectado || onboarding.numero_whatsapp || "").replace(/\D/g, "") || null

      // WhatsApp conectado sem número salvo (onboardings antigos): busca o número na Uazapi
      if (!numero_whatsapp_conectado && onboarding.whatsapp_conectado && inst) {
        const { fetchAllUazapiInstances } = await import("@/lib/wacloud/uazapi")
        const all = await fetchAllUazapiInstances()
        const found = all.find(
          (u: any) => String(u?.name || "").trim().toLowerCase() === inst.toLowerCase()
        )
        let owner = found?.owner ? String(found.owner) : ""
        if (!owner && found?.token) {
          const st = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/status`, {
            headers: { Accept: "application/json", token: found.token },
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => null)
          owner = String(st?.instance?.owner || st?.status?.jid?.split("@")?.[0] || "")
        }
        numero_whatsapp_conectado = owner.replace(/\D/g, "") || null
        if (numero_whatsapp_conectado) {
          await updateNocoDBOnboarding(onboarding.token || params.token, {
            respostas_json: JSON.stringify({ ...savedObj, whatsappNumeroConectado: numero_whatsapp_conectado }),
          }).catch(() => {})
        }
      }
    } catch {}

    return NextResponse.json({ onboarding, estoque_ativos, numero_whatsapp_conectado })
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
    const onboardingPk = onboarding.token || params.token

    const readSavedRespostas = (): Record<string, any> => {
      try {
        return typeof onboarding.respostas_json === "string"
          ? JSON.parse(onboarding.respostas_json || "{}")
          : onboarding.respostas_json || {}
      } catch {
        return {}
      }
    }

    // 0. Salvar progresso parcial por etapa (para o cliente retomar de onde parou)
    if (action === "save_progress") {
      const currentDados = readSavedRespostas()
      const mergedDados = {
        ...currentDados,
        ...(body.dados && typeof body.dados === "object" ? body.dados : {}),
        ...(body.step_atual !== undefined ? { step_atual: body.step_atual } : {}),
      }

      const patchPayload: Record<string, any> = {
        respostas_json: JSON.stringify(mergedDados),
      }
      if (body.instancia_whatsapp) {
        patchPayload.instancia_whatsapp = String(body.instancia_whatsapp)
      }
      if (typeof body.whatsapp_conectado === "boolean") {
        patchPayload.whatsapp_conectado = body.whatsapp_conectado
      }

      await updateNocoDBOnboarding(onboardingPk, patchPayload)
      return NextResponse.json({ success: true, step_atual: mergedDados.step_atual })
    }

    // 0b. Adicionar veículo manual no estoque durante o onboarding (usando o mesmo service do painel)
    if (action === "add_estoque_manual") {
      const currentDados = readSavedRespostas()
      const instancia = String(
        body.instancia || onboarding.instancia_whatsapp || currentDados.instanciaWhatsapp || ""
      ).trim()
      if (!instancia) {
        return NextResponse.json(
          { error: "Conecte o WhatsApp na Etapa 2 antes de cadastrar veículos." },
          { status: 400 }
        )
      }
      const v = body.veiculo || {}
      if (!String(v.marca || "").trim() || !String(v.modelo || "").trim()) {
        return NextResponse.json(
          { error: "Marca e modelo são obrigatórios." },
          { status: 400 }
        )
      }

      const { criarVeiculo, listarEstoqueCliente } = await import("@/lib/estoque/service")
      const fotosArr = Array.isArray(v.fotos)
        ? v.fotos
        : typeof v.fotos === "string" && v.fotos.trim()
          ? v.fotos.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
          : []
      const opcionaisArr = Array.isArray(v.opcionais)
        ? v.opcionais
        : typeof v.opcionais === "string" && v.opcionais.trim()
          ? v.opcionais.split(",").map((s: string) => s.trim()).filter(Boolean)
          : []

      const created = await criarVeiculo("ia_concessionarias_estoque", {
        nome_instancia: instancia,
        chave_externa: `manual-${Date.now()}`,
        tipo: v.tipo || "Carro",
        marca: String(v.marca).trim(),
        modelo: String(v.modelo).trim(),
        versao: String(v.versao || "").trim(),
        ano: String(v.ano || "").trim(),
        cor: String(v.cor || "").trim(),
        quilometragem: v.quilometragem ? String(v.quilometragem).trim() : "",
        combustivel: String(v.combustivel || "").trim(),
        cambio: String(v.cambio || "").trim(),
        valor_venda: v.valor_venda ? String(v.valor_venda).trim() : "",
        fotos: fotosArr,
        opcionais: opcionaisArr,
      })

      const est = await listarEstoqueCliente("ia_concessionarias_estoque", instancia).catch(() => ({ ativos: [] }))
      return NextResponse.json({
        success: true,
        veiculo: created,
        estoque_ativos: Array.isArray(est?.ativos) ? est.ativos : [],
      })
    }

    // 0b2. Excluir veículo manual cadastrado durante o onboarding
    if (action === "delete_estoque_manual") {
      const currentDados = readSavedRespostas()
      const instancia = String(
        body.instancia || onboarding.instancia_whatsapp || currentDados.instanciaWhatsapp || ""
      ).trim()
      const id = body.id
      if (!id) {
        return NextResponse.json({ error: "ID do veículo não informado." }, { status: 400 })
      }
      const { excluirVeiculo, listarEstoqueCliente } = await import("@/lib/estoque/service")
      await excluirVeiculo("ia_concessionarias_estoque", id, true, body.chave_externa)
      const est = instancia
        ? await listarEstoqueCliente("ia_concessionarias_estoque", instancia).catch(() => ({ ativos: [] }))
        : { ativos: [] }
      return NextResponse.json({
        success: true,
        estoque_ativos: Array.isArray(est?.ativos) ? est.ativos : [],
      })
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

    // 0d. Consultar/Criar loja bancária na Zinix pelo CNPJ + Nome Fantasia e listar os bancos reais (igual Bancos 2)
    if (action === "ensure_zinix_store") {
      const { ensureBankingLegalEntity, getZinixStoreBanksComplete } = await import("@/lib/zinix/api")
      const currentDados = readSavedRespostas()
      const cnpjLimpo = String(body.cnpj || currentDados.cnpj || "").replace(/\D/g, "")
      const nomeFantasia = String(body.nome || currentDados.nomeEmpresa || onboarding.nome_cliente || "").trim()
      const razaoSocial = String(body.razao_social || currentDados.razaoSocial || nomeFantasia).trim()
      const email = String(body.email || currentDados.emailAcesso || "").trim() || undefined
      const end = body.endereco || currentDados.endereco

      if (cnpjLimpo.length !== 14) {
        return NextResponse.json(
          { error: "Informe um CNPJ válido (14 dígitos) na Etapa 1 para consultar ou criar a loja bancária." },
          { status: 400 }
        )
      }
      if (!nomeFantasia) {
        return NextResponse.json(
          { error: "Informe o Nome Fantasia da loja na Etapa 1." },
          { status: 400 }
        )
      }

      // Se este onboarding já vinculou uma loja antes, reaproveita (não cria outra)
      let idLoja: string | null = null
      const savedId = String(currentDados.idLojaZinix || "").trim()
      if (savedId) {
        const { getZinixLegalEntityDetails } = await import("@/lib/zinix/api")
        const det = await getZinixLegalEntityDetails(savedId).catch(() => null)
        const detCnpj = String(det?.cnpj || "").replace(/\D/g, "")
        if (det?.id && (!detCnpj || detCnpj === cnpjLimpo)) idLoja = det.id
      }

      if (!idLoja) idLoja = await ensureBankingLegalEntity({
        cnpj: cnpjLimpo,
        legal_name: razaoSocial || nomeFantasia,
        trade_name: nomeFantasia,
        email,
        address: end
          ? {
              postal_code: String(end.cep || "").replace(/\D/g, "") || undefined,
              street: end.rua || undefined,
              number: end.numero || undefined,
              complement: end.complemento || undefined,
              district: end.bairro || undefined,
              city: end.cidade || undefined,
              state: end.estado || undefined,
            }
          : null,
      })

      if (!idLoja) {
        return NextResponse.json(
          { error: "Não foi possível consultar ou criar a loja bancária. Verifique se o CNPJ informado na Etapa 1 é válido." },
          { status: 400 }
        )
      }

      // Persiste idLojaZinix no progresso do onboarding
      await updateNocoDBOnboarding(onboardingPk, {
        respostas_json: JSON.stringify({
          ...currentDados,
          idLojaZinix: idLoja,
        }),
      }).catch(() => {})

      const storeData = await getZinixStoreBanksComplete(idLoja)
      return NextResponse.json({
        success: true,
        id_loja_zinix: idLoja,
        loja: storeData.loja,
        bancos: storeData.bancos || [],
        resumo: storeData.resumo,
      })
    }

    // 0d2. Atualizar lista e status dos bancos da loja na Etapa 6 (igual GET /api/zinix/bancos)
    if (action === "list_zinix_banks") {
      const { getZinixStoreBanksComplete } = await import("@/lib/zinix/api")
      const idLoja = String(body.id_loja_zinix || "").trim()
      if (!idLoja) {
        return NextResponse.json({ error: "ID da loja bancária não informado." }, { status: 400 })
      }
      const storeData = await getZinixStoreBanksComplete(idLoja)
      return NextResponse.json({
        success: true,
        id_loja_zinix: idLoja,
        loja: storeData.loja,
        bancos: storeData.bancos || [],
        resumo: storeData.resumo,
      })
    }

    // 0e. Buscar campos oficiais exigidos por um banco na Zinix (igual GET /api/zinix/bancos/[code]/fields)
    if (action === "get_zinix_bank_fields" || action === "get_zinix_bank_schema") {
      const { getZinixBankSchema, getZinixLegalEntityDetails } = await import("@/lib/zinix/api")
      const idLoja = String(body.id_loja_zinix || "").trim()
      const code = String(body.bank || "").trim().toLowerCase()
      if (!idLoja || !code) {
        return NextResponse.json({ error: "Loja e código do banco são obrigatórios." }, { status: 400 })
      }

      const [schema, entityDetails] = await Promise.all([
        getZinixBankSchema(code),
        getZinixLegalEntityDetails(idLoja).catch(() => null),
      ])

      const currentBank = (entityDetails?.banks || []).find(
        (b) => String(b.code).toLowerCase() === code
      )

      const { getRequiredBankFields } = await import("@/lib/zinix/bank-fields")
      return NextResponse.json({
        success: true,
        code: schema.code,
        name: schema.name,
        fields: schema.fields || [],
        required_keys: getRequiredBankFields(code, schema.fields || []).map((f) => f.key),
        current_configuration: currentBank?.configuration || {},
        configured_secret_fields: currentBank?.configured_secret_fields || [],
        current_status: currentBank?.status || "not_configured",
        enabled_for_simulation: Boolean(currentBank?.enabled_for_simulation),
        has_secret: Boolean(currentBank?.has_secret),
      })
    }

    // 0f. Salvar credenciais/configuração de um banco na Zinix (igual PUT /api/zinix/bancos/[code])
    if (action === "connect_zinix_bank") {
      const { getZinixBankSchema, saveZinixBank, getZinixStoreBanksComplete } = await import("@/lib/zinix/api")
      const idLoja = String(body.id_loja_zinix || "").trim()
      const code = String(body.bank || "").trim().toLowerCase()
      if (!idLoja || !code) {
        return NextResponse.json({ error: "Loja e código do banco são obrigatórios." }, { status: 400 })
      }

      const rawValues: Record<string, any> = body.values || body.payload || {}
      const { getZinixLegalEntityDetails } = await import("@/lib/zinix/api")
      const { getRequiredBankFields } = await import("@/lib/zinix/bank-fields")
      const [schema, entityDetails] = await Promise.all([
        getZinixBankSchema(code),
        getZinixLegalEntityDetails(idLoja).catch(() => null),
      ])

      // Confere os obrigatórios (senha já salva antes não precisa ser digitada de novo)
      const currentBank = (entityDetails?.banks || []).find(
        (b) => String(b.code).toLowerCase() === code
      )
      const savedSecrets = new Set(currentBank?.configured_secret_fields || [])
      const savedConfig = currentBank?.configuration || {}
      const faltando = getRequiredBankFields(code, schema.fields || []).filter((f) => {
        if (String(rawValues[f.key] ?? "").trim() !== "") return false
        if (f.sensitive) return !savedSecrets.has(f.key)
        return String(savedConfig[f.key] ?? "").trim() === ""
      })
      if (faltando.length > 0) {
        return NextResponse.json(
          { error: `Preencha: ${faltando.map((f) => f.label || f.key).join(", ")}.` },
          { status: 400 }
        )
      }

      const configuration: Record<string, string> = {}
      const secrets: Record<string, string> = {}

      for (const field of schema.fields || []) {
        const val = rawValues[field.key]
        if (val === undefined || val === null) continue
        const strVal = String(val).trim()
        if (strVal === "") continue

        if (field.sensitive) {
          secrets[field.key] = strVal
        } else {
          configuration[field.key] = strVal
        }
      }

      const zinixPayload: any = {
        requested: body.requested !== undefined ? Boolean(body.requested) : true,
      }
      if (Object.keys(configuration).length > 0) zinixPayload.configuration = configuration
      if (Object.keys(secrets).length > 0) zinixPayload.secrets = secrets

      const saved = await saveZinixBank(idLoja, code, zinixPayload)
      const storeData = await getZinixStoreBanksComplete(idLoja)

      return NextResponse.json({
        success: true,
        bank: saved,
        message:
          Object.keys(secrets).length > 0
            ? "Credenciais enviadas com sucesso! O banco entrou em validação."
            : "Configuração do banco salva com sucesso!",
        loja: storeData.loja,
        bancos: storeData.bancos || [],
        resumo: storeData.resumo,
      })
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
          respostas_json: JSON.stringify({ ...readSavedRespostas(), whatsappNumeroConectado: phoneWithDdi }),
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
        const ownerDigits = ownerPhone ? String(ownerPhone).replace(/\D/g, "") : ""
        const currentDados = readSavedRespostas()
        await updateNocoDBOnboarding(onboarding.token || params.token, {
          whatsapp_conectado: true,
          // Guarda o número para ele aparecer de novo quando a página for recarregada
          ...(ownerDigits && currentDados.whatsappNumeroConectado !== ownerDigits
            ? { respostas_json: JSON.stringify({ ...currentDados, whatsappNumeroConectado: ownerDigits }) }
            : {}),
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
        estoque_sync_config,
      } = body

      // Integração de estoque escolhida na Etapa 5 (mesmo formato que o CRM grava)
      const { buildEstoqueSyncConfig } = await import("@/lib/estoque/sistemas-config")
      const savedEstoque = readSavedRespostas()
      const estoqueCfg: Record<string, any> =
        estoque_sync_config && typeof estoque_sync_config === "object" && estoque_sync_config.provider
          ? estoque_sync_config
          : buildEstoqueSyncConfig(sistema_estoque || savedEstoque.estoqueSistema, {
              url: savedEstoque.estoqueXmlUrl,
              chave1: savedEstoque.estoqueChave1,
              chave2: savedEstoque.estoqueChave2,
              chave3: savedEstoque.estoqueChave3,
            })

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
      // Se a loja bancária já foi vinculada na Etapa 6, usa ela (não cria outra)
      let idLojaBancaria: string | null =
        String(readSavedRespostas().idLojaZinix || body.id_loja_zinix || "").trim() || null
      const cnpjDigits = String(cnpj || "").replace(/\D/g, "")

      if (ativar_modulo_bancario) {
        if (!idLojaBancaria) {
          return NextResponse.json(
            { error: "Conecte pelo menos 1 banco na Etapa 6 antes de finalizar." },
            { status: 400 }
          )
        }
        const { getZinixStoreBanksComplete } = await import("@/lib/zinix/api")
        const { bankHasCredentialsSent } = await import("@/lib/zinix/bank-fields")
        const store = await getZinixStoreBanksComplete(idLojaBancaria).catch(() => null)
        if (!store || !store.bancos.some((b) => bankHasCredentialsSent(b))) {
          return NextResponse.json(
            { error: "Conecte pelo menos 1 banco na Etapa 6 antes de finalizar." },
            { status: 400 }
          )
        }
      }

      if (ativar_modulo_bancario && !idLojaBancaria && cnpjDigits.length === 14) {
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
        estoque_sync_config: estoqueCfg,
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

        // 1ª sincronização do estoque externo, para os veículos já aparecerem no CRM
        const providerEstoque = String(estoqueCfg.provider || "crm_proprio")
        if (providerEstoque === "olx") {
          const origin = new URL(request.url).origin
          fetch("https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-olx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cliente_id: clientIdRef,
              instancia: cleanInstancia,
              callback_url: `${origin}/api/estoque/olx-callback`,
            }),
          }).catch((err) => console.error("[Onboarding] Erro ao disparar sync OLX:", err))
        } else if (providerEstoque !== "crm_proprio") {
          try {
            const { syncClienteEstoque } = await import("@/lib/estoque/sync-engine")
            const syncRes: any = await Promise.race([
              syncClienteEstoque(clientIdRef),
              new Promise((resolve) => setTimeout(() => resolve({ success: false, error: "timeout" }), 25000)),
            ])
            if (!syncRes?.success) {
              console.warn("[Onboarding] Sincronização inicial do estoque não concluiu:", syncRes?.error)
            }
          } catch (syncErr) {
            console.warn("[Onboarding] Erro na sincronização inicial do estoque:", syncErr)
          }
        }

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
        estoque_sistema: estoqueCfg.provider || "crm_proprio",
        estoque_url: estoqueCfg.url || null,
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
