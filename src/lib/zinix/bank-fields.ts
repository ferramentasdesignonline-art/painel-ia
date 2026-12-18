/**
 * src/lib/zinix/bank-fields.ts
 *
 * Regras compartilhadas (client + server) sobre os campos de conexão de cada banco
 * e sobre o status de um banco. Não importa nada com token: pode ir para o navegador.
 */

export interface BankField {
  key: string
  label: string
  type?: string
  placeholder?: string
  sensitive?: boolean
  optional?: boolean
}

/**
 * Bancos em que o schema oficial traz campos a mais que, na prática, não são
 * necessários para conectar. Mesma regra usada em Bancos 2.
 */
export const SIMPLIFIED_BANK_PRIMARY_KEYS: Record<string, string[]> = {
  pan: ["usuario", "senha", "retorno_percentual"],
  bradesco: ["login", "senha", "retorno_percentual"],
  // BV: só a versão nova (v2) — login do portal, CPF do agente certificado e senha
  bv: ["login", "cpf_agente", "senha"],
}

/** Campos que o cliente precisa preencher para conectar o banco (só os obrigatórios). */
export function getRequiredBankFields<T extends BankField>(bankCode: string, fields: T[]): T[] {
  const code = String(bankCode || "").toLowerCase()
  const simplified = SIMPLIFIED_BANK_PRIMARY_KEYS[code]
  if (simplified) {
    const primary = simplified
      .map((k) => fields.find((f) => f.key === k))
      .filter(Boolean) as T[]
    if (primary.length > 0) return primary
  }
  const required = fields.filter((f) => !f.optional)
  return required.length > 0 ? required : fields
}

export type BankConnectionState = "conectado" | "em_validacao" | "erro" | "desativado" | "disponivel"

export function getBankConnectionState(b: {
  status?: string
  enabled_for_simulation?: boolean
  health?: string
  configured?: boolean
}): BankConnectionState {
  if (b.status === "active" && b.enabled_for_simulation) return "conectado"
  if (b.status === "error" || b.health === "credential_error") return "erro"
  if (b.status === "pending" || b.status === "validating" || b.status === "active") return "em_validacao"
  if (b.status === "disabled") return "desativado"
  return "disponivel"
}

/**
 * Para liberar o "Finalizar": o banco já recebeu as credenciais do cliente
 * (conectado ou em validação pela equipe bancária).
 */
export function bankHasCredentialsSent(b: Parameters<typeof getBankConnectionState>[0]): boolean {
  const s = getBankConnectionState(b)
  return s === "conectado" || s === "em_validacao"
}
