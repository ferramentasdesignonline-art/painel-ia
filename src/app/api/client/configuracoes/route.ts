import { NextResponse } from "next/server"
import { getActiveClientConfig } from "@/lib/auth/helpers"
import { getNocoDBClienteById, updateNocoDBCliente, SISTEMA_TABLES } from "@/lib/nocodb/sistema"
import { syncClientePrompt } from "@/lib/ia/prompt-builder"
import { parseDatasEspeciais } from "@/lib/ia/datas-especiais"

export const dynamic = "force-dynamic"

function safeJsonParse(val: any, fallback: any = null) {
  if (!val) return fallback
  if (typeof val === "object") return val
  try {
    return JSON.parse(String(val))
  } catch {
    return fallback
  }
}

export async function GET() {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const cliente = await getNocoDBClienteById(client.id)
    if (!cliente) {
      return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 })
    }

    const rawHorarios = safeJsonParse(cliente.ia_horarios, null)
    const horariosObj =
      typeof rawHorarios === "object" && rawHorarios !== null
        ? {
            seg_sex: String(rawHorarios.seg_sex || rawHorarios.segunda_sexta || "08:00 às 18:00").trim(),
            sabado: String(rawHorarios.sabado || "08:00 às 13:00").trim(),
            domingo: String(rawHorarios.domingo || rawHorarios.domingo_feriados || "Fechado").trim(),
          }
        : null
    const horarioTexto = horariosObj
      ? `Segunda a Sexta: ${horariosObj.seg_sex} | Sábado: ${horariosObj.sabado} | Domingo e Feriados: ${horariosObj.domingo}`
      : String(cliente.ia_horarios || cliente.horario_funcionamento || "")

    const rawEndereco = safeJsonParse(cliente.ia_endereco, null)
    const enderecoEstruturado =
      typeof rawEndereco === "object" && rawEndereco !== null
        ? rawEndereco
        : safeJsonParse(cliente.endereco_estruturado, null)

    const isInstanciaFixa = (cliente.notificacao_modo || cliente.aviso_modo) === "instancia_fixa"
    const rawNotifWpp = safeJsonParse(cliente.notificacao_whatsapp, null)
    const avisoNumeros = isInstanciaFixa
      ? []
      : Array.isArray(rawNotifWpp)
      ? rawNotifWpp
      : cliente.notificacao_whatsapp
      ? String(cliente.notificacao_whatsapp)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : safeJsonParse(cliente.aviso_numeros, null)

    let whatsappConectadoNumero = ""
    try {
      const { fetchAllUazapiInstances } = await import("@/lib/wacloud/uazapi")
      const allUaz = await fetchAllUazapiInstances()
      const lojaInst = allUaz.find(
        (u: any) =>
          (cliente.whatsapp_token && u?.token === cliente.whatsapp_token) ||
          (cliente.nome_instancia &&
            String(u?.name || "").trim().toLowerCase() === String(cliente.nome_instancia).trim().toLowerCase())
      )
      const rawOwner = String(lojaInst?.owner || "").replace(/\D/g, "")
      whatsappConectadoNumero =
        rawOwner.startsWith("55") && rawOwner.length >= 12 ? rawOwner.slice(2) : rawOwner
    } catch {}

    return NextResponse.json({
      id: cliente.id,
      whatsapp_conectado_numero: whatsappConectadoNumero,
      nome_empresa: cliente.nome_empresa || "",
      nome_agente: cliente.ia_nome || cliente.nome_agente || "",
      identificar_como_ia:
        cliente.ia_falar_assistente_virtual !== undefined
          ? Boolean(cliente.ia_falar_assistente_virtual)
          : cliente.identificar_como_ia !== false,
      ia_ativa: Boolean(cliente.ia_ativa),
      ia_autorizada: cliente.ia_autorizada !== false,
      ia_ativacao_solicitada: Boolean(cliente.ia_ativacao_solicitada),
      instagram: cliente.ia_instagram || cliente.instagram || "",
      site: cliente.ia_site || cliente.site || "",
      ia_horarios: horariosObj,
      datas_especiais: parseDatasEspeciais(cliente.datas_especiais),
      horario_funcionamento: horarioTexto,
      endereco: typeof cliente.ia_endereco === "string" && !enderecoEstruturado ? cliente.ia_endereco : cliente.endereco || "",
      endereco_estruturado: enderecoEstruturado,
      ia_dias_resposta: safeJsonParse(cliente.ia_dias_resposta, null),
      aviso_modo: cliente.notificacao_modo || cliente.aviso_modo || "fixo",
      numero_aviso: (Array.isArray(avisoNumeros) && avisoNumeros[0]) || cliente.numero_aviso || "",
      aviso_numeros: avisoNumeros,
      roleta_vendedores: (
        safeJsonParse(cliente.notificacao_vendedores, null) ||
        safeJsonParse(cliente.roleta_vendedores, [])
      ).map((v: any) => ({
        nome: v?.nome || "",
        whatsapp: v?.whatsapp || v?.telefone || v?.numero || "",
      })),
      ia_numeros_teste: safeJsonParse(cliente.ia_numeros_teste, null) || safeJsonParse(cliente.numeros_teste, null) || ["11939151925"],
      followup_config: safeJsonParse(cliente.followup_config, null),
      simulacao_ativa: Boolean(cliente.modulo_zinix_habilitado),
      simulacao_resposta_cliente: cliente.simulacao_resposta_cliente || "bancos_aprovados",
      estoque_sync_config: safeJsonParse(cliente.estoque_sync_config, { provider: "crm_proprio" }),
      cnpj: cliente.cnpj || "",
    })
  } catch (err: any) {
    console.error("[GET /api/client/configuracoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro ao carregar configurações." },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  try {
    const client = await getActiveClientConfig()
    if (!client?.id) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 })
    }

    const body = await request.json()
    const payload: Record<string, any> = {}

    if (body.solicitar_ativacao_ia === true) {
      payload.ia_ativacao_solicitada = true
    }

    if (body.ia_ativa !== undefined) {
      if (Boolean(body.ia_ativa) === true) {
        const current = await getNocoDBClienteById(client.id)
        if (current && current.ia_autorizada === false) {
          return NextResponse.json(
            { error: "Sua IA ainda aguarda autorização da equipe para ser ativada pela primeira vez." },
            { status: 403 }
          )
        }
      }
      payload.ia_ativa = Boolean(body.ia_ativa)
    }
    if (body.nome_agente !== undefined) {
      payload.ia_nome = String(body.nome_agente || "").trim()
    }
    if (body.identificar_como_ia !== undefined) {
      payload.ia_falar_assistente_virtual = Boolean(body.identificar_como_ia)
    }
    if (body.instagram !== undefined) {
      payload.ia_instagram = String(body.instagram || "").trim()
    }
    if (body.site !== undefined) payload.ia_site = String(body.site || "").trim()
    if (body.ia_horarios !== undefined) {
      payload.ia_horarios = body.ia_horarios
    } else if (body.horario_funcionamento !== undefined) {
      payload.ia_horarios = String(body.horario_funcionamento || "").trim()
    }
    if (body.datas_especiais !== undefined) {
      // Feriados e datas especiais: valida, ordena e guarda como JSON
      payload.datas_especiais = parseDatasEspeciais(body.datas_especiais)
    }
    if (body.endereco_estruturado !== undefined) {
      payload.ia_endereco =
        typeof body.endereco_estruturado === "string"
          ? body.endereco_estruturado
          : JSON.stringify(body.endereco_estruturado)
    } else if (body.endereco !== undefined) {
      payload.ia_endereco = String(body.endereco || "").trim()
    }
    if (body.ia_dias_resposta !== undefined) {
      payload.ia_dias_resposta =
        typeof body.ia_dias_resposta === "string"
          ? body.ia_dias_resposta
          : JSON.stringify(body.ia_dias_resposta)
    }
    if (body.aviso_modo !== undefined && body.aviso_modo !== "instancia_fixa") {
      try {
        const { fetchAllUazapiInstances } = await import("@/lib/wacloud/uazapi")
        const [allUaz, currentCliente] = await Promise.all([
          fetchAllUazapiInstances(),
          getNocoDBClienteById(client.id),
        ])
        const lojaInst = allUaz.find(
          (u: any) =>
            (currentCliente?.whatsapp_token && u?.token === currentCliente.whatsapp_token) ||
            (currentCliente?.nome_instancia &&
              String(u?.name || "").trim().toLowerCase() === String(currentCliente.nome_instancia).trim().toLowerCase())
        )
        const rawOwner = String(lojaInst?.owner || "").replace(/\D/g, "")
        const iaDigits = rawOwner.startsWith("55") && rawOwner.length >= 12 ? rawOwner.slice(2) : rawOwner
        if (iaDigits) {
          const norm = (v: string) => {
            const d = String(v || "").replace(/\D/g, "")
            return d.startsWith("55") && d.length >= 12 ? d.slice(2) : d
          }
          const numsFixos = Array.isArray(body.aviso_numeros) ? body.aviso_numeros.map(norm) : []
          const numsRoleta = Array.isArray(body.roleta_vendedores)
            ? body.roleta_vendedores.map((v: any) => norm(v?.whatsapp || v?.telefone || ""))
            : []
          const conflito =
            (body.aviso_modo === "roleta" && numsRoleta.includes(iaDigits)) ||
            (body.aviso_modo !== "roleta" && numsFixos.includes(iaDigits))
          if (conflito) {
            return NextResponse.json(
              {
                error:
                  "O número conectado na IA não pode ser usado nos avisos de responsáveis ou vendedores. Use outro número ou selecione 'Receber avisos no WhatsApp da IA'.",
              },
              { status: 400 }
            )
          }
        }
      } catch {}
    }

    if (body.aviso_modo !== undefined) {
      payload.notificacao_modo = body.aviso_modo === "fixo" ? "loja_fixo" : String(body.aviso_modo || "loja_fixo")
      if (payload.notificacao_modo === "instancia_fixa") {
        try {
          const { fetchAllUazapiInstances } = await import("@/lib/wacloud/uazapi")
          const [allUaz, currentCliente] = await Promise.all([
            fetchAllUazapiInstances(),
            getNocoDBClienteById(client.id),
          ])
          const daviInst =
            allUaz.find((u: any) => String(u?.name || "").trim().toLowerCase() === "davi") ||
            allUaz.find((u: any) => String(u?.name || "").trim().toLowerCase().includes("davi"))
          payload.notificacao_instancia_nome = daviInst?.name || "davi"
          if (daviInst?.token) payload.notificacao_instancia_token = daviInst.token

          const lojaInst = allUaz.find(
            (u: any) =>
              (currentCliente?.whatsapp_token && u?.token === currentCliente.whatsapp_token) ||
              (currentCliente?.nome_instancia &&
                String(u?.name || "").trim().toLowerCase() === String(currentCliente.nome_instancia).trim().toLowerCase())
          )
          const rawOwner = String(lojaInst?.owner || "").replace(/\D/g, "")
          if (rawOwner) {
            payload.notificacao_whatsapp =
              rawOwner.startsWith("55") && rawOwner.length >= 12 ? rawOwner.slice(2) : rawOwner
          }
        } catch (err) {
          console.warn("[PATCH /api/client/configuracoes] Erro ao buscar instância Davi:", err)
          payload.notificacao_instancia_nome = "davi"
        }
      }
    }
    if (body.aviso_numeros !== undefined && payload.notificacao_modo !== "instancia_fixa") {
      payload.notificacao_whatsapp = body.aviso_numeros
    }
    if (body.roleta_vendedores !== undefined) {
      payload.notificacao_vendedores =
        typeof body.roleta_vendedores === "string"
          ? body.roleta_vendedores
          : JSON.stringify(body.roleta_vendedores)
    }
    if (body.ia_numeros_teste !== undefined) {
      payload.ia_numeros_teste =
        typeof body.ia_numeros_teste === "string"
          ? body.ia_numeros_teste
          : JSON.stringify(body.ia_numeros_teste)
    }
    if (body.followup_config !== undefined) {
      payload.followup_config =
        typeof body.followup_config === "string"
          ? body.followup_config
          : JSON.stringify(body.followup_config)
    }

    if (body.estoque_sync_config !== undefined) {
      const nextCfg =
        typeof body.estoque_sync_config === "string"
          ? safeJsonParse(body.estoque_sync_config, {})
          : body.estoque_sync_config || {}
      const nextProvider = String(nextCfg?.provider || "crm_proprio")

      try {
        const currentCliente = await getNocoDBClienteById(client.id)
        const prevCfg = safeJsonParse(currentCliente?.estoque_sync_config, {})
        const prevProvider = String(prevCfg?.provider || "")
        if ((prevProvider !== nextProvider || nextProvider === "crm_proprio") && currentCliente?.nome_instancia) {
          const NOCO_URL = (process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host").replace(/\/+$/, "")
          const NOCO_TOKEN = process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"
          const where = encodeURIComponent(`(instancia,eq,${currentCliente.nome_instancia})`)
          const baseTablesRes = await fetch(`${NOCO_URL}/api/v2/meta/bases/pn3o58u7406nmkp/tables`, {
            headers: { "xc-token": NOCO_TOKEN },
          }).catch(() => null)
          const baseTablesJson = baseTablesRes?.ok ? await baseTablesRes.json() : null
          const tablesToClear = (baseTablesJson?.list || [])
            .filter((t: any) =>
              t.table_name === "ia_concessionarias_estoque" ||
              t.title === "ia_concessionarias_estoque" ||
              t.table_name === "ia_concessionarias_estoque_inativo" ||
              t.title === "ia_concessionarias_estoque_inativo"
            )
            .map((t: any) => t.id)

          const targetIds = tablesToClear.length > 0 ? tablesToClear : ["m9udtapg7mx4jrh"]
          for (const tblId of targetIds) {
            const listRes = await fetch(
              `${NOCO_URL}/api/v2/tables/${tblId}/records?where=${where}&limit=1000`,
              { headers: { "xc-token": NOCO_TOKEN } }
            ).catch(() => null)
            if (listRes?.ok) {
              const listData = await listRes.json()
              const ids = (listData?.list || []).map((r: any) => ({ Id: r.Id ?? r.id })).filter((r: any) => r.Id)
              for (let i = 0; i < ids.length; i += 100) {
                const chunk = ids.slice(i, i + 100)
                await fetch(`${NOCO_URL}/api/v2/tables/${tblId}/records`, {
                  method: "DELETE",
                  headers: { "xc-token": NOCO_TOKEN, "Content-Type": "application/json" },
                  body: JSON.stringify(chunk),
                }).catch(() => {})
              }
            }
          }
        }
      } catch (clearErr) {
        console.warn("[PATCH /api/client/configuracoes] Erro ao limpar estoque na troca de sistema:", clearErr)
      }

      payload.estoque_sync_config =
        typeof body.estoque_sync_config === "string"
          ? body.estoque_sync_config
          : JSON.stringify(body.estoque_sync_config)
    }

    if (body.simulacao_ativa !== undefined) {
      const modoResp = String(body.simulacao_resposta_cliente || "bancos_aprovados")
      const { getJsSimulacaoPorModo } = await import("@/lib/zinix/js-templates")

      if (body.simulacao_ativa === false) {
        payload.modulo_zinix_habilitado = false
        payload.id_loja_zinix = null
        payload.simulacao_resposta_cliente = null
        payload.js_simulacao_zinix = null
      } else {
        const currentCliente = await getNocoDBClienteById(client.id)
        let idLoja = currentCliente?.id_loja_zinix ? String(currentCliente.id_loja_zinix).trim() : null

        if (!idLoja) {
          const cnpjDigits = String(currentCliente?.cnpj || "").replace(/\D/g, "")
          if (cnpjDigits.length === 14) {
            try {
              const { ensureBankingLegalEntity } = await import("@/lib/zinix/api")
              const endParsed = safeJsonParse(currentCliente?.ia_endereco, null)
              idLoja = await ensureBankingLegalEntity({
                cnpj: cnpjDigits,
                legal_name: String(currentCliente?.razao_social || currentCliente?.nome_empresa || "Concessionária").trim(),
                trade_name: String(currentCliente?.nome_empresa || "Concessionária").trim(),
                email: currentCliente?.email || undefined,
                address: endParsed
                  ? {
                      postal_code: String(endParsed.cep || "").replace(/\D/g, "") || undefined,
                      street: endParsed.rua || undefined,
                      number: endParsed.numero || undefined,
                      complement: endParsed.complemento || undefined,
                      district: endParsed.bairro || undefined,
                      city: endParsed.cidade || undefined,
                      state: endParsed.estado || undefined,
                    }
                  : null,
              })
            } catch (bankErr) {
              console.warn("[PATCH /api/client/configuracoes] Aviso ao vincular loja bancária:", bankErr)
            }
          }
        }

        payload.modulo_zinix_habilitado = true
        if (idLoja) payload.id_loja_zinix = idLoja
        payload.simulacao_resposta_cliente = modoResp
        payload.js_simulacao_zinix = getJsSimulacaoPorModo(modoResp)
      }
    } else if (body.simulacao_resposta_cliente !== undefined) {
      const { getJsSimulacaoPorModo } = await import("@/lib/zinix/js-templates")
      const modoResp = String(body.simulacao_resposta_cliente || "bancos_aprovados")
      payload.simulacao_resposta_cliente = modoResp
      payload.js_simulacao_zinix = getJsSimulacaoPorModo(modoResp)
    }

    if (Object.keys(payload).length === 0) {
      return NextResponse.json({ error: "Nenhum campo para atualizar." }, { status: 400 })
    }

    await updateNocoDBCliente(client.id, payload)
    await syncClientePrompt(client.id).catch((err: any) =>
      console.warn("[PATCH /api/client/configuracoes] Erro ao sincronizar prompt:", err)
    )

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error("[PATCH /api/client/configuracoes] Erro:", err)
    return NextResponse.json(
      { error: err?.message || "Erro ao salvar configurações." },
      { status: 500 }
    )
  }
}
