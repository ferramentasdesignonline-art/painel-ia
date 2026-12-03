import { WACLOUD_CONFIG } from './config';
import { getWacloudSupabaseAdmin } from './supabase';

export const IA_CONCESSIONARIA_WEBHOOK_URL =
  'https://n8n-webhook.vpsdesignonline.com.br/webhook/ia-concessionaria';

/**
 * Configura o webhook padrão da IA Concessionária na instância Uazapi:
 * - url: https://n8n-webhook.vpsdesignonline.com.br/webhook/ia-concessionaria
 * - events: ['messages']
 * - excludeMessages: ['wasSentByApi', 'isGroupYes']
 * - addUrlEvents: false, addUrlTypesMessages: false
 */
export async function configureUazapiWebhook(
  instanceToken: string,
  webhookUrl: string = IA_CONCESSIONARIA_WEBHOOK_URL
): Promise<{ ok: boolean; status: number; data?: any }> {
  if (!instanceToken || !instanceToken.trim()) {
    return { ok: false, status: 400, data: { error: 'Token da instância não informado' } };
  }

  const cleanToken = instanceToken.trim();

  // Verifica se já existe webhook igual para evitar duplicação
  try {
    const checkRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/webhook`, {
      method: 'GET',
      headers: { token: cleanToken, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (checkRes.ok) {
      const existing = await checkRes.json().catch(() => []);
      if (Array.isArray(existing)) {
        const alreadySet = existing.find(
          (w: any) =>
            w?.enabled === true &&
            w?.url === webhookUrl &&
            Array.isArray(w?.events) &&
            w.events.includes('messages') &&
            Array.isArray(w?.excludeMessages) &&
            w.excludeMessages.includes('wasSentByApi') &&
            w.excludeMessages.includes('isGroupYes')
        );
        if (alreadySet) {
          return { ok: true, status: 200, data: alreadySet };
        }
      }
    }
  } catch {}

  const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      token: cleanToken,
    },
    body: JSON.stringify({
      enabled: true,
      url: webhookUrl,
      events: ['messages'],
      excludeMessages: ['wasSentByApi', 'isGroupYes'],
      addUrlEvents: false,
      addUrlTypesMessages: false,
    }),
    cache: 'no-store',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    console.warn('[Uazapi] Erro ao configurar webhook:', res.status, data);
  }
  return { ok: res.ok, status: res.status, data };
}

/**
 * Busca todas as instâncias existentes diretamente na Uazapi via admintoken
 */
export async function fetchAllUazapiInstances(): Promise<any[]> {
  try {
    const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/all`, {
      method: 'GET',
      headers: {
        admintoken: WACLOUD_CONFIG.uazapiAdminToken,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      console.warn('Erro ao buscar instâncias da Uazapi:', res.status);
      return [];
    }
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Erro em fetchAllUazapiInstances:', err);
    return [];
  }
}

/**
 * Garante que uma instância da Uazapi seja vinculada ao cliente no NocoDB,
 * pegando o token REAL da Uazapi SEM duplicar instância e SEM mexer no webhook!
 */
export async function syncOrLinkUazapiInstance(nomeInstancia: string, clienteId?: string | number | null) {
  if (!nomeInstancia) return null;
  const cleanName = nomeInstancia.trim();

  const { 
    getWacloudInstanciaByIdOrName, 
    updateWacloudInstancia, 
    createWacloudInstancia 
  } = await import('@/lib/nocodb/wacloud');

  // 1. Verifica se já está salva no NocoDB
  let localInst = await getWacloudInstanciaByIdOrName(cleanName);

  // 2. Busca lista na Uazapi para pegar dados atualizados e token real
  const allUaz = await fetchAllUazapiInstances();
  const foundUaz = allUaz.find((u: any) => 
    u.name?.toLowerCase() === cleanName.toLowerCase() ||
    u.id?.toLowerCase() === cleanName.toLowerCase()
  );

  const realToken = foundUaz?.token || localInst?.token;
  const statusConexao = foundUaz?.status || localInst?.status || 'desconectado';

  if (localInst?.Id || localInst?.id) {
    const targetId = localInst.Id || localInst.id;
    await updateWacloudInstancia(targetId, {
      cliente_id: clienteId ? String(clienteId) : localInst.cliente_id,
      token: realToken || localInst.token,
      status: statusConexao,
      ativo: true,
    });
    return { ...localInst, token: realToken, status: statusConexao };
  }

  // Se não estava no NocoDB, mas existe na Uazapi: SALVA no NocoDB com o token REAL da Uazapi
  if (foundUaz?.token) {
    const created = await createWacloudInstancia({
      nome_instancia: foundUaz.name || cleanName,
      status: statusConexao,
      token: foundUaz.token,
      cliente_id: clienteId ? String(clienteId) : null,
      ativo: true,
    });
    return created;
  }

  // 3. Se não foi encontrada na lista da Uazapi, NÃO chama a criação no Uazapi para não duplicar instâncias
  if (cleanName) {
    const created = await createWacloudInstancia({
      nome_instancia: cleanName,
      status: statusConexao,
      token: realToken || '',
      cliente_id: clienteId ? String(clienteId) : null,
      ativo: true,
    });
    return created;
  }

  return null;
}

/**
 * Cria a instância na Uazapi, configura o webhook e salva em wacloud_instancias.
 * Se clienteId for informado, a instância fica vinculada ao cliente do SaaS.
 */
export async function createWacloudInstance(
  nomeInstancia: string,
  clienteId?: string,
  customWebhookUrl?: string
) {
  const uazapiRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', admintoken: WACLOUD_CONFIG.uazapiAdminToken },
    body: JSON.stringify({ name: nomeInstancia }),
  });
  const uazapiData = await uazapiRes.json().catch(() => null);

  if (!uazapiRes.ok || !uazapiData?.instance?.name) {
    console.error('Uazapi create error:', uazapiData);
    throw new Error('Erro ao criar instância na Uazapi');
  }

  const instanceToken = uazapiData.instance.token;

  await configureUazapiWebhook(instanceToken, customWebhookUrl || WACLOUD_CONFIG.webhookUrl);

  // 1. Salvar no NocoDB (WaCloud)
  let nocoRow: any = null;
  try {
    const { createWacloudInstancia } = await import('@/lib/nocodb/wacloud');
    nocoRow = await createWacloudInstancia({
      nome_instancia: nomeInstancia,
      status: 'criada',
      token: instanceToken,
      cliente_id: clienteId || null,
      ativo: true,
    });
  } catch (nocoErr) {
    console.warn("Aviso ao salvar instância no NocoDB:", nocoErr);
  }

  // 2. Sincronizar no Supabase
  let sbRow: any = null;
  try {
    const supabase = getWacloudSupabaseAdmin();
    const { data } = await supabase
      .from('wacloud_instancias')
      .insert({
        nome_instancia: nomeInstancia,
        status: 'criada',
        token: instanceToken,
        ...(clienteId ? { cliente_id: clienteId, ativo: true } : {}),
      })
      .select()
      .single();
    sbRow = data;
  } catch (sbErr) {
    console.warn("Aviso ao salvar instância no Supabase:", sbErr);
  }

  return { instance: uazapiData.instance, row: nocoRow || sbRow };
}

/** Busca uma página de chats na Uazapi (ordenados do mais recente para o mais antigo). */
export async function fetchUazapiChats(token: string, offset: number, limit = 50, extraParams: Record<string, any> = {}) {
  const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/chat/find`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      token,
    },
    body: JSON.stringify({ sort: '-wa_lastMsgTimestamp', limit, offset, wa_isGroup: false, ...extraParams }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`Uazapi chat/find falhou (${res.status}): ${JSON.stringify(data)}`);
  }
  return data as {
    chats: any[];
    pagination?: { limit: number; offset: number; totalRecords: number };
  };
}

/** Busca uma página de mensagens de um chat na Uazapi */
export async function fetchUazapiMessages(token: string, chatid: string, offset: number, limit = 50) {
  const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/message/find`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      token,
    },
    body: JSON.stringify({ chatid, limit, offset }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`Uazapi message/find falhou (${res.status}): ${JSON.stringify(data)}`);
  }
  return data as {
    messages: any[];
    hasMore: boolean;
    limit: number;
    offset: number;
    nextOffset: number | null;
    returnedMessages: number;
  };
}
export async function fetchUazapiLabels(token: string) {
  const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/labels`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      token,
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    console.warn(`Uazapi labels falhou (${res.status})`);
    return [];
  }
  const data = await res.json().catch(() => []);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.labels)) return data.labels;
  if (Array.isArray(data?.etiquetas)) return data.etiquetas;
  return [];
}

export const ETIQUETAS_PADRAO_IA: string[] = [
  'Cliente',
  'Visita - Agendada',
  'Visita - Realizada',
  'Oportunidade - Ficha Aprovada | Troca | Entrada',
  'Em atendimento | Recontratar',
  'Ficha Reprovada',
  'Ficha Aprovada',
  'Perdido | Desqualificado | Sem resposta',
  'Perdido | Qualificado',
  'Canal | WebMotors',
  'Canal | Icarros',
  'Canal | OLX',
  'Canal | MercadoLivre',
  'Canal | MobiAuto',
  'Canal | NaPista',
  'Canal | UsadosBR',
  'Canal | AutoLine',
  'Canal | Facebook Marketplace',
  'Canal | Instagram Ads',
  'Canal | Facebook Ads',
  'Canal | Desconhecido',
];

function normalizeLabelName(nome: string): string {
  return String(nome || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const SYSTEM_LABEL_NAMES = new Set([
  'não lidas',
  'nao lidas',
  'unread',
  'favoritos',
  'favorites',
  'grupos',
  'groups',
]);

export interface UazapiLabelInfo {
  labelid: string;
  name: string;
  color: number;
  isSystem: boolean;
}

export interface InspectLabelsResult {
  ok: boolean;
  connected: boolean;
  isBusiness: boolean | null;
  profileName: string | null;
  owner: string | null;
  instanceName: string | null;
  instanceCreated: string | null;
  minutesSinceCreated: number | null;
  existentes: UazapiLabelInfo[];
  customCount: number;
  maxLabelId: number;
  total_padrao: number;
  ja_existiam: number;
  faltantes: string[];
  blockingError: string | null;
  warnings: string[];
}

/**
 * Inspeciona a instância Uazapi (SOMENTE LEITURA) para pré-visualizar etiquetas existentes,
 * validar se é WhatsApp Business conectado e detectar sinais de sincronização incompleta
 * antes de qualquer criação.
 */
export async function inspectUazapiLabels(instanceToken: string): Promise<InspectLabelsResult> {
  const cleanToken = String(instanceToken || '').trim();
  const baseEmpty: InspectLabelsResult = {
    ok: false,
    connected: false,
    isBusiness: null,
    profileName: null,
    owner: null,
    instanceName: null,
    instanceCreated: null,
    minutesSinceCreated: null,
    existentes: [],
    customCount: 0,
    maxLabelId: 0,
    total_padrao: ETIQUETAS_PADRAO_IA.length,
    ja_existiam: 0,
    faltantes: [...ETIQUETAS_PADRAO_IA],
    blockingError: null,
    warnings: [],
  };

  if (!cleanToken) {
    return { ...baseEmpty, blockingError: 'Token da instância não informado.' };
  }

  const [statusRes, labelsRes] = await Promise.all([
    fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/instance/status`, {
      method: 'GET',
      headers: { Accept: 'application/json', token: cleanToken },
      cache: 'no-store',
    }).catch(() => null),
    fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/labels`, {
      method: 'GET',
      headers: { Accept: 'application/json', token: cleanToken },
      cache: 'no-store',
    }).catch(() => null),
  ]);

  let connected = false;
  let isBusiness: boolean | null = null;
  let profileName: string | null = null;
  let owner: string | null = null;
  let instanceName: string | null = null;
  let instanceCreated: string | null = null;
  let minutesSinceCreated: number | null = null;

  if (statusRes && statusRes.ok) {
    const st = await statusRes.json().catch(() => null);
    connected = Boolean(st?.status?.connected || st?.instance?.status === 'connected');
    if (typeof st?.instance?.isBusiness === 'boolean') {
      isBusiness = st.instance.isBusiness;
    }
    profileName = st?.instance?.profileName || null;
    owner = st?.instance?.owner || null;
    instanceName = st?.instance?.name || null;
    instanceCreated = st?.instance?.created || null;
    if (instanceCreated) {
      const createdTs = Date.parse(instanceCreated);
      if (!Number.isNaN(createdTs)) {
        minutesSinceCreated = Math.max(0, Math.floor((Date.now() - createdTs) / 60000));
      }
    }
  }

  if (!labelsRes || !labelsRes.ok) {
    return {
      ...baseEmpty,
      connected,
      isBusiness,
      profileName,
      owner,
      instanceName,
      instanceCreated,
      minutesSinceCreated,
      blockingError: `Falha ao consultar etiquetas na Uazapi (HTTP ${labelsRes?.status || 'rede'}).`,
    };
  }

  const rawData = await labelsRes.json().catch(() => []);
  const rawList: any[] = Array.isArray(rawData)
    ? rawData
    : Array.isArray(rawData?.data)
    ? rawData.data
    : Array.isArray(rawData?.labels)
    ? rawData.labels
    : Array.isArray(rawData?.etiquetas)
    ? rawData.etiquetas
    : typeof rawData?.name === 'string'
    ? [rawData]
    : [];

  const existentes: UazapiLabelInfo[] = rawList
    .map((et: any) => {
      const rawName = String(et?.name || '').replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').trim();
      const norm = normalizeLabelName(rawName);
      return {
        labelid: String(et?.labelid ?? ''),
        name: rawName,
        color: Number(et?.color ?? 0),
        isSystem: SYSTEM_LABEL_NAMES.has(norm),
      };
    })
    .filter((l) => l.labelid !== '' || l.name !== '')
    .sort((a, b) => (Number(a.labelid) || 9999) - (Number(b.labelid) || 9999));

  const existingSet = new Set<string>();
  let maxLabelId = 0;
  let customCount = 0;
  for (const et of existentes) {
    const k = normalizeLabelName(et.name);
    if (k) existingSet.add(k);
    const numId = Number(et.labelid);
    if (!Number.isNaN(numId) && numId > maxLabelId) maxLabelId = numId;
    if (!et.isSystem) customCount++;
  }

  const faltantes: string[] = [];
  let jaExistiam = 0;
  for (const name of ETIQUETAS_PADRAO_IA) {
    if (existingSet.has(normalizeLabelName(name))) {
      jaExistiam++;
    } else {
      faltantes.push(name);
    }
  }

  let blockingError: string | null = null;
  const warnings: string[] = [];

  if (statusRes && statusRes.ok && !connected) {
    blockingError = 'Esta instância do WhatsApp está desconectada. Conecte o aparelho antes de gerenciar etiquetas.';
  } else if (isBusiness === false) {
    blockingError = 'Esta conta NÃO é WhatsApp Business. Etiquetas só funcionam no WhatsApp Business.';
  } else if (existentes.length === 0) {
    blockingError =
      'A Uazapi retornou 0 etiquetas (sincronização inicial do aparelho ainda não concluída). Aguarde alguns minutos e clique em "Reconsultar" para evitar sobrescrever etiquetas existentes.';
  }

  if (!blockingError && customCount === 0) {
    warnings.push(
      'Apenas as etiquetas padrão do sistema (Não lidas / Favoritos / Grupos) apareceram até o momento. Se o cliente já utiliza etiquetas próprias no celular, aguarde mais alguns minutos e clique em "Reconsultar" antes de confirmar!'
    );
  }
  if (!blockingError && minutesSinceCreated !== null && minutesSinceCreated < 5) {
    warnings.push(
      `Instância criada há apenas ${minutesSinceCreated} minuto(s). Recomendamos aguardar pelo menos 5 minutos após conectar para garantir que todas as etiquetas antigas do celular terminaram de sincronizar.`
    );
  }

  return {
    ok: !blockingError,
    connected,
    isBusiness,
    profileName,
    owner,
    instanceName,
    instanceCreated,
    minutesSinceCreated,
    existentes,
    customCount,
    maxLabelId,
    total_padrao: ETIQUETAS_PADRAO_IA.length,
    ja_existiam: jaExistiam,
    faltantes,
    blockingError,
    warnings,
  };
}

/**
 * Restaura nomes e cores originais de etiquetas a partir de um snapshot salvo (NUNCA envia delete: true).
 */
export async function restoreUazapiLabelsSnapshot(
  instanceToken: string,
  labels: Array<{ labelid: string; name: string; color: number }>,
  options?: { offset?: number; maxPerCall?: number }
): Promise<{
  ok: boolean;
  total: number;
  restauradas: number;
  pendentes: number;
  next_offset: number;
  falhas: number;
  falhas_detalhes: Array<{ labelid: string; name: string; error: string }>;
}> {
  const cleanToken = String(instanceToken || '').trim();
  const validLabels = (labels || []).filter(
    (l) => l && String(l.labelid || '').trim() !== '' && String(l.name || '').trim() !== '' && !SYSTEM_LABEL_NAMES.has(normalizeLabelName(l.name))
  );
  const offset = Math.max(0, options?.offset || 0);
  const maxPerCall = options?.maxPerCall && options.maxPerCall > 0 ? options.maxPerCall : 5;
  const lote = validLabels.slice(offset, offset + maxPerCall);
  const nextOffset = offset + lote.length;
  const pendentes = Math.max(0, validLabels.length - nextOffset);

  let restauradas = 0;
  const falhasDetalhes: Array<{ labelid: string; name: string; error: string }> = [];

  for (let i = 0; i < lote.length; i++) {
    const item = lote[i];
    try {
      const res = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/label/edit`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          token: cleanToken,
        },
        body: JSON.stringify({
          labelid: String(item.labelid),
          name: String(item.name).replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').trim(),
          color: Number(item.color ?? 0),
          delete: false,
        }),
        cache: 'no-store',
      });
      if (res.ok) {
        restauradas++;
      } else {
        const errText = await res.text().catch(() => '');
        falhasDetalhes.push({
          labelid: String(item.labelid),
          name: item.name,
          error: `HTTP ${res.status}: ${errText.slice(0, 120)}`,
        });
      }
    } catch (e: any) {
      falhasDetalhes.push({
        labelid: String(item.labelid),
        name: item.name,
        error: e?.message || 'Erro de rede',
      });
    }

    if (i < lote.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  return {
    ok: falhasDetalhes.length === 0,
    total: validLabels.length,
    restauradas,
    pendentes,
    next_offset: nextOffset,
    falhas: falhasDetalhes.length,
    falhas_detalhes: falhasDetalhes,
  };
}

export interface SyncLabelsResult {
  ok: boolean;
  total_padrao: number;
  ja_existiam: number;
  criadas: number;
  pendentes: number;
  falhas: number;
  criadas_nomes: string[];
  falhas_detalhes: Array<{ name: string; error: string }>;
  error?: string;
}

/**
 * Consulta as etiquetas existentes na instância Uazapi, identifica quais das 21
 * etiquetas padrão de IA ainda não existem e cria apenas as faltantes (cor 2)
 * em paralelo controlado para nunca estourar timeout na Vercel.
 */
export async function syncStandardLabelsUazapi(
  instanceToken: string,
  color: number = 2,
  options?: { concurrency?: number; maxPerCall?: number; forceIfEmpty?: boolean; skipNames?: string[] }
): Promise<SyncLabelsResult> {
  if (!instanceToken || !instanceToken.trim()) {
    return {
      ok: false,
      total_padrao: ETIQUETAS_PADRAO_IA.length,
      ja_existiam: 0,
      criadas: 0,
      pendentes: 0,
      falhas: 0,
      criadas_nomes: [],
      falhas_detalhes: [],
      error: 'Token da instância não informado.',
    };
  }

  const cleanToken = instanceToken.trim();

  // 1. Consulta etiquetas atuais da instância
  const listRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/labels`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      token: cleanToken,
    },
    cache: 'no-store',
  });

  if (!listRes.ok) {
    const errText = await listRes.text().catch(() => '');
    return {
      ok: false,
      total_padrao: ETIQUETAS_PADRAO_IA.length,
      ja_existiam: 0,
      criadas: 0,
      pendentes: 0,
      falhas: 0,
      criadas_nomes: [],
      falhas_detalhes: [],
      error: `Falha ao consultar etiquetas na Uazapi (HTTP ${listRes.status}): ${errText.slice(0, 150)}`,
    };
  }

  const rawData = await listRes.json().catch(() => []);
  const existentes: any[] = Array.isArray(rawData)
    ? rawData
    : Array.isArray(rawData?.data)
    ? rawData.data
    : Array.isArray(rawData?.labels)
    ? rawData.labels
    : Array.isArray(rawData?.etiquetas)
    ? rawData.etiquetas
    : typeof rawData?.name === 'string'
    ? [rawData]
    : [];

  const existingSet = new Set<string>();
  for (const et of existentes) {
    const k = normalizeLabelName(et?.name || '');
    if (k) existingSet.add(k);
  }
  if (Array.isArray(options?.skipNames)) {
    for (const s of options.skipNames) {
      const k = normalizeLabelName(s);
      if (k) existingSet.add(k);
    }
  }

  // TRAVA DE SEGURANÇA CONTRA SOBRESCRITA DE ETIQUETAS:
  // Toda conta WhatsApp Business já sincronizada retorna pelo menos as etiquetas padrão
  // do sistema (Não lidas, Favoritos, Grupos). Se GET /labels vier vazio (0 etiquetas),
  // significa que a Uazapi ainda está sincronizando o aparelho após a conexão — enviar
  // labelid="new" agora faria a Uazapi numerar a partir do ID 1 e sobrescrever/renomear
  // etiquetas que o cliente já possuía no celular.
  if (existentes.length === 0 && !options?.forceIfEmpty) {
    return {
      ok: false,
      total_padrao: ETIQUETAS_PADRAO_IA.length,
      ja_existiam: 0,
      criadas: 0,
      pendentes: ETIQUETAS_PADRAO_IA.length,
      falhas: 0,
      criadas_nomes: [],
      falhas_detalhes: [],
      error:
        'A Uazapi retornou 0 etiquetas (sincronização inicial do WhatsApp ainda em andamento). Aguarde alguns minutos após conectar o aparelho e tente novamente para evitar sobrescrever etiquetas existentes do cliente.',
    };
  }

  // 2. Identifica faltantes
  const faltantes: string[] = [];
  let jaExistiam = 0;
  for (const name of ETIQUETAS_PADRAO_IA) {
    if (existingSet.has(normalizeLabelName(name))) {
      jaExistiam++;
    } else {
      faltantes.push(name);
    }
  }

  const maxPerCall = options?.maxPerCall && options.maxPerCall > 0 ? options.maxPerCall : faltantes.length;
  const lote = faltantes.slice(0, maxPerCall);
  const pendentes = Math.max(0, faltantes.length - lote.length);
  // WhatsApp Web (appState) precisa de criação SEQUENCIAL (1 por vez) para não perder etiquetas em race condition
  const concurrency = Math.max(1, Math.min(options?.concurrency || 1, lote.length || 1));

  // 3. Cria apenas as etiquetas do lote (sequencial por padrão)
  const criadasNomes: string[] = [];
  const falhasDetalhes: Array<{ name: string; error: string }> = [];
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= lote.length) break;
      const name = lote[idx];
      try {
        const editRes = await fetch(`${WACLOUD_CONFIG.uazapiBaseUrl}/label/edit`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            token: cleanToken,
          },
          body: JSON.stringify({
            labelid: 'new',
            name,
            color,
          }),
          cache: 'no-store',
        });

        if (editRes.ok) {
          criadasNomes.push(name);
        } else {
          const errBody = await editRes.text().catch(() => '');
          falhasDetalhes.push({
            name,
            error: `HTTP ${editRes.status}: ${errBody.slice(0, 120)}`,
          });
        }
      } catch (e: any) {
        falhasDetalhes.push({ name, error: e?.message || 'Erro de rede' });
      }

      if (concurrency === 1 && idx < lote.length - 1) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
  }

  if (lote.length > 0) {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  return {
    ok: falhasDetalhes.length === 0,
    total_padrao: ETIQUETAS_PADRAO_IA.length,
    ja_existiam: jaExistiam,
    criadas: criadasNomes.length,
    pendentes,
    falhas: falhasDetalhes.length,
    criadas_nomes: criadasNomes,
    falhas_detalhes: falhasDetalhes,
  };
}
