/**
 * src/lib/zinix/client-auth.ts
 *
 * Resolve com segurança o cliente logado (ou impersonado pelo master_admin)
 * e valida o acesso ao módulo Zinix (Bancos 2 / Simulações 2).
 */

import { getActiveClientConfig, getUserRole } from "@/lib/auth/helpers"

export interface ZinixClientContext {
  ok: true
  role: string
  clientConfig: any
  idLojaZinix: string | null
  isEnabled: boolean
}

export interface ZinixClientError {
  ok: false
  status: number
  error: string
}

export async function resolveZinixClientContext(
  clienteIdParam?: string | null
): Promise<ZinixClientContext | ZinixClientError> {
  const { role } = await getUserRole()
  let clientConfig = await getActiveClientConfig()

  if (role === "master_admin" && clienteIdParam) {
    const { getNocoDBClienteById } = await import("@/lib/nocodb/sistema")
    const target = await getNocoDBClienteById(clienteIdParam)
    if (target) {
      clientConfig = target
    }
  }

  if (!clientConfig) {
    return {
      ok: false,
      status: 401,
      error: "Não autenticado ou nenhum cliente selecionado.",
    }
  }

  const idLojaZinix = clientConfig.id_loja_zinix
    ? String(clientConfig.id_loja_zinix).trim()
    : null

  const isEnabled = Boolean(
    clientConfig.modulo_zinix_habilitado === true ||
      clientConfig.modulo_zinix_habilitado === "true" ||
      clientConfig.modulo_zinix_habilitado === 1 ||
      Boolean(idLojaZinix)
  )

  if (!isEnabled && role !== "master_admin") {
    return {
      ok: false,
      status: 403,
      error:
        "O módulo Bancos 2 / Simulações 2 (Zinix) não está habilitado para esta loja. Entre em contato com o administrador.",
    }
  }

  return {
    ok: true,
    role: role || "client",
    clientConfig,
    idLojaZinix,
    isEnabled,
  }
}
