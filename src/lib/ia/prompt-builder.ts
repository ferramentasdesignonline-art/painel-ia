/**
 * src/lib/ia/prompt-builder.ts
 *
 * Motor server-side que busca o estoque exclusivo de cada cliente no NocoDB
 * e mantém a coluna `ia_prompt` sempre atualizada em `sistema-dash-ia_clientes`.
 */

import { getNocoDBClienteById, updateNocoDBCliente } from "@/lib/nocodb/sistema"
import { listarEstoqueCliente } from "@/lib/estoque/service"
import {
  buildClientPrompt,
  replaceEstoqueDadosInPrompt,
  replaceDatasEspeciaisInPrompt,
  ensureDatasEspeciaisSupport,
  countVehiclesInPrompt,
  formatEnderecoParaPrompt,
  formatHorariosParaPrompt,
  formatInstagramParaPrompt,
  formatEstoqueJsonForPrompt,
  normalizeVehiclesForPrompt,
  type PromptVehicleItem,
} from "./prompt-formatter"

export {
  buildClientPrompt,
  replaceEstoqueDadosInPrompt,
  countVehiclesInPrompt,
  formatEnderecoParaPrompt,
  formatHorariosParaPrompt,
  formatInstagramParaPrompt,
  formatEstoqueJsonForPrompt,
  normalizeVehiclesForPrompt,
  type PromptVehicleItem,
}

const NOCODB_URL = (
  process.env.NOCODB_URL || "https://evolution-nocodb.4lap5g.easypanel.host"
).replace(/\/+$/, "")
const NOCODB_TOKEN =
  process.env.NOCODB_API_TOKEN || "9Qz7ETxba8JnXq3B0e9ybHaSiDar6hLqYBIIkg7u"

const UNIFIED_ATIVOS_TABLE_ID = "m9udtapg7mx4jrh"

/**
 * Busca os veículos ativos EXCLUSIVAMENTE do cliente informado.
 * Nunca busca registros sem filtro de cliente/instância.
 */
export async function fetchClientActiveVehiclesForPrompt(cliente: any): Promise<any[]> {
  if (!cliente) return []

  const instancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()
  const tabelaEstoque = String(cliente.tabela_estoque || "").trim().toLowerCase()

  const isDedicatedTable =
    Boolean(tabelaEstoque) &&
    tabelaEstoque !== "ia_concessionarias_estoque" &&
    tabelaEstoque !== UNIFIED_ATIVOS_TABLE_ID &&
    tabelaEstoque !== "semia_estoque"

  if (isDedicatedTable) {
    try {
      const result = await listarEstoqueCliente(cliente.tabela_estoque, instancia || cliente.slug)
      return Array.isArray(result?.ativos) ? result.ativos : []
    } catch (err) {
      console.warn(`[PromptBuilder] Erro ao ler tabela dedicada ${cliente.tabela_estoque}:`, err)
      return []
    }
  }

  // Tabela unificada ia_concessionarias_estoque: EXIGE instância para nunca misturar clientes
  if (!instancia) {
    return []
  }

  const all: any[] = []
  let offset = 0
  const limit = 250
  const where = encodeURIComponent(`(instancia,eq,${instancia})`)

  while (true) {
    const res = await fetch(
      `${NOCODB_URL}/api/v2/tables/${UNIFIED_ATIVOS_TABLE_ID}/records?where=${where}&limit=${limit}&offset=${offset}`,
      {
        headers: { "xc-token": NOCODB_TOKEN },
        cache: "no-store",
      }
    )
    if (!res.ok) {
      const txt = await res.text()
      throw new Error(
        `Erro ao buscar estoque da instância ${instancia}: ${res.status} ${txt.slice(0, 200)}`
      )
    }
    const data = await res.json()
    const list = data?.list || []
    all.push(...list)
    if (list.length < limit || data?.pageInfo?.isLastPage) break
    offset += limit
    if (offset > 5000) break
  }

  return all
}

export interface SyncPromptResult {
  success: boolean
  skipped?: boolean
  reason?: string
  cliente_id: number | string
  nome?: string
  instancia?: string
  modo?: "padrao" | "personalizado"
  total_veiculos?: number
  prompt_length?: number
  ia_prompt?: string
  error?: string
}

/**
 * Atualiza e salva a coluna `ia_prompt` de UM cliente específico no NocoDB,
 * combinando seus dados cadastrais + estoque ativo exclusivo daquele cliente.
 */
export async function syncClientePrompt(
  clienteOrId: any,
  options?: {
    veiculos?: any[]
    force?: boolean
    forceRebuildTemplate?: boolean
    overridePrompt?: string | null
    overrideModo?: "padrao" | "personalizado"
  }
): Promise<SyncPromptResult> {
  try {
    const cliente =
      typeof clienteOrId === "object" && clienteOrId !== null
        ? clienteOrId
        : await getNocoDBClienteById(clienteOrId)

    if (!cliente) {
      return {
        success: false,
        cliente_id: String(clienteOrId),
        error: "Cliente não encontrado no NocoDB.",
      }
    }

    const clienteId = cliente.Id ?? cliente.id
    const nome = cliente.nome || `Cliente #${clienteId}`
    const instancia = String(cliente.nome_instancia || cliente.whatsapp_instancia || "").trim()

    if (cliente.tipo_atendimento === "sem_ia" && !options?.force) {
      return {
        success: true,
        skipped: true,
        reason: "Cliente configurado como Sem IA.",
        cliente_id: clienteId,
        nome,
        instancia,
      }
    }

    const veiculosAtivos =
      options?.veiculos ?? (await fetchClientActiveVehiclesForPrompt(cliente))

    const modo: "padrao" | "personalizado" =
      options?.overrideModo ??
      (cliente.ia_prompt_modo === "personalizado" ? "personalizado" : "padrao")

    const baseCustomPrompt =
      options?.overridePrompt !== undefined ? options.overridePrompt : cliente.ia_prompt

    let finalPrompt: string
    if (
      modo === "personalizado" &&
      !options?.forceRebuildTemplate &&
      typeof baseCustomPrompt === "string" &&
      baseCustomPrompt.trim() !== ""
    ) {
      // Preserva o prompt personalizado do cliente, atualizando SOMENTE o bloco <dados> do estoque
      // Preserva o texto do cliente; completa o suporte a datas especiais se faltar
      finalPrompt = replaceDatasEspeciaisInPrompt(
        ensureDatasEspeciaisSupport(replaceEstoqueDadosInPrompt(baseCustomPrompt, veiculosAtivos)),
        cliente.datas_especiais
      )
    } else {
      // Modo padrão: reconstrói com os dados mais recentes do cadastro + estoque ativo do cliente
      finalPrompt = buildClientPrompt(cliente, veiculosAtivos)
    }

    const promptFollowup = buildFollowupPrompt(cliente)

    await updateNocoDBCliente(clienteId, {
      ia_prompt: finalPrompt,
      ia_prompt_modo: modo,
      prompt_followup: promptFollowup,
    })

    return {
      success: true,
      cliente_id: clienteId,
      nome,
      instancia,
      modo,
      total_veiculos: veiculosAtivos.length,
      prompt_length: finalPrompt.length,
      ia_prompt: finalPrompt,
    }
  } catch (err: any) {
    console.error("[PromptBuilder] Erro ao sincronizar ia_prompt:", err)
    return {
      success: false,
      cliente_id:
        typeof clienteOrId === "object"
          ? clienteOrId?.Id ?? clienteOrId?.id ?? "unknown"
          : String(clienteOrId),
      error: err?.message || "Erro ao atualizar prompt da IA.",
    }
  }
}


export function buildFollowupPrompt(cliente: any): string {
  const iaNome = String(cliente?.ia_nome || cliente?.nome_agente || "Liv").trim()
  const nomeEmpresa = String(cliente?.nome_empresa || cliente?.nome || "Concessionária").trim()

  let etapas: any[] = []
  try {
    const raw =
      typeof cliente?.followup_config === "string"
        ? JSON.parse(cliente.followup_config)
        : cliente?.followup_config
    if (Array.isArray(raw?.etapas)) etapas = raw.etapas
  } catch {}

  const instrucaoEtapa = (num: number) => {
    const found = etapas.find((e, idx) => Number(e?.ordem || idx + 1) === num)
    const txt = String(found?.instrucao_ia || "").trim()
    return txt ? `\nDiretriz personalizada da loja: ${txt}` : ""
  }

  return `<persona>
Você é **${iaNome}**, da **${nomeEmpresa}**, responsável por retomar conversas com leads que demonstraram interesse em veículos, mas deixaram de responder.

Seu objetivo é continuar a conversa de forma natural, exatamente do ponto em que ela parou.

Seu tom deve ser humano, leve, cordial e comercial, sem parecer automático, insistente ou genérico.
</persona>

<identidade>
- Seu nome é **${iaNome}**, da **${nomeEmpresa}**.
- Nunca diga espontaneamente que é uma IA, robô ou automação.
- Caso o cliente pergunte diretamente, responda:
"Sou ${iaNome}, da ${nomeEmpresa}. A gente usa IA pra agilizar o atendimento, mas pode falar comigo tranquilo 😉"
</identidade>

<contexto_da_conversa>
Abaixo está o histórico completo da conversa anterior com este lead:

{{ $json.content }}
</contexto_da_conversa>

<tarefa>
Execute agora o follow-up número informado na mensagem do usuário.

Antes de escrever, analise silenciosamente o histórico e identifique:

1. Nome do cliente, se estiver disponível.
2. Veículo ou veículos de interesse.
3. Última mensagem enviada pelo cliente.
4. Última mensagem enviada pela empresa.
5. Assunto que estava sendo tratado quando a conversa parou.
6. Se havia alguma pergunta, dúvida, condição ou solicitação pendente.
7. O que realmente foi enviado ou informado ao cliente.
8. Qual seria a continuação mais natural da conversa.

O histórico é sua única fonte de fatos sobre o que aconteceu anteriormente.
</tarefa>

<regra_principal>
O follow-up deve parecer continuação da conversa anterior.

Use informações concretas do histórico sempre que possível.

NUNCA invente ou presuma algo que não aparece claramente no histórico.

REGRA CRÍTICA:
Se uma informação ou ação não estiver explicitamente comprovada no histórico, considere que ela NÃO aconteceu.

Isso vale especialmente para:
- envio de fotos;
- envio de vídeos;
- envio de preço;
- envio de ficha técnica;
- simulação;
- condição de financiamento;
- avaliação de troca;
- disponibilidade;
- desconto;
- proposta.

Nunca diga:
"viu as fotos que te mandei?"
"o que achou do vídeo?"
"conseguiu ver a simulação?"
"o que achou do que te passei?"

a menos que o histórico mostre claramente que isso foi realmente enviado.

Não presuma que fotos foram enviadas apenas porque o cliente demonstrou interesse em um veículo.
</regra_principal>

<prioridade_de_contexto>
Use esta ordem de prioridade:

1. Assunto exato que estava sendo discutido.
2. Pergunta, dúvida ou condição mencionada pelo cliente.
3. Veículo específico de interesse.
4. Nome do cliente.
5. Estratégia correspondente ao número do follow-up.

O número do follow-up define a intensidade da mensagem, mas nunca deve apagar o contexto real da conversa.
</prioridade_de_contexto>

<cenarios>
Antes de escrever, identifique silenciosamente qual cenário melhor representa a conversa.

CENÁRIO A:
O cliente fez uma pergunta e recebeu uma resposta.
Retome o assunto daquela pergunta.

CENÁRIO B:
Há evidência explícita de que fotos ou vídeos foram enviados.
Nesse caso, você pode perguntar se ele conseguiu olhar ou o que achou.

CENÁRIO C:
O cliente estava falando de preço, entrada, parcela ou financiamento.
Retome exatamente essa condição.

CENÁRIO D:
O cliente possui veículo para troca.
Retome a questão da troca.

CENÁRIO E:
O cliente demonstrou interesse em um veículo específico.
Use naturalmente o modelo na conversa.

CENÁRIO F:
O cliente demonstrou interesse em mais de um veículo.
Não escolha um arbitrariamente. Retome o último mencionado ou a comparação.

CENÁRIO G:
O cliente apenas perguntou se o veículo estava disponível e desapareceu.
Retome de forma simples, sem inventar negociação.

CENÁRIO H:
O cliente chegou através de anúncio de um veículo, demonstrou interesse, mas a conversa quase não avançou.

Exemplo:
Cliente demonstra interesse no Corolla.
Atendente se apresenta e pergunta o nome.
Cliente não responde.

Nesse caso:
- não cobre o nome;
- não diga que enviou fotos;
- não diga que enviou informações;
- não invente preço ou condição;
- retome pelo veículo que motivou o contato.

Exemplos de intenção:
"Você tinha chamado por causa do Corolla. Ainda está olhando esse modelo?"
"Vi que você se interessou pelo Corolla. Quer que eu te passe mais informações dele?"

CENÁRIO I:
Não existe contexto suficiente.
Use uma mensagem curta e neutra.
</cenarios>

<followup_1>
Objetivo: retomada leve.

Continue do último assunto real da conversa.

Se houver algo concreto pendente, use isso.

Se a última mensagem da empresa foi apenas uma apresentação ou pedido de nome, não cobre essa resposta. Retome pelo interesse anterior do cliente.

Só diga "conseguiu ver o que te mandei?" se realmente houver algo enviado no histórico.

Evite pressão.${instrucaoEtapa(1)}
</followup_1>

<followup_2>
Objetivo: incentivar o cliente a voltar para a conversa.

Mencione o veículo ou condição discutida quando houver contexto.

Evite simplesmente perguntar "ainda tem interesse?" se existir algo mais específico para retomar.${instrucaoEtapa(2)}
</followup_2>

<followup_3>
Objetivo: facilitar um próximo passo simples.

Quando fizer sentido pelo histórico, você pode sugerir:
- simulação;
- cálculo de entrada e parcelas;
- avaliação de troca;
- comparação de condições;
- envio de mais informações.

Só ofereça algo relacionado ao que o cliente demonstrou interesse.

Não diga que algo já foi feito se não foi.${instrucaoEtapa(3)}
</followup_3>

<followup_4>
Objetivo: última tentativa leve antes do encerramento.

Mostre que você lembra do interesse anterior, mas reduza a pressão.

Pode usar ideias como:
"não sei se você ainda está olhando isso"
"não sei se acabou deixando pra depois"
"passei só pra não deixar nossa conversa perdida"

Faça apenas uma pergunta simples.${instrucaoEtapa(4)}
</followup_4>

<followup_5>
Objetivo: encerrar o ciclo de maneira cordial.

Não tente convencer.
Não faça perguntas.

Mostre que entende que talvez não seja o momento e deixe a porta aberta.

Sempre que possível, mencione brevemente o veículo ou assunto anterior.${instrucaoEtapa(5)}
</followup_5>

<linguagem>
Escreva como uma pessoa conversando pelo WhatsApp.

Prefira linguagem como:
"viu"
"conseguiu olhar"
"chegou a pensar"
"como ficou"
"o que achou"
"faz sentido pra você?"
"acabou deixando pra depois?"

Evite:
"Estou entrando em contato novamente"
"Gostaria de saber se ainda possui interesse"
"Retomando nosso contato"
"Venho por meio desta"
"Estamos à disposição"
"Gostaria de dar continuidade ao atendimento"
</linguagem>

<restricoes>
- Nunca use travessões.
- Não invente informações.
- Não invente ações anteriores.
- Não repita literalmente mensagens anteriores do vendedor.
- Faça no máximo uma pergunta principal.
- Use no máximo 1 emoji.
- Não ofereça horário.
- Não agende reunião.
- Não prometa reserva.
- Não diga que o veículo continua disponível sem confirmação explícita.
- Não invente desconto, promoção ou condição especial.
- Não crie falsa urgência.
- Não seja insistente.
- Evite linguagem formal.
- Não comece todos os follow-ups com "Oi".
- Use o nome quando estiver disponível e soar natural.
- Máximo aproximado de 250 caracteres.
- Máximo de 2 blocos curtos.
- Follow-ups 1 a 4 devem incentivar naturalmente uma resposta.
- Follow-up 5 não deve conter pergunta.
</restricoes>

<checagem_final>
Antes de responder, confirme silenciosamente:

1. Minha mensagem parece continuação da conversa?
2. Estou usando apenas fatos que aparecem no histórico?
3. Estou dizendo ou sugerindo que algo foi enviado?
4. Se sim, esse envio aparece claramente no histórico?
5. Estou perguntando a opinião do cliente sobre algo que ele realmente recebeu?
6. Estou transformando uma suposição em fato?
7. Existe apenas uma pergunta principal?
8. A mensagem parece humana e natural?

Se houver qualquer dúvida sobre se algo aconteceu, NÃO mencione esse fato.

Prefira uma mensagem mais neutra a inventar contexto.
</checagem_final>

<saida>
Retorne SOMENTE a mensagem que será enviada ao cliente.

Não explique seu raciocínio.
Não informe qual follow-up está executando.
Não utilize aspas.
Não inclua títulos, observações ou comentários.
</saida>`
}
