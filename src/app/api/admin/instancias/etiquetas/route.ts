import { NextResponse } from "next/server"
import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"
import {
  fetchAllUazapiInstances,
  inspectUazapiLabels,
  restoreUazapiLabelsSnapshot,
  syncStandardLabelsUazapi,
} from "@/lib/wacloud/uazapi"

export const dynamic = "force-dynamic"
export const maxDuration = 60

interface BackupPayload {
  saved_at: string
  instancia: string
  owner?: string | null
  original_snapshot: Array<{ labelid: string; name: string; color: number; isSystem?: boolean }>
  last_snapshot?: Array<{ labelid: string; name: string; color: number; isSystem?: boolean }>
  last_saved_at?: string
}

function parseBackup(raw: any): BackupPayload | null {
  if (!raw) return null
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    if (parsed && Array.isArray(parsed.original_snapshot)) {
      return parsed as BackupPayload
    }
    if (parsed && Array.isArray(parsed.labels)) {
      return {
        saved_at: parsed.saved_at || new Date().toISOString(),
        instancia: parsed.instancia || "",
        owner: parsed.owner || null,
        original_snapshot: parsed.labels,
      }
    }
  } catch {}
  return null
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const {
      action = "sync",
      cliente_id,
      nome_instancia,
      token: explicitToken,
      max_per_call,
      skip_names,
      save_backup = false,
      offset = 0,
    } = body

    let resolvedToken = explicitToken ? String(explicitToken).trim() : ""
    let resolvedInstancia = nome_instancia ? String(nome_instancia).trim() : ""
    let clienteRecord: any = null

    // 1. Se passou cliente_id, busca dados do cliente (token, instancia e etiquetas_backup)
    if (cliente_id) {
      clienteRecord = await getNocoDBClienteById(cliente_id)
      if (clienteRecord) {
        if (!resolvedToken && clienteRecord.whatsapp_token) {
          resolvedToken = String(clienteRecord.whatsapp_token).trim()
        }
        if (!resolvedInstancia) {
          resolvedInstancia = String(
            clienteRecord.nome_instancia || clienteRecord.whatsapp_instancia || ""
          ).trim()
        }
      }
    }

    // 2. Só busca na lista geral da Uazapi se ainda não temos o token
    if (!resolvedToken && resolvedInstancia) {
      const allUaz = await fetchAllUazapiInstances()
      const found = allUaz.find(
        (u: any) =>
          String(u?.name || "").trim().toLowerCase() === resolvedInstancia.toLowerCase()
      )
      if (found?.token) {
        resolvedToken = found.token
      }
      if (found && found.status !== "connected") {
        return NextResponse.json(
          {
            ok: false,
            error: `A instância "${found.name}" está ${found.status || "desconectada"}. Conecte o WhatsApp primeiro.`,
          },
          { status: 422 }
        )
      }
    }

    if (!resolvedToken) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Informe a instância ou o token do WhatsApp do cliente antes de verificar ou sincronizar as etiquetas.",
        },
        { status: 400 }
      )
    }

    const existingBackup = parseBackup(clienteRecord?.etiquetas_backup)

    // =========================================================================
    // ACTION 1: PREVIEW (SOMENTE LEITURA — mostra etiquetas existentes + alertas)
    // =========================================================================
    if (action === "preview") {
      const inspection = await inspectUazapiLabels(resolvedToken)
      return NextResponse.json({
        ...inspection,
        backup: existingBackup
          ? {
              saved_at: existingBackup.saved_at,
              instancia: existingBackup.instancia,
              total_labels: existingBackup.original_snapshot.filter((l) => !l.isSystem).length,
              labels: existingBackup.original_snapshot.filter((l) => !l.isSystem),
            }
          : null,
      })
    }

    // =========================================================================
    // ACTION 2: RESTORE (Regrava nomes/cores originais do backup sem excluir nada)
    // =========================================================================
    if (action === "restore") {
      if (!existingBackup || existingBackup.original_snapshot.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            error: "Nenhum backup de etiquetas encontrado para este cliente.",
          },
          { status: 404 }
        )
      }

      const restoreRes = await restoreUazapiLabelsSnapshot(
        resolvedToken,
        existingBackup.original_snapshot,
        {
          offset: Number(offset) || 0,
          maxPerCall: max_per_call ? Number(max_per_call) : 5,
        }
      )

      return NextResponse.json(restoreRes, {
        status: restoreRes.ok || restoreRes.restauradas > 0 ? 200 : 422,
      })
    }

    // =========================================================================
    // ACTION 3: SYNC (Backup automático antes do 1º lote + cria apenas faltantes)
    // =========================================================================
    let backupSavedInfo: { saved_at: string; total_labels: number } | null = null
    const isFirstBatch =
      Boolean(save_backup) || !Array.isArray(skip_names) || skip_names.length === 0

    if (isFirstBatch && cliente_id) {
      try {
        const preCheck = await inspectUazapiLabels(resolvedToken)
        if (preCheck.blockingError) {
          return NextResponse.json(
            { ok: false, error: preCheck.blockingError },
            { status: 422 }
          )
        }

        if (preCheck.existentes.length > 0) {
          const nowIso = new Date().toISOString()
          const currentInst = preCheck.instanceName || resolvedInstancia || ""
          const keepOriginal =
            existingBackup &&
            existingBackup.original_snapshot.length > 0 &&
            (!existingBackup.instancia ||
              !currentInst ||
              existingBackup.instancia.toLowerCase() === currentInst.toLowerCase())

          const backupPayload: BackupPayload = {
            saved_at: keepOriginal ? existingBackup!.saved_at : nowIso,
            instancia: currentInst || existingBackup?.instancia || "",
            owner: preCheck.owner || existingBackup?.owner || null,
            original_snapshot: keepOriginal
              ? existingBackup!.original_snapshot
              : preCheck.existentes,
            last_snapshot: preCheck.existentes,
            last_saved_at: nowIso,
          }

          await updateNocoDBCliente(cliente_id, {
            etiquetas_backup: JSON.stringify(backupPayload),
          })

          backupSavedInfo = {
            saved_at: backupPayload.saved_at,
            total_labels: backupPayload.original_snapshot.filter((l) => !l.isSystem).length,
          }
        }
      } catch (bkErr) {
        console.warn("[POST /api/admin/instancias/etiquetas] Aviso ao salvar backup:", bkErr)
      }
    }

    const result = await syncStandardLabelsUazapi(resolvedToken, 2, {
      concurrency: 1,
      maxPerCall: max_per_call ? Number(max_per_call) : 5,
      skipNames: Array.isArray(skip_names) ? skip_names : undefined,
    })

    return NextResponse.json(
      {
        ...result,
        backup: backupSavedInfo,
      },
      { status: result.ok || result.criadas > 0 ? 200 : 422 }
    )
  } catch (err: any) {
    console.error("[POST /api/admin/instancias/etiquetas] Erro:", err)
    return NextResponse.json(
      { ok: false, error: err?.message || "Erro interno ao sincronizar etiquetas." },
      { status: 500 }
    )
  }
}
