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

      if (!connectRes.ok && !paircode && !isConnectedNow) {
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
        ...(isConnectedNow ? { whatsapp_conectado: true } : {}),
      })

      return NextResponse.json({
        success: true,
        token: instanceToken,
        paircode,
        connected: isConnectedNow,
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

      if (connected) {
        await updateNocoDBOnboarding(onboarding.token || params.token, {
          whatsapp_conectado: true,
        })
        // IMPORTANTE: NÃO criar etiquetas automaticamente aqui!
        // Logo após a conexão inicial, a Uazapi ainda não terminou de sincronizar
        // as etiquetas antigas do aparelho (appState). Enviar labelid="new" antes
        // do sync completo faz a Uazapi reutilizar IDs 1..20 e sobrescrever/renomear
        // as etiquetas que o cliente já tinha no WhatsApp Business.
      }

      return NextResponse.json({
        connected,
        raw: data,
      })
    }

    // 3. Ação para submeter o formulário completo
    if (action === "submit") {
      const {
        nome_empresa,
        email_acesso,
        nome_ia,
        instagram,
        endereco,
        horarios,
        sistema_estoque,
        acesso_crm,
        simulacao_bancos,
        bancos,
        whatsapp_avisos,
        instancia_whatsapp,
        whatsapp_conectado,
      } = body

      if (!nome_empresa?.trim()) {
        return NextResponse.json({ error: "Nome da concessionária é obrigatório." }, { status: 400 })
      }

      if (!email_acesso?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email_acesso).trim())) {
        return NextResponse.json({ error: "E-mail válido para acesso ao painel CRM é obrigatório." }, { status: 400 })
      }

      if (!nome_ia?.trim()) {
        return NextResponse.json({ error: "Nome da atendente IA é obrigatório." }, { status: 400 })
      }

      if (!instagram?.trim()) {
        return NextResponse.json({ error: "Instagram da concessionária é obrigatório." }, { status: 400 })
      }

      if (!whatsapp_avisos?.trim()) {
        return NextResponse.json({ error: "WhatsApp de avisos é obrigatório." }, { status: 400 })
      }

      if (!whatsapp_conectado) {
        return NextResponse.json({ error: "É obrigatório conectar o WhatsApp para concluir o onboarding." }, { status: 400 })
      }

      if (sistema_estoque === "Não possui") {
        const veics = body.veiculos_iniciais
        if (!Array.isArray(veics) || veics.length === 0) {
          return NextResponse.json({ error: "É obrigatório cadastrar pelo menos 1 veículo quando não possui CRM de estoque." }, { status: 400 })
        }
      }

      const respostas = {
        nome_empresa,
        email_acesso: String(email_acesso).trim().toLowerCase(),
        nome_ia,
        instagram,
        endereco,
        horarios,
        sistema_estoque,
        veiculos_iniciais: body.veiculos_iniciais || [],
        acesso_crm,
        simulacao_bancos,
        bancos,
        whatsapp_avisos,
        instancia_whatsapp,
      }

      const updated = await updateNocoDBOnboarding(onboarding.token || params.token, {
        status: "concluido",
        nome_ia: nome_ia || null,
        whatsapp_avisos: whatsapp_avisos || null,
        instancia_whatsapp: instancia_whatsapp || null,
        whatsapp_conectado: true,
        respostas_json: respostas,
        concluido_em: new Date().toISOString(),
      })

      return NextResponse.json({ success: true, onboarding: updated })
    }

    return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
  } catch (err: any) {
    console.error("Erro na rota pública de onboarding:", err)
    return NextResponse.json({ error: err.message || "Erro interno" }, { status: 500 })
  }
}
