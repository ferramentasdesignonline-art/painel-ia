/**
 * src/lib/nocodb/sistema.ts
 *
 * Módulo de acesso ao NocoDB para as tabelas principais do Sistema Dash IA
 * Base NocoDB: Sistema Dash IA (phlpcm1vv49x1ka)
 */

const NOCODB_URL = (process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host").replace(/\/+$/, "");
const NOCODB_TOKEN = process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u";
export const SISTEMA_BASE_ID = "phlpcm1vv49x1ka";

export const SISTEMA_TABLES = {
  CLIENTES: "mjdblijq92ayvua",
  ADMINS: "m8ud3tl4c480iaj",
  FUNIS: "my69qadj49wz4yw",
  ETAPAS_FUNIL: "m01vrpxdyz0nmce",
  LEAD_POSICOES: "mfjx794okbm7959",
  LEAD_HISTORICO: "mxmb25ssa3tbcc1",
  LEADS_MANUAIS: "mzjtof1nbbhu8dy",
  TAGS: "mrkmdcmmhmjsob6",
  LEAD_TAGS: "mwmil2suropx22w",
  ANALISES: "mhpfeq6riok04jb",
  ONBOARDINGS: "m5b8egpou3vhuas",
  VEICULOS_ESTOQUE: "mnu9ele2q9f1j2v",
};

// Cache de mapeamento de UUID antigo -> NocoDB Id para evitar chamadas redundantes
const clientIdCache = new Map<string, number>();
const etapaIdCache = new Map<string, number>();

/**
 * Normaliza um registro do NocoDB para garantir compatibilidade com código existente
 * que espera propriedades minúsculas (ex: id, cliente_id, funil_id, etc.)
 */
export function normalizeRecord<T = any>(record: any): T {
  if (!record || typeof record !== "object") return record;
  const copy: any = { ...record };

  if (copy.Id !== undefined && copy.id === undefined) {
    copy.id = copy.Id;
  }
  if (copy.Id === undefined && copy.id === undefined && copy.token !== undefined) {
    copy.id = copy.token;
    copy.Id = copy.token;
  }
  if (copy["sistema-dash-ia_clientes_id"] !== undefined && copy.cliente_id === undefined) {
    copy.cliente_id = copy["sistema-dash-ia_clientes_id"];
  }
  if (copy["sistema-dash-ia_funis_id"] !== undefined && copy.funil_id === undefined) {
    copy.funil_id = copy["sistema-dash-ia_funis_id"];
  }
  if (copy["sistema-dash-ia_etapas_funil_id"] !== undefined && copy.etapa_id === undefined) {
    copy.etapa_id = copy["sistema-dash-ia_etapas_funil_id"];
  }
  if (copy["sistema-dash-ia_tags_id"] !== undefined && copy.tag_id === undefined) {
    copy.tag_id = copy["sistema-dash-ia_tags_id"];
  }
  if (copy.CreatedAt !== undefined && copy.created_at === undefined) {
    copy.created_at = copy.CreatedAt;
  }
  if (copy.UpdatedAt !== undefined && copy.updated_at === undefined) {
    copy.updated_at = copy.UpdatedAt;
  }
  if (copy['gpt-4o-mini'] !== undefined && copy.gpt_4o_mini === undefined) copy.gpt_4o_mini = copy['gpt-4o-mini'];
  if (copy['gpt-4.1-mini'] !== undefined && copy.gpt_4_1_mini === undefined) copy.gpt_4_1_mini = copy['gpt-4.1-mini'];
  if (copy['gpt-4o'] !== undefined && copy.gpt_4o === undefined) copy.gpt_4o = copy['gpt-4o'];
  if (copy['gpt-5.4'] !== undefined && copy.gpt_5_4 === undefined) copy.gpt_5_4 = copy['gpt-5.4'];
  if (copy['gpt-5.4-mini'] !== undefined && copy.gpt_5_4_mini === undefined) copy.gpt_5_4_mini = copy['gpt-5.4-mini'];

  return copy as T;
}

/**
 * Executa requisição autenticada ao NocoDB
 */
async function nocoRequest(path: string, options: RequestInit = {}): Promise<any> {
  const url = `${NOCODB_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = {
    "xc-token": NOCODB_TOKEN,
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`[NocoDB Error] ${options.method || "GET"} ${url} -> status ${res.status}:`, text);
    throw new Error(`NocoDB Error ${res.status}: ${text}`);
  }

  // Se resposta vazia (ex: 204 ou DELETE)
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return await res.json();
  }
  return null;
}

// ==========================================
// CLIENTES
// ==========================================

/**
 * Converte qualquer identificador de cliente (Id numérico, string de número, ou UUID antigo)
 * para o NocoDB Id numérico correspondente.
 */
export async function resolveNocoDBClientId(input: any): Promise<number | null> {
  if (input === null || input === undefined) return null;
  if (typeof input === "object") {
    input = input.Id ?? input.id;
  }

  if (typeof input === "number") return input;

  const str = String(input).trim();
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }

  if (clientIdCache.has(str)) {
    return clientIdCache.get(str)!;
  }

  try {
    const where = encodeURIComponent(`(uuid_antigo,eq,${str})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records?where=${where}&limit=1`
    );
    const client = data.list?.[0];
    if (client?.Id) {
      clientIdCache.set(str, client.Id);
      return client.Id;
    }
  } catch (err) {
    console.warn("Erro ao resolver clienteId no NocoDB:", err);
  }

  return null;
}

/**
 * Retorna todos os clientes do NocoDB
 */
export async function getNocoDBClientes(options?: { activeOnly?: boolean }): Promise<any[]> {
  try {
    let whereClause = "";
    if (options?.activeOnly) {
      whereClause = `?where=${encodeURIComponent("(active,eq,true)")}&limit=1000&sort=-Id`;
    } else {
      whereClause = `?limit=1000&sort=-Id`;
    }

    const data = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records${whereClause}`);
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBClientes:", err);
    return [];
  }
}

/**
 * Retorna um cliente por ID (numérico ou UUID antigo)
 */
export async function getNocoDBClienteById(id: string | number): Promise<any | null> {
  if (!id) return null;
  const isNum = !isNaN(Number(id));

  try {
    if (isNum) {
      const rec = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records/${id}`);
      return rec ? normalizeRecord(rec) : null;
    }

    const resolvedId = await resolveNocoDBClientId(id);
    if (resolvedId) {
      const rec = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records/${resolvedId}`);
      return rec ? normalizeRecord(rec) : null;
    }

    // Tenta por uuid_antigo diretamente
    const where = encodeURIComponent(`(uuid_antigo,eq,${id})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records?where=${where}&limit=1`
    );
    return data.list?.[0] ? normalizeRecord(data.list[0]) : null;
  } catch (err) {
    console.error("Erro em getNocoDBClienteById:", err);
    return null;
  }
}

/**
 * Formata telefone brasileiro no padrão (XX) XXXXX-XXXX ou (XX) XXXX-XXXX (sem DDI 55)
 */
export function formatPhoneStandard(val: any): string {
  if (!val) return "";
  const raw = String(val).replace(/\D/g, "");
  const clean = (raw.startsWith("55") && raw.length >= 12 ? raw.slice(2) : raw).slice(0, 11);
  if (clean.length < 10) return "";
  if (clean.length === 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6, 10)}`;
  return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7, 11)}`;
}

/**
 * Padroniza notificacao_whatsapp como "(XX) XXXXX-XXXX, (XX) XXXXX-XXXX"
 */
export function normalizeNotificacaoWhatsapp(val: any): string | null {
  if (!val) return null;
  let items: any[] = [];
  if (Array.isArray(val)) {
    items = val;
  } else if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        items = Array.isArray(parsed) ? parsed : [trimmed];
      } catch {
        items = trimmed.split(/[,;\n]+/);
      }
    } else {
      items = trimmed.split(/[,;\n]+/);
    }
  } else {
    items = [String(val)];
  }
  const formatted = Array.from(new Set(items.map(formatPhoneStandard).filter(Boolean)));
  return formatted.length > 0 ? formatted.join(", ") : null;
}

/**
 * Padroniza ia_horarios no banco sempre como JSON {"seg_sex":"...","sabado":"...","domingo":"..."}
 */
export function normalizeIaHorarios(val: any): string | null {
  if (!val) return null;
  if (typeof val === "object" && !Array.isArray(val)) {
    return JSON.stringify({
      seg_sex: String(val.seg_sex || val.segunda_sexta || "08:00 às 18:00").trim(),
      sabado: String(val.sabado || "08:00 às 13:00").trim(),
      domingo: String(val.domingo || val.domingo_feriados || "Fechado").trim(),
    });
  }
  const str = String(val).trim();
  if (!str) return null;
  if (str.startsWith("{")) {
    try {
      const obj = JSON.parse(str);
      return JSON.stringify({
        seg_sex: String(obj.seg_sex || obj.segunda_sexta || "08:00 às 18:00").trim(),
        sabado: String(obj.sabado || "08:00 às 13:00").trim(),
        domingo: String(obj.domingo || obj.domingo_feriados || "Fechado").trim(),
      });
    } catch {}
  }
  const segSexMatch = str.match(/Segunda a Sexta:\s*([^|]+)/i);
  const sabMatch = str.match(/S[áa]bado:\s*([^|]+)/i);
  const domMatch = str.match(/Domingo(?: e Feriados)?:\s*([^|]+)/i);
  return JSON.stringify({
    seg_sex: segSexMatch ? segSexMatch[1].trim() : str,
    sabado: sabMatch ? sabMatch[1].trim() : "08:00 às 13:00",
    domingo: domMatch ? domMatch[1].trim() : "Fechado",
  });
}

/**
 * Padroniza ia_instagram sempre começando com @ (ex: @sualoja)
 */
export function normalizeIaInstagram(val: any): string | null {
  if (val === null || val === undefined) return null;
  let str = String(val).trim();
  if (!str) return null;
  const urlMatch = str.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (urlMatch && urlMatch[1]) {
    return `@${urlMatch[1]}`;
  }
  return `@${str.replace(/^@+/, "").trim()}`;
}

/**
 * Cria um novo cliente no NocoDB
 */
export async function createNocoDBCliente(data: any): Promise<any> {
  const payload: any = {
    nome: data.nome,
    slug: data.slug,
    cnpj: data.cnpj ? String(data.cnpj).trim() : null,
    email: data.email?.trim().toLowerCase(),
    senha: data.senha || data.password || "",
    active: data.active !== undefined ? Boolean(data.active) : true,
    tabela_leads: data.tabela_leads || null,
    tabela_bloqueios: data.tabela_bloqueios || null,
    tabela_memoria: data.tabela_memoria || null,
    tabela_estoque: data.tabela_estoque || null,
    supabase_url: data.supabase_url || null,
    supabase_anon_key: data.supabase_anon_key || null,
    supabase_service_role_key: data.supabase_service_role_key || null,
    whatsapp_token: data.whatsapp_token || null,
    tipo_atendimento: data.tipo_atendimento || "com_ia",
    nome_instancia: data.nome_instancia ? data.nome_instancia.trim() : null,
    whatsapp_instancia: data.whatsapp_instancia ? data.whatsapp_instancia.trim() : (data.nome_instancia ? data.nome_instancia.trim() : null),
    whatsapp_provider: data.whatsapp_provider || (data.nome_instancia ? 'uazapi' : null),
    whatsapp_api_url: data.whatsapp_api_url || (data.nome_instancia ? 'https://designonline.uazapi.com' : null),
    modulo_bancos_habilitado: Boolean(data.modulo_bancos_habilitado),
    credere_store_id: data.credere_store_id ? String(data.credere_store_id) : null,
    config_simulacao: data.config_simulacao ? (typeof data.config_simulacao === 'object' ? JSON.stringify(data.config_simulacao) : String(data.config_simulacao)) : null,
    js_simulacao_credere: data.js_simulacao_credere ? String(data.js_simulacao_credere) : null,
    modulo_zinix_habilitado: Boolean(data.modulo_zinix_habilitado),
    id_loja_zinix: data.id_loja_zinix ? String(data.id_loja_zinix).trim() : null,
    simulacao_resposta_cliente: data.simulacao_resposta_cliente ? String(data.simulacao_resposta_cliente).trim() : null,
    js_simulacao_zinix: data.js_simulacao_zinix ? String(data.js_simulacao_zinix) : null,
  };

  if (data.ia_configurada !== undefined) payload.ia_configurada = Boolean(data.ia_configurada);
  if (data.ia_ativa !== undefined) payload.ia_ativa = Boolean(data.ia_ativa);
  if (data.ia_autorizada !== undefined) payload.ia_autorizada = Boolean(data.ia_autorizada);
  if (data.ia_ativacao_solicitada !== undefined) payload.ia_ativacao_solicitada = Boolean(data.ia_ativacao_solicitada);
  if (data.ia_falar_assistente_virtual !== undefined) payload.ia_falar_assistente_virtual = Boolean(data.ia_falar_assistente_virtual);
  if (data.ia_numeros_teste !== undefined || data.numeros_teste !== undefined) {
    const rawNum = data.ia_numeros_teste !== undefined ? data.ia_numeros_teste : data.numeros_teste;
    payload.ia_numeros_teste = typeof rawNum === 'object' ? JSON.stringify(rawNum) : (rawNum ? String(rawNum) : null);
  }
  if (data.ia_nome !== undefined) payload.ia_nome = data.ia_nome;
  if (data.ia_site !== undefined) payload.ia_site = data.ia_site ? String(data.ia_site).trim() : null;
  if (data.ia_prompt !== undefined) payload.ia_prompt = data.ia_prompt ? String(data.ia_prompt) : null;
  if (data.ia_prompt_modo !== undefined) payload.ia_prompt_modo = data.ia_prompt_modo ? String(data.ia_prompt_modo) : null;
  if (data.prompt_followup !== undefined) payload.prompt_followup = data.prompt_followup ? String(data.prompt_followup) : null;
  if (data.ia_tom_voz !== undefined) payload.ia_tom_voz = data.ia_tom_voz;
  if (data.ia_regras_prompt !== undefined) payload.ia_regras_prompt = data.ia_regras_prompt;
  if (data.ia_endereco !== undefined) payload.ia_endereco = typeof data.ia_endereco === 'object' ? JSON.stringify(data.ia_endereco) : data.ia_endereco;
  if (data.ia_horarios !== undefined) payload.ia_horarios = normalizeIaHorarios(data.ia_horarios);
  if (data.datas_especiais !== undefined) payload.datas_especiais = data.datas_especiais === null ? null : (typeof data.datas_especiais === 'string' ? data.datas_especiais : JSON.stringify(data.datas_especiais));
  if (data.ia_dias_resposta !== undefined) payload.ia_dias_resposta = typeof data.ia_dias_resposta === 'object' ? JSON.stringify(data.ia_dias_resposta) : data.ia_dias_resposta;
  if (data.ia_instagram !== undefined) payload.ia_instagram = normalizeIaInstagram(data.ia_instagram);
  if (data.credere_token !== undefined) payload.credere_token = data.credere_token;
  if (data.credere_bancos !== undefined) payload.credere_bancos = typeof data.credere_bancos === 'object' ? JSON.stringify(data.credere_bancos) : data.credere_bancos;
  if (data.notificacao_modo !== undefined) {
    if (data.notificacao_modo === 'roleta') {
      payload.notificacao_modo = 'roleta';
      payload.notificacao_whatsapp = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
      if (Array.isArray(data.notificacao_vendedores) && data.notificacao_vendedores.length > 0) {
        payload.notificacao_vendedores = JSON.stringify(data.notificacao_vendedores);
      } else if (typeof data.notificacao_vendedores === 'string' && data.notificacao_vendedores.trim() !== '' && data.notificacao_vendedores !== '[]' && data.notificacao_vendedores !== 'null') {
        payload.notificacao_vendedores = data.notificacao_vendedores;
      } else {
        payload.notificacao_vendedores = null;
      }
    } else if (data.notificacao_modo === 'loja_fixo' || data.notificacao_modo === 'fixo') {
      payload.notificacao_modo = 'loja_fixo';
      payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
    } else if (data.notificacao_modo === 'instancia_fixa') {
      payload.notificacao_modo = 'instancia_fixa';
      payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = data.notificacao_instancia_nome ? String(data.notificacao_instancia_nome).trim() : null;
      payload.notificacao_instancia_token = data.notificacao_instancia_token ? String(data.notificacao_instancia_token).trim() : null;
    } else {
      payload.notificacao_modo = null;
      payload.notificacao_whatsapp = null;
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
    }
  } else {
    if (data.notificacao_whatsapp !== undefined) payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
    if (data.notificacao_vendedores !== undefined) {
      if (Array.isArray(data.notificacao_vendedores) && data.notificacao_vendedores.length > 0) {
        payload.notificacao_vendedores = JSON.stringify(data.notificacao_vendedores);
      } else if (typeof data.notificacao_vendedores === 'string' && data.notificacao_vendedores.trim() !== '' && data.notificacao_vendedores !== '[]' && data.notificacao_vendedores !== 'null') {
        payload.notificacao_vendedores = data.notificacao_vendedores;
      } else {
        payload.notificacao_vendedores = null;
      }
    }
    if (data.notificacao_instancia_nome !== undefined) payload.notificacao_instancia_nome = data.notificacao_instancia_nome;
    if (data.notificacao_instancia_token !== undefined) payload.notificacao_instancia_token = data.notificacao_instancia_token;
  }
  if (data.comportamento_envio !== undefined) payload.comportamento_envio = typeof data.comportamento_envio === 'object' ? JSON.stringify(data.comportamento_envio) : data.comportamento_envio;
  if (data.followup_config !== undefined) payload.followup_config = typeof data.followup_config === 'object' ? JSON.stringify(data.followup_config) : data.followup_config;
  if (data.llm_provider !== undefined) payload.llm_provider = data.llm_provider;
  if (data.llm_model !== undefined) payload.llm_model = data.llm_model;
  if (data.llm_temperature !== undefined) payload.llm_temperature = Number(data.llm_temperature);
  if (data.openai_token !== undefined || data.llm_api_key !== undefined) {
    const tokenVal = data.openai_token !== undefined ? data.openai_token : data.llm_api_key;
    payload.openai_token = tokenVal;
    payload.llm_api_key = tokenVal;
  }
  if (data['gpt-4o-mini'] !== undefined || data.gpt_4o_mini !== undefined) payload['gpt-4o-mini'] = data['gpt-4o-mini'] !== undefined ? data['gpt-4o-mini'] : data.gpt_4o_mini;
  if (data['gpt-4.1-mini'] !== undefined || data.gpt_4_1_mini !== undefined) payload['gpt-4.1-mini'] = data['gpt-4.1-mini'] !== undefined ? data['gpt-4.1-mini'] : data.gpt_4_1_mini;
  if (data['gpt-4o'] !== undefined || data.gpt_4o !== undefined) payload['gpt-4o'] = data['gpt-4o'] !== undefined ? data['gpt-4o'] : data.gpt_4o;
  if (data['gpt-5.4'] !== undefined || data.gpt_5_4 !== undefined) payload['gpt-5.4'] = data['gpt-5.4'] !== undefined ? data['gpt-5.4'] : data.gpt_5_4;
  if (data['gpt-5.4-mini'] !== undefined || data.gpt_5_4_mini !== undefined) payload['gpt-5.4-mini'] = data['gpt-5.4-mini'] !== undefined ? data['gpt-5.4-mini'] : data.gpt_5_4_mini;
  if (data.canais_config !== undefined) payload.canais_config = typeof data.canais_config === 'object' ? JSON.stringify(data.canais_config) : data.canais_config;
  if (data.followup_modo !== undefined) payload.followup_modo = data.followup_modo;
  if (data.fluxo_atendimento !== undefined) payload.fluxo_atendimento = typeof data.fluxo_atendimento === 'object' ? JSON.stringify(data.fluxo_atendimento) : data.fluxo_atendimento;
  if (data.estoque_sync_config !== undefined) {
    payload.estoque_sync_config = data.estoque_sync_config !== null && typeof data.estoque_sync_config === 'object'
      ? JSON.stringify(data.estoque_sync_config)
      : (data.estoque_sync_config || null);
  }
  if (data.etiquetas_backup !== undefined) {
    payload.etiquetas_backup = data.etiquetas_backup !== null && typeof data.etiquetas_backup === 'object'
      ? JSON.stringify(data.etiquetas_backup)
      : (data.etiquetas_backup || null);
  }

  if (data.uuid_antigo) {
    payload.uuid_antigo = data.uuid_antigo;
  }

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Atualiza um cliente existente no NocoDB
 */
export async function updateNocoDBCliente(id: string | number, data: any): Promise<boolean> {
  const resolvedId = await resolveNocoDBClientId(id);
  if (!resolvedId) return false;

  const payload: any = {
    Id: resolvedId,
  };

  if (data.nome !== undefined) payload.nome = data.nome;
  if (data.slug !== undefined) payload.slug = data.slug;
  if (data.cnpj !== undefined) payload.cnpj = data.cnpj ? String(data.cnpj).trim() : null;
  if (data.email !== undefined) payload.email = data.email?.trim().toLowerCase();
  if (data.senha !== undefined || data.password !== undefined) payload.senha = data.senha || data.password;
  if (data.active !== undefined) payload.active = Boolean(data.active);
  if (data.tabela_leads !== undefined) payload.tabela_leads = data.tabela_leads;
  if (data.tabela_bloqueios !== undefined) payload.tabela_bloqueios = data.tabela_bloqueios;
  if (data.tabela_memoria !== undefined) payload.tabela_memoria = data.tabela_memoria;
  if (data.tabela_estoque !== undefined) payload.tabela_estoque = data.tabela_estoque;
  if (data.supabase_url !== undefined) payload.supabase_url = data.supabase_url;
  if (data.supabase_anon_key !== undefined) payload.supabase_anon_key = data.supabase_anon_key;
  if (data.supabase_service_role_key !== undefined) payload.supabase_service_role_key = data.supabase_service_role_key;
  if (data.whatsapp_token !== undefined) payload.whatsapp_token = data.whatsapp_token;
  if (data.tipo_atendimento !== undefined) payload.tipo_atendimento = data.tipo_atendimento;
  if (data.nome_instancia !== undefined) {
    const instName = data.nome_instancia ? String(data.nome_instancia).trim() : null;
    payload.nome_instancia = instName;
    if (data.whatsapp_instancia === undefined && instName) {
      payload.whatsapp_instancia = instName;
    }
    if (data.whatsapp_provider === undefined && instName) {
      payload.whatsapp_provider = 'uazapi';
    }
    if (data.whatsapp_api_url === undefined && instName) {
      payload.whatsapp_api_url = 'https://designonline.uazapi.com';
    }
  }
  if (data.whatsapp_instancia !== undefined) payload.whatsapp_instancia = data.whatsapp_instancia ? String(data.whatsapp_instancia).trim() : null;
  if (data.whatsapp_provider !== undefined) payload.whatsapp_provider = data.whatsapp_provider || null;
  if (data.whatsapp_api_url !== undefined) payload.whatsapp_api_url = data.whatsapp_api_url || null;
  if (data.modulo_bancos_habilitado !== undefined) payload.modulo_bancos_habilitado = Boolean(data.modulo_bancos_habilitado);
  if (data.credere_store_id !== undefined) payload.credere_store_id = data.credere_store_id ? String(data.credere_store_id) : null;
  if (data.config_simulacao !== undefined) payload.config_simulacao = data.config_simulacao ? (typeof data.config_simulacao === 'object' ? JSON.stringify(data.config_simulacao) : String(data.config_simulacao)) : null;
  if (data.js_simulacao_credere !== undefined) payload.js_simulacao_credere = data.js_simulacao_credere ? String(data.js_simulacao_credere) : null;
  if (data.modulo_zinix_habilitado !== undefined) payload.modulo_zinix_habilitado = Boolean(data.modulo_zinix_habilitado);
  if (data.id_loja_zinix !== undefined) payload.id_loja_zinix = data.id_loja_zinix ? String(data.id_loja_zinix).trim() : null;
  if (data.simulacao_resposta_cliente !== undefined) payload.simulacao_resposta_cliente = data.simulacao_resposta_cliente ? String(data.simulacao_resposta_cliente).trim() : null;
  if (data.js_simulacao_zinix !== undefined) payload.js_simulacao_zinix = data.js_simulacao_zinix ? String(data.js_simulacao_zinix) : null;
  if (data.ia_nome !== undefined) payload.ia_nome = data.ia_nome;
  if (data.ia_site !== undefined) payload.ia_site = data.ia_site ? String(data.ia_site).trim() : null;
  if (data.ia_prompt !== undefined) payload.ia_prompt = data.ia_prompt ? String(data.ia_prompt) : null;
  if (data.ia_prompt_modo !== undefined) payload.ia_prompt_modo = data.ia_prompt_modo ? String(data.ia_prompt_modo) : null;
  if (data.prompt_followup !== undefined) payload.prompt_followup = data.prompt_followup ? String(data.prompt_followup) : null;
  if (data.ia_autorizada !== undefined) payload.ia_autorizada = Boolean(data.ia_autorizada);
  if (data.ia_ativacao_solicitada !== undefined) payload.ia_ativacao_solicitada = Boolean(data.ia_ativacao_solicitada);
  if (data.ia_tom_voz !== undefined) payload.ia_tom_voz = data.ia_tom_voz;
  if (data.ia_regras_prompt !== undefined) payload.ia_regras_prompt = data.ia_regras_prompt;
  if (data.ia_endereco !== undefined) payload.ia_endereco = typeof data.ia_endereco === 'object' ? JSON.stringify(data.ia_endereco) : data.ia_endereco;
  if (data.ia_horarios !== undefined) payload.ia_horarios = normalizeIaHorarios(data.ia_horarios);
  if (data.datas_especiais !== undefined) payload.datas_especiais = data.datas_especiais === null ? null : (typeof data.datas_especiais === 'string' ? data.datas_especiais : JSON.stringify(data.datas_especiais));
  if (data.ia_dias_resposta !== undefined) payload.ia_dias_resposta = typeof data.ia_dias_resposta === 'object' ? JSON.stringify(data.ia_dias_resposta) : data.ia_dias_resposta;
  if (data.ia_instagram !== undefined) payload.ia_instagram = normalizeIaInstagram(data.ia_instagram);
  if (data.credere_token !== undefined) payload.credere_token = data.credere_token;
  if (data.credere_bancos !== undefined) payload.credere_bancos = typeof data.credere_bancos === 'object' ? JSON.stringify(data.credere_bancos) : data.credere_bancos;
  if (data.notificacao_modo !== undefined) {
    if (data.notificacao_modo === 'roleta') {
      payload.notificacao_modo = 'roleta';
      payload.notificacao_whatsapp = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
      if (Array.isArray(data.notificacao_vendedores) && data.notificacao_vendedores.length > 0) {
        payload.notificacao_vendedores = JSON.stringify(data.notificacao_vendedores);
      } else if (typeof data.notificacao_vendedores === 'string' && data.notificacao_vendedores.trim() !== '' && data.notificacao_vendedores !== '[]' && data.notificacao_vendedores !== 'null') {
        payload.notificacao_vendedores = data.notificacao_vendedores;
      } else {
        payload.notificacao_vendedores = null;
      }
    } else if (data.notificacao_modo === 'loja_fixo' || data.notificacao_modo === 'fixo') {
      payload.notificacao_modo = 'loja_fixo';
      payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
    } else if (data.notificacao_modo === 'instancia_fixa') {
      payload.notificacao_modo = 'instancia_fixa';
      payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = data.notificacao_instancia_nome ? String(data.notificacao_instancia_nome).trim() : null;
      payload.notificacao_instancia_token = data.notificacao_instancia_token ? String(data.notificacao_instancia_token).trim() : null;
    } else {
      payload.notificacao_modo = null;
      payload.notificacao_whatsapp = null;
      payload.notificacao_vendedores = null;
      payload.notificacao_instancia_nome = null;
      payload.notificacao_instancia_token = null;
    }
  } else {
    if (data.notificacao_whatsapp !== undefined) payload.notificacao_whatsapp = normalizeNotificacaoWhatsapp(data.notificacao_whatsapp);
    if (data.notificacao_vendedores !== undefined) {
      if (Array.isArray(data.notificacao_vendedores) && data.notificacao_vendedores.length > 0) {
        payload.notificacao_vendedores = JSON.stringify(data.notificacao_vendedores);
      } else if (typeof data.notificacao_vendedores === 'string' && data.notificacao_vendedores.trim() !== '' && data.notificacao_vendedores !== '[]' && data.notificacao_vendedores !== 'null') {
        payload.notificacao_vendedores = data.notificacao_vendedores;
      } else {
        payload.notificacao_vendedores = null;
      }
    }
    if (data.notificacao_instancia_nome !== undefined) payload.notificacao_instancia_nome = data.notificacao_instancia_nome;
    if (data.notificacao_instancia_token !== undefined) payload.notificacao_instancia_token = data.notificacao_instancia_token;
  }
  if (data.comportamento_envio !== undefined) payload.comportamento_envio = typeof data.comportamento_envio === 'object' ? JSON.stringify(data.comportamento_envio) : data.comportamento_envio;
  if (data.followup_config !== undefined) payload.followup_config = typeof data.followup_config === 'object' ? JSON.stringify(data.followup_config) : data.followup_config;
  if (data.llm_provider !== undefined) payload.llm_provider = data.llm_provider;
  if (data.llm_model !== undefined) payload.llm_model = data.llm_model;
  if (data.llm_temperature !== undefined) payload.llm_temperature = Number(data.llm_temperature);
  if (data.openai_token !== undefined || data.llm_api_key !== undefined) {
    const tokenVal = data.openai_token !== undefined ? data.openai_token : data.llm_api_key;
    payload.openai_token = tokenVal;
    payload.llm_api_key = tokenVal;
  }
  if (data['gpt-4o-mini'] !== undefined || data.gpt_4o_mini !== undefined) payload['gpt-4o-mini'] = data['gpt-4o-mini'] !== undefined ? data['gpt-4o-mini'] : data.gpt_4o_mini;
  if (data['gpt-4.1-mini'] !== undefined || data.gpt_4_1_mini !== undefined) payload['gpt-4.1-mini'] = data['gpt-4.1-mini'] !== undefined ? data['gpt-4.1-mini'] : data.gpt_4_1_mini;
  if (data['gpt-4o'] !== undefined || data.gpt_4o !== undefined) payload['gpt-4o'] = data['gpt-4o'] !== undefined ? data['gpt-4o'] : data.gpt_4o;
  if (data['gpt-5.4'] !== undefined || data.gpt_5_4 !== undefined) payload['gpt-5.4'] = data['gpt-5.4'] !== undefined ? data['gpt-5.4'] : data.gpt_5_4;
  if (data['gpt-5.4-mini'] !== undefined || data.gpt_5_4_mini !== undefined) payload['gpt-5.4-mini'] = data['gpt-5.4-mini'] !== undefined ? data['gpt-5.4-mini'] : data.gpt_5_4_mini;
  if (data.canais_config !== undefined) payload.canais_config = typeof data.canais_config === 'object' ? JSON.stringify(data.canais_config) : data.canais_config;
  if (data.followup_modo !== undefined) payload.followup_modo = data.followup_modo;
  if (data.fluxo_atendimento !== undefined) payload.fluxo_atendimento = typeof data.fluxo_atendimento === 'object' ? JSON.stringify(data.fluxo_atendimento) : data.fluxo_atendimento;
  if (data.estoque_sync_config !== undefined) {
    payload.estoque_sync_config = data.estoque_sync_config !== null && typeof data.estoque_sync_config === 'object'
      ? JSON.stringify(data.estoque_sync_config)
      : (data.estoque_sync_config || null);
  }
  if (data.etiquetas_backup !== undefined) {
    payload.etiquetas_backup = data.etiquetas_backup !== null && typeof data.etiquetas_backup === 'object'
      ? JSON.stringify(data.etiquetas_backup)
      : (data.etiquetas_backup || null);
  }
  if (data.ia_configurada !== undefined) payload.ia_configurada = Boolean(data.ia_configurada);
  if (data.ia_ativa !== undefined) payload.ia_ativa = Boolean(data.ia_ativa);
  if (data.ia_falar_assistente_virtual !== undefined) payload.ia_falar_assistente_virtual = Boolean(data.ia_falar_assistente_virtual);
  if (data.ia_numeros_teste !== undefined || data.numeros_teste !== undefined) {
    const rawNum = data.ia_numeros_teste !== undefined ? data.ia_numeros_teste : data.numeros_teste;
    payload.ia_numeros_teste = typeof rawNum === 'object' ? JSON.stringify(rawNum) : (rawNum ? String(rawNum) : null);
  }

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  return true;
}

/**
 * Exclui um cliente no NocoDB
 */
export async function deleteNocoDBCliente(id: string | number): Promise<boolean> {
  const resolvedId = await resolveNocoDBClientId(id);
  if (!resolvedId) return false;

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.CLIENTES}/records`, {
    method: "DELETE",
    body: JSON.stringify({ Id: resolvedId }),
  });

  return true;
}

// ==========================================
// FUNIS & ETAPAS
// ==========================================

/**
 * Converte qualquer identificador de etapa para o NocoDB Id numérico
 */
export async function resolveNocoDBEtapaId(input: any): Promise<number | null> {
  if (input === null || input === undefined) return null;
  if (typeof input === "object") input = input.Id ?? input.id;
  if (typeof input === "number") return input;

  const str = String(input).trim();
  if (/^\d+$/.test(str)) return parseInt(str, 10);

  if (etapaIdCache.has(str)) return etapaIdCache.get(str)!;

  try {
    const where = encodeURIComponent(`(uuid_antigo,eq,${str})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.ETAPAS_FUNIL}/records?where=${where}&limit=1`
    );
    const etapa = data.list?.[0];
    if (etapa?.Id) {
      etapaIdCache.set(str, etapa.Id);
      return etapa.Id;
    }
  } catch (err) {
    console.warn("Erro ao resolver etapaId no NocoDB:", err);
  }

  return null;
}

/**
 * Busca o funil de um cliente
 */
export async function getNocoDBFunil(clienteId: string | number): Promise<any | null> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return null;

  try {
    const where = encodeURIComponent(`(sistema-dash-ia_clientes_id,eq,${nocoClientId})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.FUNIS}/records?where=${where}&limit=1`
    );
    const funil = data.list?.[0];
    return funil ? normalizeRecord(funil) : null;
  } catch (err) {
    console.error("Erro em getNocoDBFunil:", err);
    return null;
  }
}

/**
 * Cria um funil para o cliente
 */
export async function createNocoDBFunil(
  clienteId: string | number,
  nome = "Funil Principal",
  meta_followup = 5
): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) throw new Error("Cliente não encontrado para criar funil");

  const payload = {
    nome,
    meta_followup: Number(meta_followup) || 5,
    "sistema-dash-ia_clientes_id": nocoClientId,
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.FUNIS}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Atualiza dados do funil (nome, meta_followup)
 */
export async function updateNocoDBFunil(
  clienteId: string | number,
  data: { nome?: string; meta_followup?: number }
): Promise<boolean> {
  const funil = await getNocoDBFunil(clienteId);
  if (!funil?.Id) return false;

  const payload: any = { Id: funil.Id };
  if (data.nome !== undefined) payload.nome = data.nome;
  if (data.meta_followup !== undefined) payload.meta_followup = Number(data.meta_followup);

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.FUNIS}/records`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  return true;
}

/**
 * Busca todas as etapas de um funil ordenadas por ordem
 */
export async function getNocoDBEtapasFunil(funilId: string | number): Promise<any[]> {
  const isNum = !isNaN(Number(funilId));
  const fId = isNum ? Number(funilId) : funilId;

  try {
    const where = encodeURIComponent(`(sistema-dash-ia_funis_id,eq,${fId})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.ETAPAS_FUNIL}/records?where=${where}&sort=ordem&limit=1000`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBEtapasFunil:", err);
    return [];
  }
}

/**
 * Cria uma nova etapa no funil
 */
export async function createNocoDBEtapa(data: {
  funil_id: string | number;
  nome: string;
  cor?: string;
  tipo?: string;
  ordem: number;
}): Promise<any> {
  const payload = {
    "sistema-dash-ia_funis_id": Number(data.funil_id),
    nome: data.nome,
    cor: data.cor || "#3b82f6",
    tipo: data.tipo || "manual",
    ordem: Number(data.ordem) || 1,
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ETAPAS_FUNIL}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Atualiza etapa (nome, cor, ordem, tipo)
 */
export async function updateNocoDBEtapa(
  etapaId: string | number,
  data: Partial<{ nome: string; cor: string; tipo: string; ordem: number }>
): Promise<boolean> {
  const resolvedId = await resolveNocoDBEtapaId(etapaId);
  if (!resolvedId) return false;

  const payload: any = { Id: resolvedId };
  if (data.nome !== undefined) payload.nome = data.nome;
  if (data.cor !== undefined) payload.cor = data.cor;
  if (data.tipo !== undefined) payload.tipo = data.tipo;
  if (data.ordem !== undefined) payload.ordem = Number(data.ordem);

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ETAPAS_FUNIL}/records`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  return true;
}

/**
 * Exclui uma etapa do funil
 */
export async function deleteNocoDBEtapa(etapaId: string | number): Promise<boolean> {
  const resolvedId = await resolveNocoDBEtapaId(etapaId);
  if (!resolvedId) return false;

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ETAPAS_FUNIL}/records`, {
    method: "DELETE",
    body: JSON.stringify({ Id: resolvedId }),
  });

  return true;
}

/**
 * Reordena etapas
 */
export async function reorderNocoDBEtapas(
  etapas: Array<{ id: string | number; ordem: number }>
): Promise<boolean> {
  for (const item of etapas) {
    const resolvedId = await resolveNocoDBEtapaId(item.id);
    if (resolvedId) {
      await updateNocoDBEtapa(resolvedId, { ordem: item.ordem });
    }
  }
  return true;
}

/**
 * Cria funil padrão com as 8 etapas oficiais no NocoDB
 */
export async function criarFunilPadraoNocoDB(clienteId: string | number): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return null;

  // 1. Cria ou reutiliza funil
  let funil = await getNocoDBFunil(nocoClientId);
  if (!funil) {
    funil = await createNocoDBFunil(nocoClientId, "Funil Principal", 5);
  }

  // 2. Cria as etapas oficiais se ainda não existirem
  const etapasExistentes = await getNocoDBEtapasFunil(funil.Id);
  if (etapasExistentes.length === 0) {
    const etapasPadrao = [
      { nome: "Em atendimento | Recontratar", cor: "#6366f1", ordem: 1, tipo: "em_atendimento" },
      { nome: "Visita - Agendada", cor: "#fed428", ordem: 2, tipo: "visita_agendada" },
      { nome: "Visita - Realizada", cor: "#9ab6c1", ordem: 3, tipo: "visita_realizada" },
      { nome: "Oportunidade - Ficha Aprovada | Troca | Entrada", cor: "#56ccb4", ordem: 4, tipo: "oportunidade" },
      { nome: "Ficha Reprovada", cor: "#ffc5c7", ordem: 5, tipo: "ficha_reprovada" },
      { nome: "Perdido | Qualificado", cor: "#9568cf", ordem: 6, tipo: "perdido_qualificado" },
      { nome: "Perdido | Desqualificado | Sem resposta", cor: "#83e421", ordem: 7, tipo: "perdido_desqualificado" },
      { nome: "Cliente", cor: "#64c4ff", ordem: 8, tipo: "cliente" },
    ];

    for (const ep of etapasPadrao) {
      await createNocoDBEtapa({
        funil_id: funil.Id,
        nome: ep.nome,
        cor: ep.cor,
        ordem: ep.ordem,
        tipo: ep.tipo,
      });
    }
  }

  return funil;
}

// ==========================================
// POSIÇÕES MANUAIS & HISTÓRICO DE LEADS
// ==========================================

/**
 * Busca posições manuais de leads salvas para um cliente
 */
export async function getNocoDBLeadPosicoes(
  clienteId: string | number,
  options?: { since?: Date }
): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    let where = `(sistema-dash-ia_clientes_id,eq,${nocoClientId})`;
    if (options?.since) {
      const iso = options.since.toISOString();
      where += `~and(movido_manualmente_em,ge,${iso})`;
    }

    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.LEAD_POSICOES}/records?where=${encodeURIComponent(where)}&limit=10000`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBLeadPosicoes:", err);
    return [];
  }
}

/**
 * Cria ou atualiza a posição manual de um lead
 */
export async function upsertNocoDBLeadPosicao(
  clienteId: string | number,
  leadId: string | number,
  etapaId: string | number,
  notas?: string
): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  const nocoEtapaId = await resolveNocoDBEtapaId(etapaId);
  if (!nocoClientId || !nocoEtapaId) return null;

  const leadIdStr = String(leadId).trim();

  // Verifica se já existe registro dessa posição para este lead
  const where = encodeURIComponent(
    `(sistema-dash-ia_clientes_id,eq,${nocoClientId})~and(lead_id,eq,${leadIdStr})`
  );
  const existing = await nocoRequest(
    `/api/v2/tables/${SISTEMA_TABLES.LEAD_POSICOES}/records?where=${where}&limit=1`
  );
  const record = existing.list?.[0];

  const nowIso = new Date().toISOString();

  if (record) {
    const payload: any = {
      Id: record.Id,
      "sistema-dash-ia_etapas_funil_id": nocoEtapaId,
      movido_manualmente_em: nowIso,
    };
    if (notas !== undefined) payload.notas = notas;

    const updated = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEAD_POSICOES}/records`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return normalizeRecord(updated);
  } else {
    const payload: any = {
      "sistema-dash-ia_clientes_id": nocoClientId,
      "sistema-dash-ia_etapas_funil_id": nocoEtapaId,
      lead_id: leadIdStr,
      movido_manualmente_em: nowIso,
      notas: notas || null,
    };

    const created = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEAD_POSICOES}/records`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return normalizeRecord(created);
  }
}

/**
 * Busca histórico de movimentações ou anotações de leads
 */
export async function getNocoDBLeadHistorico(
  clienteId: string | number,
  leadId?: string | number
): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    let where = `(sistema-dash-ia_clientes_id,eq,${nocoClientId})`;
    if (leadId !== undefined && leadId !== null) {
      where += `~and(lead_id,eq,${String(leadId).trim()})`;
    }

    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.LEAD_HISTORICO}/records?where=${encodeURIComponent(where)}&sort=-created_at&limit=1000`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBLeadHistorico:", err);
    return [];
  }
}

/**
 * Adiciona um evento no histórico de lead
 */
export async function addNocoDBLeadHistorico(data: {
  cliente_id: string | number;
  lead_id: string | number;
  tipo_lead?: string;
  etapa_origem_id?: string | number | null;
  etapa_destino_id?: string | number | null;
  vendedor_nome?: string;
  evento: string;
  descricao?: string;
  created_at?: string;
}): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(data.cliente_id);
  if (!nocoClientId) return null;

  const payload: any = {
    "sistema-dash-ia_clientes_id": nocoClientId,
    lead_id: String(data.lead_id).trim(),
    tipo_lead: data.tipo_lead || "ia",
    etapa_origem_id: data.etapa_origem_id ? String(data.etapa_origem_id) : null,
    etapa_destino_id: data.etapa_destino_id ? String(data.etapa_destino_id) : null,
    vendedor_nome: data.vendedor_nome || "Sistema",
    evento: data.evento,
    descricao: data.descricao || "",
    created_at: data.created_at || new Date().toISOString(),
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEAD_HISTORICO}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

// ==========================================
// LEADS MANUAIS
// ==========================================

/**
 * Busca leads manuais de um cliente
 */
export async function getNocoDBLeadsManuais(clienteId: string | number): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    const where = encodeURIComponent(`(sistema-dash-ia_clientes_id,eq,${nocoClientId})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.LEADS_MANUAIS}/records?where=${where}&limit=5000&sort=-Id`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBLeadsManuais:", err);
    return [];
  }
}

/**
 * Cria lead manual no NocoDB
 */
export async function createNocoDBLeadManual(data: any): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(data.cliente_id);
  const nocoEtapaId = data.etapa_id ? await resolveNocoDBEtapaId(data.etapa_id) : null;

  const payload: any = {
    "sistema-dash-ia_clientes_id": nocoClientId,
    "sistema-dash-ia_etapas_funil_id": nocoEtapaId,
    nome: data.nome,
    telefone: data.telefone || null,
    veiculo_interessado: data.veiculo_interessado || null,
    vendedor: data.vendedor || null,
    lead_finalizado: Boolean(data.lead_finalizado),
    notas: data.notas || null,
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEADS_MANUAIS}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Atualiza lead manual no NocoDB
 */
export async function updateNocoDBLeadManual(id: string | number, data: any): Promise<any> {
  const isNum = !isNaN(Number(id));
  const leadId = isNum ? Number(id) : id;

  const payload: any = { Id: leadId };

  if (data.nome !== undefined) payload.nome = data.nome;
  if (data.telefone !== undefined) payload.telefone = data.telefone;
  if (data.veiculo_interessado !== undefined) payload.veiculo_interessado = data.veiculo_interessado;
  if (data.vendedor !== undefined) payload.vendedor = data.vendedor;
  if (data.lead_finalizado !== undefined) payload.lead_finalizado = Boolean(data.lead_finalizado);
  if (data.notas !== undefined) payload.notas = data.notas;
  if (data.etapa_id !== undefined) {
    payload["sistema-dash-ia_etapas_funil_id"] = await resolveNocoDBEtapaId(data.etapa_id);
  }

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEADS_MANUAIS}/records`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Exclui lead manual no NocoDB
 */
export async function deleteNocoDBLeadManual(id: string | number): Promise<boolean> {
  const isNum = !isNaN(Number(id));
  const leadId = isNum ? Number(id) : id;

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEADS_MANUAIS}/records`, {
    method: "DELETE",
    body: JSON.stringify({ Id: leadId }),
  });

  return true;
}

// ==========================================
// TAGS & LEAD TAGS
// ==========================================

/**
 * Busca todas as tags de um cliente
 */
export async function getNocoDBTags(clienteId: string | number): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    const where = encodeURIComponent(`(sistema-dash-ia_clientes_id,eq,${nocoClientId})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.TAGS}/records?where=${where}&sort=nome&limit=1000`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBTags:", err);
    return [];
  }
}

/**
 * Cria tag para um cliente
 */
export async function createNocoDBTag(
  clienteId: string | number,
  data: { nome: string; cor?: string }
): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) throw new Error("Cliente não encontrado");

  const payload = {
    "sistema-dash-ia_clientes_id": nocoClientId,
    nome: data.nome,
    cor: data.cor || "#3b82f6",
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.TAGS}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Exclui tag
 */
export async function deleteNocoDBTag(tagId: string | number): Promise<boolean> {
  const isNum = !isNaN(Number(tagId));
  const tId = isNum ? Number(tagId) : tagId;

  await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.TAGS}/records`, {
    method: "DELETE",
    body: JSON.stringify({ Id: tId }),
  });

  return true;
}

/**
 * Busca associações lead_tags de um cliente
 */
export async function getNocoDBLeadTags(
  clienteId: string | number,
  leadId?: string | number
): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    let where = `(sistema-dash-ia_clientes_id,eq,${nocoClientId})`;
    if (leadId !== undefined && leadId !== null) {
      where += `~and(lead_id,eq,${String(leadId).trim()})`;
    }

    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.LEAD_TAGS}/records?where=${encodeURIComponent(where)}&limit=10000`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBLeadTags:", err);
    return [];
  }
}

/**
 * Adiciona tag ao lead
 */
export async function addNocoDBLeadTag(
  clienteId: string | number,
  leadId: string | number,
  tagId: string | number
): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return null;

  const leadIdStr = String(leadId).trim();
  const nocoTagId = Number(tagId);

  // Evitar duplicados
  const where = encodeURIComponent(
    `(sistema-dash-ia_clientes_id,eq,${nocoClientId})~and(lead_id,eq,${leadIdStr})~and(sistema-dash-ia_tags_id,eq,${nocoTagId})`
  );
  const existing = await nocoRequest(
    `/api/v2/tables/${SISTEMA_TABLES.LEAD_TAGS}/records?where=${where}&limit=1`
  );
  if (existing.list?.[0]) {
    return normalizeRecord(existing.list[0]);
  }

  const payload = {
    "sistema-dash-ia_clientes_id": nocoClientId,
    "sistema-dash-ia_tags_id": nocoTagId,
    lead_id: leadIdStr,
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEAD_TAGS}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

/**
 * Remove tag do lead
 */
export async function removeNocoDBLeadTag(
  clienteId: string | number,
  leadId: string | number,
  tagId: string | number
): Promise<boolean> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return false;

  const leadIdStr = String(leadId).trim();
  const nocoTagId = Number(tagId);

  const where = encodeURIComponent(
    `(sistema-dash-ia_clientes_id,eq,${nocoClientId})~and(lead_id,eq,${leadIdStr})~and(sistema-dash-ia_tags_id,eq,${nocoTagId})`
  );
  const existing = await nocoRequest(
    `/api/v2/tables/${SISTEMA_TABLES.LEAD_TAGS}/records?where=${where}&limit=1`
  );
  const record = existing.list?.[0];
  if (record?.Id) {
    await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.LEAD_TAGS}/records`, {
      method: "DELETE",
      body: JSON.stringify({ Id: record.Id }),
    });
    return true;
  }
  return false;
}

// ==========================================
// ANÁLISES IA
// ==========================================

/**
 * Busca relatórios de análise de IA para um cliente
 */
export async function getNocoDBAnalises(
  clienteId: string | number,
  limit = 10
): Promise<any[]> {
  const nocoClientId = await resolveNocoDBClientId(clienteId);
  if (!nocoClientId) return [];

  try {
    const where = encodeURIComponent(`(sistema-dash-ia_clientes_id,eq,${nocoClientId})`);
    const data = await nocoRequest(
      `/api/v2/tables/${SISTEMA_TABLES.ANALISES}/records?where=${where}&sort=-created_at&limit=${limit}`
    );
    const list = data.list || [];
    return list.map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBAnalises:", err);
    return [];
  }
}

/**
 * Salva uma nova análise de IA para o cliente no NocoDB
 */
export async function saveNocoDBAnalise(data: any): Promise<any> {
  const nocoClientId = await resolveNocoDBClientId(data.cliente_id);
  if (!nocoClientId) throw new Error("Cliente não encontrado para salvar análise");

  const payload: any = {
    "sistema-dash-ia_clientes_id": nocoClientId,
    periodo: data.periodo || "30d",
    resumo_geral: typeof data.resumo_geral === "string" ? data.resumo_geral : JSON.stringify(data.resumo_geral),
    leads_quentes: data.leads_quentes || null,
    alertas_atrito: data.alertas_atrito || null,
    diagnostico_canais: data.diagnostico_canais || null,
    insights_estoque: data.insights_estoque || null,
    metricas: data.metricas || null,
    created_at: data.created_at || new Date().toISOString(),
  };

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ANALISES}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return normalizeRecord(result);
}

// ==========================================
// ONBOARDINGS
// ==========================================

export async function getNocoDBOnboardings(): Promise<any[]> {
  try {
    const data = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ONBOARDINGS}/records?sort=-CreatedAt`);
    return (data.list || []).map(normalizeRecord);
  } catch (err) {
    console.error("Erro em getNocoDBOnboardings:", err);
    return [];
  }
}

export async function getNocoDBOnboardingByToken(token: string): Promise<any | null> {
  try {
    const where = encodeURIComponent(`(token,eq,${token})`);
    const data = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ONBOARDINGS}/records?where=${where}&limit=1`);
    const item = data.list?.[0];
    return item ? normalizeRecord(item) : null;
  } catch (err) {
    console.error("Erro em getNocoDBOnboardingByToken:", err);
    return null;
  }
}

export async function createNocoDBOnboarding(data: { nome_cliente: string; token: string }): Promise<any> {
  const payload = {
    nome_cliente: data.nome_cliente,
    token: data.token,
    status: "pendente",
    whatsapp_conectado: false,
  };
  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ONBOARDINGS}/records`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeRecord(result);
}

export async function updateNocoDBOnboarding(tokenOrId: number | string, data: any): Promise<any> {
  const payload: any = { ...data };
  // Na tabela sistema_onboardings, a chave primária (PK) é o campo 'token'
  if (typeof tokenOrId === "string" && isNaN(Number(tokenOrId))) {
    payload.token = tokenOrId;
  } else if (data.token) {
    payload.token = data.token;
  } else if (tokenOrId !== undefined && tokenOrId !== null) {
    payload.token = String(tokenOrId);
  }

  const result = await nocoRequest(`/api/v2/tables/${SISTEMA_TABLES.ONBOARDINGS}/records`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return normalizeRecord(result);
}
