/**
 * src/lib/credere/js-simulacao-template.ts
 *
 * Código JavaScript padrão do Code node (n8n) para processar o retorno
 * da simulação Credere e montar texto_vendedor / texto_cliente.
 * Salvo na coluna `js_simulacao_credere` de cada cliente no NocoDB.
 */

export const DEFAULT_JS_SIMULACAO_CREDERE = `// Code node - Run Once for All Items

// ─────────────────────────────────────────────
// CONFIGURE AQUI (dados da loja)
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// Bancos permitidos para o cliente
// Edite os códigos Febraban abaixo conforme necessário.
// Deixe o array vazio [] para mostrar TODOS os bancos aprovados.
// ─────────────────────────────────────────────

const BANCOS_PERMITIDOS_CLIENTE = [];

// ─────────────────────────────────────────────
// Convite para ir até a loja
// ─────────────────────────────────────────────


// ─────────────────────────────────────────────
// Helpers gerais
// ─────────────────────────────────────────────

function parseJsonSeguro(valor, fallback = null) {
  if (valor === null || valor === undefined || valor === '') return fallback;
  if (typeof valor === 'object') return valor;
  if (typeof valor === 'string') {
    try {
      return JSON.parse(valor);
    } catch (e) {
      return fallback;
    }
  }
  return fallback;
}

function somenteNumeros(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\\D/g, '');
}

function primeiroValorValido(...valores) {
  for (const valor of valores) {
    if (
      valor !== null &&
      valor !== undefined &&
      valor !== '' &&
      !Number.isNaN(Number(valor))
    ) {
      return valor;
    }
  }
  return null;
}

function primeiroTextoValido(...valores) {
  for (const valor of valores) {
    if (
      valor !== null &&
      valor !== undefined &&
      String(valor).trim() !== ''
    ) {
      return String(valor).trim();
    }
  }
  return null;
}

function reais(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  return Math.round(Number(valor)) / 100;
}

function moedaCentavos(valor) {
  if (valor === null || valor === undefined || valor === '') return 'Não informado';
  const numero = Number(valor);
  if (Number.isNaN(numero)) return 'Não informado';
  return (numero / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function normalizarBooleano(valor) {
  if (valor === true) return true;
  if (valor === false) return false;
  const texto = String(valor || '').trim().toLowerCase();
  if (['sim', 's', 'true', '1', 'possui', 'tem'].includes(texto)) return true;
  if (['não', 'nao', 'n', 'false', '0', 'nao possui', 'não possui'].includes(texto)) return false;
  return null;
}

function formatarCpfCnpj(valor) {
  const numeros = somenteNumeros(valor);
  if (numeros.length === 11) {
    return numeros.replace(/(\\d{3})(\\d{3})(\\d{3})(\\d{2})/, '$1.$2.$3-$4');
  }
  if (numeros.length === 14) {
    return numeros.replace(/(\\d{2})(\\d{3})(\\d{3})(\\d{4})(\\d{2})/, '$1.$2.$3/$4-$5');
  }
  return valor || 'Não informado';
}

function formatarTelefone(valor) {
  const numeros = somenteNumeros(valor);
  if (numeros.length === 13 && numeros.startsWith('55')) {
    return numeros.replace(/^55(\\d{2})(\\d{5})(\\d{4})$/, '($1) $2-$3');
  }
  if (numeros.length === 11) {
    return numeros.replace(/^(\\d{2})(\\d{5})(\\d{4})$/, '($1) $2-$3');
  }
  if (numeros.length === 10) {
    return numeros.replace(/^(\\d{2})(\\d{4})(\\d{4})$/, '($1) $2-$3');
  }
  return valor || 'Não informado';
}

function formatarDataBR(data) {
  if (!data) return 'Não informado';
  const texto = String(data);
  const matchIso = texto.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  if (matchIso) {
    return \`\${matchIso[3]}/\${matchIso[2]}/\${matchIso[1]}\`;
  }
  return texto;
}

function descricaoStatus(status) {
  const descricoes = {
    aprovado: 'Aprovado',
    pre_aprovado: 'Pré-aprovado',
    possivel_aprovar: 'Possível aprovar',
    reprocessar: 'Reprocessar',
    reprovado: 'Reprovado',
    ignorado: 'Ignorado',
    sem_retorno: 'Sem retorno'
  };
  return descricoes[status] || status || 'Ignorado';
}

// ─────────────────────────────────────────────
// Classificação das condições
// ─────────────────────────────────────────────

function classificarCondicao(cond) {
  if (!cond) return 'ignorado';
  if (cond.credit_approved === true) return 'aprovado';
  if (cond.pre_approval_status === 3) return 'pre_aprovado';
  if (cond.pre_approval_status === 2) return 'possivel_aprovar';
  if (cond.pre_approval_status === 1) return 'reprovado';
  if (cond.available === true) return 'aprovado';
  if (
    cond.reason_identifier === 'down_payment_less_than_minimum_value' ||
    cond.reason_identifier === 'timeout' ||
    cond.bank_minimum_down_payment
  ) {
    return 'reprocessar';
  }
  return 'ignorado';
}

function prioridadeStatus(status) {
  const prioridades = {
    aprovado: 1,
    pre_aprovado: 2,
    possivel_aprovar: 3,
    reprocessar: 4,
    reprovado: 5,
    ignorado: 6,
    sem_retorno: 7
  };
  return prioridades[status] || 99;
}

// ─────────────────────────────────────────────
// Parcelas
// ─────────────────────────────────────────────

function parcelaTemValor(parcela) {
  if (!parcela) return false;
  return (
    parcela.valor_parcela_centavos !== null &&
    parcela.valor_parcela_centavos !== undefined &&
    parcela.valor_parcela_centavos !== '' &&
    Number(parcela.valor_parcela_centavos) > 0
  );
}

function parcelaValidaParaCliente(parcela) {
  if (!parcelaTemValor(parcela)) return false;
  return (
    parcela.status === 'aprovado' ||
    parcela.status === 'pre_aprovado' ||
    parcela.status === 'possivel_aprovar'
  );
}

function parcelasValidasDoBanco(banco) {
  if (!banco || !Array.isArray(banco.parcelas)) return [];
  return banco.parcelas
    .filter(parcelaValidaParaCliente)
    .sort((a, b) => Number(a.parcelas) - Number(b.parcelas));
}

function bancoTemParcelasValidasParaCliente(banco) {
  return parcelasValidasDoBanco(banco).length > 0;
}

function obterParcelasCliente(banco) {
  return parcelasValidasDoBanco(banco);
}

function entradasUnicasDasParcelas(parcelas) {
  const entradas = parcelas
    .map(p => p.entrada_centavos)
    .filter(v => v !== null && v !== undefined && v !== '');
  return [...new Set(entradas.map(v => Number(v)))];
}

function valoresFinanciadosUnicosDasParcelas(parcelas) {
  const valores = parcelas
    .map(p => p.valor_financiado_centavos)
    .filter(v => v !== null && v !== undefined && v !== '');
  return [...new Set(valores.map(v => Number(v)))];
}

// ─────────────────────────────────────────────
// Montagem dos bancos
// ─────────────────────────────────────────────

function criarBancoBase(cond, origem) {
  const codigo =
    cond.bank?.febraban_code ||
    cond.bank_febraban_code ||
    cond.codigo_febraban ||
    'sem_codigo';

  const nome =
    cond.bank?.nickname ||
    cond.bank?.name ||
    cond.banco ||
    'Banco não informado';

  return {
    banco: nome,
    codigo_febraban: codigo,
    banco_id: cond.bank?.id || null,
    origem,
    entrada: reais(cond.down_payment),
    entrada_centavos: cond.down_payment ?? null,
    entrada_minima: reais(cond.bank_minimum_down_payment),
    entrada_minima_centavos: cond.bank_minimum_down_payment ?? null,
    entrada_sugerida: reais(cond.bank_down_payment_suggestion),
    entrada_sugerida_centavos: cond.bank_down_payment_suggestion ?? null,
    valor_financiado: reais(cond.financed_amount),
    valor_financiado_centavos: cond.financed_amount ?? null,
    parcelas: [],
    possui_aprovacao: false,
    possui_pre_aprovacao: false,
    possui_possivel_aprovar: false,
    precisa_reprocessar: false,
    reprovado: false,
    status: 'ignorado',
    status_descricao: 'Ignorado',
    pre_approval_status: cond.pre_approval_status ?? null,
    motivo: null
  };
}

function adicionarCondicaoNoBanco(bancos, cond, origem) {
  if (!cond) return;

  const codigo =
    cond.bank?.febraban_code ||
    cond.bank_febraban_code ||
    cond.codigo_febraban ||
    'sem_codigo';

  if (!bancos[codigo]) {
    bancos[codigo] = criarBancoBase(cond, origem);
  }

  const statusCondicao = classificarCondicao(cond);

  if (prioridadeStatus(statusCondicao) < prioridadeStatus(bancos[codigo].status)) {
    bancos[codigo].status = statusCondicao;
    bancos[codigo].status_descricao = descricaoStatus(statusCondicao);
  }

  if (statusCondicao === 'aprovado') bancos[codigo].possui_aprovacao = true;
  if (statusCondicao === 'pre_aprovado') bancos[codigo].possui_pre_aprovacao = true;
  if (statusCondicao === 'possivel_aprovar') bancos[codigo].possui_possivel_aprovar = true;
  if (statusCondicao === 'reprocessar') bancos[codigo].precisa_reprocessar = true;
  if (statusCondicao === 'reprovado') bancos[codigo].reprovado = true;

  bancos[codigo].pre_approval_status =
    cond.pre_approval_status ?? bancos[codigo].pre_approval_status;

  bancos[codigo].motivo = cond.reason || bancos[codigo].motivo;

  if (cond.bank_minimum_down_payment) {
    bancos[codigo].entrada_minima = reais(cond.bank_minimum_down_payment);
    bancos[codigo].entrada_minima_centavos = cond.bank_minimum_down_payment;
  }

  if (cond.bank_down_payment_suggestion) {
    bancos[codigo].entrada_sugerida = reais(cond.bank_down_payment_suggestion);
    bancos[codigo].entrada_sugerida_centavos = cond.bank_down_payment_suggestion;
  }

  const valorParcelaCentavos = primeiroValorValido(
    cond.last_installment_value,
    cond.first_installment_value,
    cond.payment_flow?.[String(cond.installments)],
    cond.payment_flow?.[cond.installments]
  );

  const parcela = {
    origem,
    parcelas: cond.installments,
    disponivel: cond.available === true,
    aprovado: statusCondicao === 'aprovado',
    pre_aprovado: statusCondicao === 'pre_aprovado',
    possivel_aprovar: statusCondicao === 'possivel_aprovar',
    reprocessar: statusCondicao === 'reprocessar',
    reprovado: statusCondicao === 'reprovado',
    credit_approved: cond.credit_approved === true,
    available: cond.available === true,
    pre_approval_status: cond.pre_approval_status ?? null,
    status: statusCondicao,
    status_descricao: descricaoStatus(statusCondicao),
    entrada: reais(cond.down_payment),
    entrada_centavos: cond.down_payment ?? null,
    entrada_minima: reais(cond.bank_minimum_down_payment),
    entrada_minima_centavos: cond.bank_minimum_down_payment ?? null,
    entrada_sugerida: reais(cond.bank_down_payment_suggestion),
    entrada_sugerida_centavos: cond.bank_down_payment_suggestion ?? null,
    valor_financiado: reais(cond.financed_amount),
    valor_financiado_centavos: cond.financed_amount ?? null,
    valor_parcela: reais(valorParcelaCentavos),
    valor_parcela_centavos: valorParcelaCentavos ?? null,
    primeira_parcela: reais(cond.first_installment_value),
    primeira_parcela_centavos: cond.first_installment_value ?? null,
    ultima_parcela: reais(cond.last_installment_value),
    ultima_parcela_centavos: cond.last_installment_value ?? null,
    cet_mensal: cond.cet_monthly ?? null,
    cet_anual: cond.cet_annually ?? null,
    juros_mensal: cond.interest_monthly ?? null,
    juros_anual: cond.interest_annually ?? null,
    motivo: cond.reason ?? null
  };

  if (
    statusCondicao === 'aprovado' ||
    statusCondicao === 'pre_aprovado' ||
    statusCondicao === 'possivel_aprovar'
  ) {
    bancos[codigo].entrada_centavos = primeiroValorValido(
      cond.down_payment,
      bancos[codigo].entrada_centavos
    );
    bancos[codigo].entrada = reais(bancos[codigo].entrada_centavos);
    bancos[codigo].valor_financiado_centavos = primeiroValorValido(
      cond.financed_amount,
      bancos[codigo].valor_financiado_centavos
    );
    bancos[codigo].valor_financiado = reais(bancos[codigo].valor_financiado_centavos);
    bancos[codigo].origem = origem;
  }

  const indexExistente = bancos[codigo].parcelas.findIndex(p => {
    return Number(p.parcelas) === Number(parcela.parcelas);
  });

  if (indexExistente >= 0) {
    const antiga = bancos[codigo].parcelas[indexExistente];
    if (
      prioridadeStatus(parcela.status) < prioridadeStatus(antiga.status) ||
      origem === 'reprocessamento'
    ) {
      bancos[codigo].parcelas[indexExistente] = parcela;
    }
  } else {
    bancos[codigo].parcelas.push(parcela);
  }
}

function montarBancos(simulacaoInicial, simulacaoReprocessamento) {
  const bancos = {};

  const conditionsInicial = simulacaoInicial?.simulation?.conditions || [];
  const conditionsReprocessamento = simulacaoReprocessamento?.simulation?.conditions || [];

  for (const cond of conditionsInicial) {
    adicionarCondicaoNoBanco(bancos, cond, 'inicial');
  }

  for (const cond of conditionsReprocessamento) {
    adicionarCondicaoNoBanco(bancos, cond, 'reprocessamento');
  }

  const todosBancos = Object.values(bancos);

  for (const banco of todosBancos) {
    banco.parcelas = banco.parcelas.sort((a, b) => Number(a.parcelas) - Number(b.parcelas));

    const parcelasValidas = parcelasValidasDoBanco(banco);
    const entradasUnicas = entradasUnicasDasParcelas(parcelasValidas);
    const valoresFinanciadosUnicos = valoresFinanciadosUnicosDasParcelas(parcelasValidas);

    if (entradasUnicas.length === 1) {
      banco.entrada_centavos = entradasUnicas[0];
      banco.entrada = reais(entradasUnicas[0]);
    }

    if (valoresFinanciadosUnicos.length === 1) {
      banco.valor_financiado_centavos = valoresFinanciadosUnicos[0];
      banco.valor_financiado = reais(valoresFinanciadosUnicos[0]);
    }

    if (
      banco.status === 'aprovado' ||
      banco.status === 'pre_aprovado' ||
      banco.status === 'possivel_aprovar'
    ) {
      banco.precisa_reprocessar = false;
    }
  }

  return todosBancos.sort((a, b) => {
    const prioridadeA = prioridadeStatus(a.status);
    const prioridadeB = prioridadeStatus(b.status);
    if (prioridadeA !== prioridadeB) return prioridadeA - prioridadeB;
    return String(a.banco).localeCompare(String(b.banco));
  });
}

// ─────────────────────────────────────────────
// Status geral para CRM / banco de dados
// ─────────────────────────────────────────────

function montarStatusGeral(todosBancos) {
  const bancos = Array.isArray(todosBancos) ? todosBancos : [];

  const bancosComParcelasValidas = bancos.filter(bancoTemParcelasValidasParaCliente);

  const temAprovado = bancosComParcelasValidas.some(banco => banco.status === 'aprovado');
  const temPreAprovado = bancosComParcelasValidas.some(banco => banco.status === 'pre_aprovado');
  const temPossivelAprovar = bancosComParcelasValidas.some(banco => banco.status === 'possivel_aprovar');
  const temReprocessar = bancos.some(banco => banco.status === 'reprocessar');
  const temReprovado = bancos.some(banco => banco.status === 'reprovado');
  const temIgnorado = bancos.some(banco => banco.status === 'ignorado');

  let statusGeral = 'sem_retorno';

  if (temAprovado) {
    statusGeral = 'aprovado';
  } else if (temPreAprovado) {
    statusGeral = 'pre_aprovado';
  } else if (temPossivelAprovar) {
    statusGeral = 'possivel_aprovar';
  } else if (temReprocessar) {
    statusGeral = 'reprocessar';
  } else if (temReprovado || temIgnorado || bancos.length > 0) {
    statusGeral = 'reprovado';
  }

  return {
    status_geral: statusGeral,
    status_geral_descricao: descricaoStatus(statusGeral),
    aprovado: statusGeral === 'aprovado',
    pre_aprovado: statusGeral === 'pre_aprovado',
    possivel_aprovar: statusGeral === 'possivel_aprovar',
    reprocessar: statusGeral === 'reprocessar',
    reprovado: statusGeral === 'reprovado',
    tem_aprovado: temAprovado,
    tem_pre_aprovado: temPreAprovado,
    tem_possivel_aprovar: temPossivelAprovar,
    tem_reprocessar: temReprocessar,
    tem_reprovado: temReprovado,
    total_bancos: bancos.length,
    total_bancos_com_parcelas_validas: bancosComParcelasValidas.length
  };
}

// ─────────────────────────────────────────────
// Montagem dos textos
// ─────────────────────────────────────────────

function montarBlocoParcelas(parcelas, mostrarEntradaPorParcela = false, mostrarValorFinanciadoPorParcela = false) {
  let texto = '';

  for (const parcela of parcelas) {
    let emoji = '✅';
    if (parcela.status === 'pre_aprovado') emoji = '🟢';
    if (parcela.status === 'possivel_aprovar') emoji = '🟡';

    texto += \`\${emoji} *\${parcela.parcelas}x de \${moedaCentavos(parcela.valor_parcela_centavos)}*\`;

    if (mostrarEntradaPorParcela && parcela.entrada_centavos !== null && parcela.entrada_centavos !== undefined) {
      texto += \` — Entrada: \${moedaCentavos(parcela.entrada_centavos)}\`;
    }

    if (mostrarValorFinanciadoPorParcela && parcela.valor_financiado_centavos !== null && parcela.valor_financiado_centavos !== undefined) {
      texto += \` — Financiado: \${moedaCentavos(parcela.valor_financiado_centavos)}\`;
    }

    texto += \`\\n\`;
  }

  texto += \`\\n\`;
  return texto;
}

function montarBlocoBancosVendedor(titulo, bancos, statusDoBloco) {
  const bancosValidos = bancos.filter(banco => {
    if (!banco) return false;
    if (statusDoBloco === 'aprovados') return bancoTemParcelasValidasParaCliente(banco);
    return banco.status === statusDoBloco;
  });

  if (bancosValidos.length === 0) return '';

  let texto = \`\${titulo}\\n\\n\`;

  for (const banco of bancosValidos) {
    const parcelas = statusDoBloco === 'aprovados'
      ? obterParcelasCliente(banco)
      : banco.parcelas || [];

    const primeiraParcela = parcelas[0];
    const entradasUnicas = entradasUnicasDasParcelas(parcelas);
    const valoresFinanciadosUnicos = valoresFinanciadosUnicosDasParcelas(parcelas);
    const mostrarEntradaPorParcela = entradasUnicas.length > 1;
    const mostrarValorFinanciadoPorParcela = valoresFinanciadosUnicos.length > 1;

    const entradaBanco = entradasUnicas.length === 1
      ? entradasUnicas[0]
      : primeiroValorValido(primeiraParcela?.entrada_centavos, banco.entrada_centavos);

    const valorFinanciadoBanco = valoresFinanciadosUnicos.length === 1
      ? valoresFinanciadosUnicos[0]
      : primeiroValorValido(primeiraParcela?.valor_financiado_centavos, banco.valor_financiado_centavos);

    texto += \`🏦 *\${banco.banco}*\\n\`;
    texto += \`Status: \${banco.status_descricao || descricaoStatus(banco.status)}\\n\`;

    if (!mostrarEntradaPorParcela && entradaBanco !== null) {
      texto += \`💰 Entrada usada: \${moedaCentavos(entradaBanco)}\\n\`;
    }

    if (!mostrarValorFinanciadoPorParcela && valorFinanciadoBanco !== null) {
      texto += \`📊 Valor financiado: \${moedaCentavos(valorFinanciadoBanco)}\\n\`;
    }

    if (parcelas.length > 0 && statusDoBloco === 'aprovados') {
      texto += \`\\n\`;
      texto += montarBlocoParcelas(parcelas, mostrarEntradaPorParcela, mostrarValorFinanciadoPorParcela);
    }

    if (statusDoBloco !== 'aprovados') {
      if (banco.motivo) texto += \`Motivo: \${banco.motivo}\\n\`;
      if (banco.entrada_minima_centavos) texto += \`Entrada mínima banco: \${moedaCentavos(banco.entrada_minima_centavos)}\\n\`;
      if (banco.entrada_sugerida_centavos) texto += \`Entrada sugerida banco: \${moedaCentavos(banco.entrada_sugerida_centavos)}\\n\`;
      texto += \`\\n\`;
    }
  }

  return texto.trim() + '\\n\\n';
}

function montarBlocoBancosCliente(bancos) {
  if (bancos.length === 0) return '';

  let texto = '';

  for (const banco of bancos) {
    const parcelas = obterParcelasCliente(banco);
    const primeiraParcela = parcelas[0];
    const entradasUnicas = entradasUnicasDasParcelas(parcelas);
    const valoresFinanciadosUnicos = valoresFinanciadosUnicosDasParcelas(parcelas);
    const mostrarEntradaPorParcela = entradasUnicas.length > 1;
    const mostrarValorFinanciadoPorParcela = valoresFinanciadosUnicos.length > 1;

    const entradaBanco = entradasUnicas.length === 1
      ? entradasUnicas[0]
      : primeiroValorValido(primeiraParcela?.entrada_centavos, banco.entrada_centavos);

    const valorFinanciadoBanco = valoresFinanciadosUnicos.length === 1
      ? valoresFinanciadosUnicos[0]
      : primeiroValorValido(primeiraParcela?.valor_financiado_centavos, banco.valor_financiado_centavos);

    texto += \`🏦 *\${banco.banco}*\\n\`;

    if (!mostrarEntradaPorParcela && entradaBanco !== null) {
      texto += \`💰 Entrada: \${moedaCentavos(entradaBanco)}\\n\`;
    }

    if (!mostrarValorFinanciadoPorParcela && valorFinanciadoBanco !== null) {
      texto += \`📊 Valor financiado: \${moedaCentavos(valorFinanciadoBanco)}\\n\`;
    }

    texto += \`\\n\`;
    texto += montarBlocoParcelas(parcelas, mostrarEntradaPorParcela, mostrarValorFinanciadoPorParcela);
  }

  return texto.trim() + '\\n\\n';
}

function montarMensagemClienteReprovado({
  nomeCliente,
  veiculoNomeCompleto,
  valorVeiculoCentavos,
  valorEntradaCentavos
}) {
  let texto = '';
  const saudacao = nomeCliente ? \`Oi, \${nomeCliente}!\` : \`Oi, tudo bem!\`;

  texto += \`\${saudacao} Fizemos a simulação do financiamento para o veículo:\\n\\n\`;
  texto += \`🚗 *\${veiculoNomeCompleto || 'Veículo selecionado'}*\\n\`;

  if (valorVeiculoCentavos !== null) texto += \`💰 Valor do veículo: \${moedaCentavos(valorVeiculoCentavos)}\\n\`;
  if (valorEntradaCentavos !== null) texto += \`💵 Entrada informada: \${moedaCentavos(valorEntradaCentavos)}\\n\`;

  texto += \`\\nNo momento, não encontramos uma condição aprovada automaticamente pelos bancos consultados.\\n\\n\`;
  texto += \`Mas isso não significa que você precise desistir. Um vendedor também vai entrar em contato para analisar outras formas de aprovação.\\n\\n\`;

  return texto.trim();
}

// ─────────────────────────────────────────────
// Execução principal
// ─────────────────────────────────────────────

const items = $input.all();
const saida = [];

for (const item of items) {
  const json = item.json || {};

  const simulacaoInicial = parseJsonSeguro(json.extrai_json_simulacao_inicial, null);
  const simulacaoReprocessamento = parseJsonSeguro(json.extrai_json_simulacao_reprocessamento, null);
  const informacoes = parseJsonSeguro(json.informacoes, {});
  const vendedor = primeiroTextoValido(json.vendedor, null);

  const simulationBase =
    simulacaoReprocessamento?.simulation ||
    simulacaoInicial?.simulation ||
    {};

  const lead = simulationBase.lead || {};
  const vehicle = simulationBase.vehicle || {};
  const vehicleModel = vehicle.vehicle_model || {};

  const nomeCliente = primeiroTextoValido(
    informacoes.nome_cliente,
    informacoes.nome,
    json.nome_cliente,
    lead.name
  );

  const nomeClienteTexto = nomeCliente;

  const telefoneCliente = primeiroValorValido(
    informacoes.telefone_cliente,
    informacoes.telefone,
    lead.phone_number
  );

  const cpfCnpj = primeiroTextoValido(
    informacoes.cpf_cnpj, informacoes.cpf, informacoes.cnpj,
    informacoes.documento, informacoes.cpf_cliente, informacoes.cnpj_cliente,
    json.cpf_cnpj, json.cpf, json.cnpj, json.documento,
    json.cpf_cliente, json.cnpj_cliente,
    simulationBase.lead?.cpf_cnpj, simulationBase.lead?.cpf,
    lead.cpf_cnpj, lead.cpf
  );

  const email = primeiroTextoValido(informacoes.email, lead.email);
  const dataNascimento = primeiroTextoValido(informacoes.data_nascimento, lead.birthdate);
  const possuiCnh = primeiroTextoValido(informacoes.possui_cnh, lead.has_cnh);
  const genero = primeiroTextoValido(
    informacoes.genero,
    lead.gender?.credere_identifier,
    lead.gender?.label
  );

  const valorVeiculoCentavos = primeiroValorValido(
    simulationBase.assets_value,
    simulationBase.asset_value,
    vehicle.asset_value,
    informacoes.valor_veiculo
  );

  const valorEntradaCentavos = primeiroValorValido(
    informacoes.valor_entrada,
    informacoes.entrada,
    informacoes.down_payment
  );

  // ─────────────────────────────────────────────
  // Veículo: dados diretos do item > Information Extractor > Credere
  // Mantém a marca, modelo, versão e ano vindos do estoque.
  // ─────────────────────────────────────────────
  let dadosExtrator = parseJsonSeguro(json.information_extractor, null)
    || parseJsonSeguro(json.veiculo_extraido, null)
    || parseJsonSeguro(json.output, null);

  if (!dadosExtrator) {
    try {
      const resultadoNode = $('Information Extractor').first().json;
      dadosExtrator = parseJsonSeguro(resultadoNode.output, resultadoNode);
    } catch (e) {
      dadosExtrator = null;
    }
  }
  dadosExtrator = dadosExtrator?.output || dadosExtrator || {};

  // O JSON de entrada deste Code node já pode conter os campos
  // marca, modelo, versao e ano no nível superior (como no seu print).
  const dadosDiretos = {
    marca: primeiroTextoValido(json.marca, json.veiculo_marca, informacoes.marca, informacoes.veiculo_marca),
    modelo: primeiroTextoValido(json.modelo, json.veiculo_modelo, informacoes.modelo, informacoes.veiculo_modelo),
    versao: primeiroTextoValido(json.versao, json.veiculo_versao, informacoes.versao, informacoes.veiculo_versao),
    ano: primeiroTextoValido(json.ano, json.veiculo_ano, informacoes.ano, informacoes.veiculo_ano),
    nome: primeiroTextoValido(json.veiculo_nome, json.nome_veiculo, informacoes.veiculo_nome, informacoes.nome_veiculo)
  };
  const temDadosDiretos = Boolean(dadosDiretos.modelo);
  const statusEncontrado = dadosExtrator.veiculo_encontrado;
  const correspondenciaNegada = statusEncontrado === false || statusEncontrado === 'false'
    || dadosExtrator.multiplas_correspondencias === true
    || dadosExtrator.multiplas_correspondencias === 'true';
  const extratorConfirmado = !correspondenciaNegada
    && (statusEncontrado === true || statusEncontrado === 'true')
    && Boolean(dadosExtrator.modelo);

  // Se o estoque foi anexado ao item, ele tem prioridade; depois o extrator.
  // Só usar dados da Credere quando não houver dados do veículo do estoque.
  const usarEstoque = temDadosDiretos || extratorConfirmado;
  const origem = temDadosDiretos ? dadosDiretos : extratorConfirmado ? dadosExtrator : null;
  const marcaVeiculo = usarEstoque
    ? primeiroTextoValido(origem.marca)
    : correspondenciaNegada ? null : primeiroTextoValido(vehicleModel.brand);
  const modeloVeiculo = usarEstoque
    ? primeiroTextoValido(origem.modelo)
    : correspondenciaNegada ? null : primeiroTextoValido(vehicleModel.model_name);
  const versaoVeiculo = usarEstoque
    ? primeiroTextoValido(origem.versao)
    : correspondenciaNegada ? null : primeiroTextoValido(vehicleModel.version);
  const anoVeiculo = usarEstoque
    ? primeiroTextoValido(origem.ano)
    : correspondenciaNegada ? null : primeiroTextoValido(vehicle.model_year, vehicle.manufacture_year);
  const nomeVeiculo = usarEstoque
    ? primeiroTextoValido(origem.nome, origem.modelo)
    : primeiroTextoValido(modeloVeiculo);
  const placaVeiculo = primeiroTextoValido(
    informacoes.placa_veiculo, informacoes.placa, json.placa_veiculo, vehicle.license_plate_code
  );

  // Evita repetição de marca ou modelo já embutidos no texto.
  function removerPrefixoRepetido(valor, prefixo) {
    const texto = String(valor || '').trim();
    const anterior = String(prefixo || '').trim();
    if (!anterior) return texto;
    return texto.toLowerCase().startsWith(anterior.toLowerCase() + ' ')
      ? texto.slice(anterior.length).trim() : texto;
  }
  const modeloLimpo = removerPrefixoRepetido(nomeVeiculo || modeloVeiculo, marcaVeiculo);
  let versaoLimpa = removerPrefixoRepetido(versaoVeiculo, marcaVeiculo);
  versaoLimpa = removerPrefixoRepetido(versaoLimpa, modeloLimpo);
  const anoTexto = String(anoVeiculo || '').trim();
  const partesVeiculo = [marcaVeiculo, modeloLimpo, versaoLimpa]
    .map(v => String(v || '').trim()).filter(Boolean);
  let veiculoNomeCompleto = partesVeiculo.join(' ');
  if (anoTexto && !veiculoNomeCompleto.includes(anoTexto)) {
    veiculoNomeCompleto += \` \${anoTexto}\`;
  }
  veiculoNomeCompleto = veiculoNomeCompleto.trim().toUpperCase();

  const todosBancos = montarBancos(simulacaoInicial, simulacaoReprocessamento);

  // Todos os aprovados — usado no texto do vendedor e no status geral
  const bancosAprovados = todosBancos.filter(bancoTemParcelasValidasParaCliente);

  // Aprovados filtrados pela whitelist — usado apenas no texto do cliente
  const bancosAprovadosCliente = bancosAprovados.filter(b => {
    if (BANCOS_PERMITIDOS_CLIENTE.length === 0) return true; // sem filtro = mostra todos
    return BANCOS_PERMITIDOS_CLIENTE.includes(b.codigo_febraban);
  });

  const bancosReprocessar = todosBancos.filter(b => b.status === 'reprocessar');
  const bancosReprovados = todosBancos.filter(b => b.status === 'reprovado');
  const bancosIgnorados = todosBancos.filter(b => b.status === 'ignorado');

  const statusGeral = montarStatusGeral(todosBancos);

  // ─────────────────────────────────────────────
  // Texto vendedor
  // ─────────────────────────────────────────────

  let textoVendedor = '';

  textoVendedor += \`*Resumo da simulação Credere*\\n\\n\`;
  if (vendedor) textoVendedor += \`🧑💼 *Vendedor:* \${vendedor}\\n\`;
  textoVendedor += \`👤 *Cliente:* \${nomeCliente || 'Não informado'}\\n\`;
  textoVendedor += \`📞 *Telefone:* \${formatarTelefone(telefoneCliente)}\\n\`;
  textoVendedor += \`📄 *CPF/CNPJ:* \${formatarCpfCnpj(cpfCnpj)}\\n\`;

  if (email) textoVendedor += \`✉️ *E-mail:* \${email}\\n\`;
  if (dataNascimento) textoVendedor += \`🎂 *Nascimento:* \${formatarDataBR(dataNascimento)}\\n\`;
  if (genero) textoVendedor += \`⚧ *Gênero:* \${genero}\\n\`;

  const possuiCnhNormalizado = normalizarBooleano(possuiCnh);
  if (possuiCnhNormalizado !== null) {
    textoVendedor += \`🪪 *Possui CNH:* \${possuiCnhNormalizado ? 'Sim' : 'Não'}\\n\`;
  }

  textoVendedor += \`\\n\`;
  textoVendedor += \`🚗 *Veículo:* \${veiculoNomeCompleto || 'Não informado'}\\n\`;
  if (placaVeiculo) textoVendedor += \`🔖 *Placa:* \${placaVeiculo}\\n\`;
  if (valorVeiculoCentavos !== null) textoVendedor += \`💰 *Valor do veículo:* \${moedaCentavos(valorVeiculoCentavos)}\\n\`;
  if (valorEntradaCentavos !== null) textoVendedor += \`💵 *Entrada informada:* \${moedaCentavos(valorEntradaCentavos)}\\n\`;
  textoVendedor += \`\\n\`;

  if (bancosAprovados.length > 0) {
    textoVendedor += montarBlocoBancosVendedor(\`✅ *Condições aprovadas / disponíveis*\`, bancosAprovados, 'aprovados');
  }
  if (bancosReprocessar.length > 0) {
    textoVendedor += montarBlocoBancosVendedor(\`🔁 *Bancos que precisam de ajuste/reprocessamento*\`, bancosReprocessar, 'reprocessar');
  }
  if (bancosReprovados.length > 0) {
    textoVendedor += montarBlocoBancosVendedor(\`❌ *Bancos reprovados*\`, bancosReprovados, 'reprovado');
  }
  if (bancosIgnorados.length > 0) {
    textoVendedor += montarBlocoBancosVendedor(\`⚠️ *Bancos sem condição útil*\`, bancosIgnorados, 'ignorado');
  }

  textoVendedor += \`📌 *Resumo técnico:*\\n\`;
  textoVendedor += \`Status geral: \${statusGeral.status_geral_descricao}\\n\`;
  textoVendedor += \`Aprovados/disponíveis: \${bancosAprovados.length}\\n\`;
  textoVendedor += \`Reprocessar: \${bancosReprocessar.length}\\n\`;
  textoVendedor += \`Reprovados: \${bancosReprovados.length}\\n\`;
  textoVendedor += \`Ignorados: \${bancosIgnorados.length}\\n\`;

  // ─────────────────────────────────────────────
  // Texto cliente
  // ─────────────────────────────────────────────

  let textoCliente = '';

  if (bancosAprovadosCliente.length > 0) {
    const saudacao = nomeClienteTexto ? \`Oi, \${nomeClienteTexto}!\` : \`Oi, tudo bem!\`;

    textoCliente += \`\${saudacao} Fizemos a simulação do financiamento para o veículo:\\n\\n\`;
    textoCliente += \`🚗 *\${veiculoNomeCompleto || 'Veículo selecionado'}*\\n\`;

    if (valorVeiculoCentavos !== null) textoCliente += \`💰 Valor do veículo: \${moedaCentavos(valorVeiculoCentavos)}\\n\`;
    if (valorEntradaCentavos !== null) textoCliente += \`💵 Entrada informada: \${moedaCentavos(valorEntradaCentavos)}\\n\`;

    textoCliente += \`\\nEncontramos as seguintes opções:\\n\\n\`;
    textoCliente += montarBlocoBancosCliente(bancosAprovadosCliente);
    textoCliente += \`Essas condições estão sujeitas à validação final do banco e confirmação dos dados.\\n\\n\`;
  } else {
    textoCliente = montarMensagemClienteReprovado({
      nomeCliente,
      veiculoNomeCompleto,
      valorVeiculoCentavos,
      valorEntradaCentavos
    });
  }

  saida.push({
    json: {
      texto_vendedor: textoVendedor.trim(),
      texto_cliente: textoCliente.trim(),

      status_geral: statusGeral.status_geral,
      status_geral_descricao: statusGeral.status_geral_descricao,

      aprovado: statusGeral.aprovado,
      pre_aprovado: statusGeral.pre_aprovado,
      possivel_aprovar: statusGeral.possivel_aprovar,
      reprocessar: statusGeral.reprocessar,
      reprovado: statusGeral.reprovado,

      tem_aprovado: statusGeral.tem_aprovado,
      tem_pre_aprovado: statusGeral.tem_pre_aprovado,
      tem_possivel_aprovar: statusGeral.tem_possivel_aprovar,
      tem_reprocessar: statusGeral.tem_reprocessar,
      tem_reprovado: statusGeral.tem_reprovado,

      resumo: {
        cliente: nomeCliente || null,
        telefone: telefoneCliente || null,
        cpf_cnpj: cpfCnpj ? formatarCpfCnpj(cpfCnpj) : null,
        veiculo: veiculoNomeCompleto || null,
        veiculo_marca: marcaVeiculo || null,
        veiculo_modelo: modeloVeiculo || null,
        veiculo_versao: versaoVeiculo || null,
        veiculo_ano: anoVeiculo || null,
        veiculo_identificador_estoque: json.identificador_estoque || (extratorConfirmado ? dadosExtrator.identificador_estoque : null) || null,
        veiculo_identificado_no_estoque: usarEstoque,
        veiculo_correspondencia_ambigua: !temDadosDiretos && correspondenciaNegada,
        placa: placaVeiculo || null,
        valor_veiculo_centavos: valorVeiculoCentavos !== null ? Number(valorVeiculoCentavos) : null,
        valor_entrada_informada_centavos: valorEntradaCentavos !== null ? Number(valorEntradaCentavos) : null,
        bancos_aprovados: bancosAprovados.length,
        bancos_reprocessar: bancosReprocessar.length,
        bancos_reprovados: bancosReprovados.length,
        bancos_ignorados: bancosIgnorados.length,
        total_bancos: statusGeral.total_bancos,
        total_bancos_com_parcelas_validas: statusGeral.total_bancos_com_parcelas_validas,
        status_geral: statusGeral.status_geral,
        status_geral_descricao: statusGeral.status_geral_descricao,
        aprovado: statusGeral.aprovado,
        pre_aprovado: statusGeral.pre_aprovado,
        possivel_aprovar: statusGeral.possivel_aprovar,
        reprocessar: statusGeral.reprocessar,
        reprovado: statusGeral.reprovado
      },

      bancos: todosBancos
    }
  });
}

return saida;`;

export function normalizeJsCode(code?: string | null): string {
  return String(code || '').replace(/\r\n/g, '\n').trim();
}

export function isDefaultJsSimulacaoCredere(code?: string | null): boolean {
  const norm = normalizeJsCode(code);
  if (!norm) return true;
  return norm === normalizeJsCode(DEFAULT_JS_SIMULACAO_CREDERE);
}
