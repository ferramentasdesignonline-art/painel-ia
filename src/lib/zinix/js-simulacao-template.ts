/**
 * src/lib/zinix/js-simulacao-template.ts
 *
 * Código JavaScript padrão (Code Node n8n) para formatação dos resultados
 * de simulação bancária Zinix. Salvo na coluna `js_simulacao_zinix`.
 */

export const DEFAULT_JS_SIMULACAO_ZINIX = `// Code node - Run Once for All Items
// Resultado da simulação Zinix → textos para vendedor e cliente (todos os bancos)

// ─────────────────────────────────────────────
// CONFIGURE AQUI
// ─────────────────────────────────────────────

// Nomes dos nodes de onde vêm os dados (ajuste se forem outros)
const NODE_INFORMACOES = 'normaliza_informacoes1'; // dados do cliente e do veículo
const NODE_VALOR = 'formata_valor';                // node que gera valor_venda_centavos
const NODE_VERSAO = 'resultado_versao';            // node com output.nome_versao

// Nome de exibição dos bancos (o que não estiver aqui aparece em maiúsculas)
const NOMES_BANCOS = {
  bv: 'Banco BV',
  c6: 'C6 Bank',
  pan: 'Banco Pan',
  santander: 'Santander',
  itau: 'Itaú',
  bradesco: 'Bradesco',
  safra: 'Safra',
  daycoval: 'Daycoval',
  omni: 'Omni',
  btg: 'BTG Pactual',
};

const STATUS_FINAIS = ['completed', 'partial', 'failed', 'expired'];

// ─────────────────────────────────────────────
// Helpers gerais
// ─────────────────────────────────────────────

function parseJsonSeguro(valor, fallback = null) {
  if (valor === null || valor === undefined || valor === '') return fallback;
  if (typeof valor === 'object') return valor;
  if (typeof valor === 'string') {
    try { return JSON.parse(valor); } catch (e) { return fallback; }
  }
  return fallback;
}

function lerNode(nome) {
  try { return $(nome).first().json || {}; } catch (e) { return {}; }
}

function texto(...valores) {
  for (const v of valores) {
    if (v !== null && v !== undefined && String(v).trim() !== '') return String(v).trim();
  }
  return null;
}

function numero(...valores) {
  for (const v of valores) {
    if (v !== null && v !== undefined && v !== '' && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}

function somenteNumeros(valor) {
  return valor === null || valor === undefined ? '' : String(valor).replace(/\\D/g, '');
}

function moeda(centavos) {
  if (centavos === null || centavos === undefined || centavos === '') return 'Não informado';
  const n = Number(centavos);
  if (Number.isNaN(n)) return 'Não informado';
  return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function taxa(valor) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return null;
  return Number(valor).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + '% a.m.';
}

function formatarCpfCnpj(valor) {
  const n = somenteNumeros(valor);
  if (n.length === 11) return n.replace(/(\\d{3})(\\d{3})(\\d{3})(\\d{2})/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/(\\d{2})(\\d{3})(\\d{3})(\\d{4})(\\d{2})/, '$1.$2.$3/$4-$5');
  return valor || 'Não informado';
}

function formatarTelefone(valor) {
  const n = somenteNumeros(valor);
  if (n.length === 13 && n.startsWith('55')) return n.replace(/^55(\\d{2})(\\d{5})(\\d{4})$/, '($1) $2-$3');
  if (n.length === 11) return n.replace(/^(\\d{2})(\\d{5})(\\d{4})$/, '($1) $2-$3');
  if (n.length === 10) return n.replace(/^(\\d{2})(\\d{4})(\\d{4})$/, '($1) $2-$3');
  return valor || 'Não informado';
}

function formatarDataBR(data) {
  if (!data) return 'Não informado';
  const m = String(data).match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  return m ? \`\${m[3]}/\${m[2]}/\${m[1]}\` : String(data);
}

function normalizarBooleano(valor) {
  if (valor === true) return true;
  if (valor === false) return false;
  const t = String(valor || '').trim().toLowerCase();
  if (['sim', 's', 'true', '1'].includes(t)) return true;
  if (['não', 'nao', 'n', 'false', '0'].includes(t)) return false;
  return null;
}

function formatarGenero(valor) {
  const mapa = { male: 'Masculino', female: 'Feminino', masculino: 'Masculino', feminino: 'Feminino' };
  return mapa[String(valor || '').toLowerCase()] || valor || null;
}

function nomeBanco(codigo) {
  return NOMES_BANCOS[String(codigo || '').toLowerCase()]
    || String(codigo || 'Banco não informado').toUpperCase();
}

function removerPrefixoRepetido(valor, prefixo) {
  const t = String(valor || '').trim();
  const p = String(prefixo || '').trim();
  if (!p) return t;
  return t.toLowerCase().startsWith(p.toLowerCase() + ' ') ? t.slice(p.length).trim() : t;
}

// ─────────────────────────────────────────────
// Status
// ─────────────────────────────────────────────

const DESCRICOES = {
  aprovado: 'Com oferta',
  reprocessar: 'Precisa de ajuste',
  reprovado: 'Sem oferta',
  sem_retorno: 'Sem retorno',
};

// Texto amigável para o cliente quando o banco não ofereceu
const MENSAGEM_CLIENTE_SEM_OFERTA = {
  reprovado: '❌ Sem oferta para esta condição no momento.',
  reprocessar: '🔁 Precisa de um ajuste nos dados. Nosso vendedor vai verificar.',
  sem_retorno: '⏳ Ainda sem retorno do banco.',
};

const PRIORIDADE = { aprovado: 1, reprocessar: 2, reprovado: 3, sem_retorno: 4 };

function descricaoStatus(status) {
  return DESCRICOES[status] || status || 'Sem retorno';
}

function classificarBanco(result, condicoes) {
  if (condicoes.length > 0) return 'aprovado';

  const st = String(result.status || '').toLowerCase();
  const issues = Array.isArray(result.issues) ? result.issues : [];

  if (['queued', 'processing', 'pending'].includes(st)) return 'sem_retorno';
  if (st === 'failed' || issues.some(i => String(i.status).toLowerCase() === 'failed')) return 'reprocessar';
  if (st === 'rejected' || issues.some(i => String(i.status).toLowerCase() === 'rejected')) return 'reprovado';
  return 'sem_retorno';
}

// ─────────────────────────────────────────────
// Montagem dos bancos
// ─────────────────────────────────────────────

function montarBanco(result, valorEntradaInformada) {
  const codigo = String(result.bank || 'sem_codigo').toLowerCase();

  const condicoes = (Array.isArray(result.conditions) ? result.conditions : [])
    .map(c => {
      const fd = c.financial_details || {};
      return {
        condition_id: c.condition_id ?? null,
        parcelas: numero(c.installments),
        valor_parcela_centavos: numero(c.installment_value_cents),
        entrada_centavos: numero(c.down_payment_cents),
        valor_financiado_centavos: numero(c.financed_amount_cents),
        taxa_mensal: numero(c.monthly_rate),
        taxa_estimada: c.monthly_rate_estimated === true,
        juros_anual: numero(fd.interest_annually),
        cet_mensal: numero(fd.cet_monthly),
        cet_anual: numero(fd.cet_annually),
        retorno_percentual: numero(fd.credit_condition_return_percentage),
        seguro_prestamista: fd.include_financial_protection_insurance ?? null,
      };
    })
    .filter(c => c.parcelas && c.valor_parcela_centavos > 0);

  // Agrupa por valor de entrada (o banco pode devolver uma entrada alternativa)
  const mapa = {};
  for (const c of condicoes) {
    const chave = String(c.entrada_centavos ?? 'sem_entrada');
    if (!mapa[chave]) {
      mapa[chave] = {
        entrada_centavos: c.entrada_centavos,
        valor_financiado_centavos: c.valor_financiado_centavos,
        entrada_informada: valorEntradaInformada !== null && c.entrada_centavos === valorEntradaInformada,
        parcelas: [],
      };
    }
    mapa[chave].parcelas.push(c);
  }

  const grupos = Object.values(mapa)
    .map(g => ({ ...g, parcelas: g.parcelas.sort((a, b) => a.parcelas - b.parcelas) }))
    .sort((a, b) => {
      if (a.entrada_informada !== b.entrada_informada) return a.entrada_informada ? -1 : 1;
      return (b.entrada_centavos || 0) - (a.entrada_centavos || 0);
    });

  const issues = (Array.isArray(result.issues) ? result.issues : []).map(i => ({
    codigo: i.code || null,
    mensagem: i.message || null,
    status: i.status || null,
    parcelas: numero(i.installments),
    entrada_centavos: numero(i.down_payment_cents),
  }));

  const status = classificarBanco(result, condicoes);

  return {
    banco: nomeBanco(codigo),
    codigo,
    status_zinix: result.status || null,
    status,
    status_descricao: descricaoStatus(status),
    total_ofertas: condicoes.length,
    grupos,
    condicoes,
    issues,
    motivos: [...new Set(issues.map(i => i.mensagem).filter(Boolean))],
    codigos_motivo: [...new Set(issues.map(i => i.codigo).filter(Boolean))],
  };
}

// ─────────────────────────────────────────────
// Status geral para CRM / banco de dados
// ─────────────────────────────────────────────

function montarStatusGeral(bancos, statusSimulacao) {
  const finalizada = STATUS_FINAIS.includes(statusSimulacao);
  const tem = s => bancos.some(b => b.status === s);

  let statusGeral = 'sem_retorno';
  if (tem('aprovado')) statusGeral = 'aprovado';
  else if (!finalizada) statusGeral = 'sem_retorno';
  else if (statusSimulacao === 'failed' || tem('reprocessar')) statusGeral = 'reprocessar';
  else if (tem('reprovado') || bancos.length > 0) statusGeral = 'reprovado';

  return {
    status_geral: statusGeral,
    status_geral_descricao: descricaoStatus(statusGeral),
    simulacao_finalizada: finalizada,
    aprovado: statusGeral === 'aprovado',
    reprocessar: statusGeral === 'reprocessar',
    reprovado: statusGeral === 'reprovado',
    sem_retorno: statusGeral === 'sem_retorno',
    tem_aprovado: tem('aprovado'),
    tem_reprocessar: tem('reprocessar'),
    tem_reprovado: tem('reprovado'),
    total_bancos: bancos.length,
    total_bancos_com_oferta: bancos.filter(b => b.status === 'aprovado').length,
  };
}

// ─────────────────────────────────────────────
// Montagem dos textos
// ─────────────────────────────────────────────

// Bloco de um banco COM oferta
// detalhado = true → vendedor (taxa, CET, seguro) | false → cliente (só parcelas)
function montarBlocoOfertas(banco, detalhado) {
  let t = \`🏦 *\${banco.banco}*\\n\`;

  for (const g of banco.grupos) {
    t += \`💰 Entrada: \${moeda(g.entrada_centavos)}\`;
    if (!g.entrada_informada) {
      t += detalhado ? \` _(alternativa do banco)_\` : \` _(outra opção de entrada)_\`;
    }
    t += \`\\n📊 Financiado: \${moeda(g.valor_financiado_centavos)}\\n\`;

    for (const p of g.parcelas) {
      t += \`✅ *\${p.parcelas}x de \${moeda(p.valor_parcela_centavos)}*\`;
      if (detalhado) {
        const tx = taxa(p.taxa_mensal);
        if (tx) t += \` — \${tx}\${p.taxa_estimada ? ' (estimada)' : ''}\`;
        if (p.cet_mensal !== null) t += \` — CET \${taxa(p.cet_mensal)}\`;
      }
      t += \`\\n\`;
    }
    t += \`\\n\`;
  }

  if (detalhado && banco.condicoes.some(c => c.seguro_prestamista === true)) {
    t += \`🛡️ Ofertas com seguro prestamista incluso\\n\\n\`;
  }

  return t;
}

// Bloco de um banco SEM oferta
function montarBlocoSemOferta(banco, detalhado) {
  if (!detalhado) {
    return \`🏦 *\${banco.banco}*\\n\${MENSAGEM_CLIENTE_SEM_OFERTA[banco.status] || MENSAGEM_CLIENTE_SEM_OFERTA.reprovado}\\n\\n\`;
  }

  let t = \`🏦 *\${banco.banco}* — \${banco.status_descricao}\\n\`;
  for (const m of banco.motivos) t += \`• \${m}\\n\`;
  if (banco.codigos_motivo.length) t += \`Código: \${banco.codigos_motivo.join(', ')}\\n\`;
  return t + \`\\n\`;
}

// Lista TODOS os bancos: primeiro os com oferta, depois os demais
function montarListaBancos(bancos, detalhado) {
  let t = '';
  for (const b of bancos) {
    t += b.status === 'aprovado' ? montarBlocoOfertas(b, detalhado) : montarBlocoSemOferta(b, detalhado);
  }
  return t;
}

// ─────────────────────────────────────────────
// Execução principal
// ─────────────────────────────────────────────

const saida = [];

for (const item of $input.all()) {
  const json = item.json || {};

  // Resposta do GET /simulations/{id}
  const simulacao = json.results ? json : (parseJsonSeguro(json.simulacao, null) || {});
  const statusSimulacao = String(simulacao.status || '').toLowerCase();
  const progresso = simulacao.progress || {};

  // Dados do cliente e do veículo
  const informacoes = { ...lerNode(NODE_INFORMACOES), ...parseJsonSeguro(json.informacoes, {}) };
  const valorNode = lerNode(NODE_VALOR);
  const versaoNode = lerNode(NODE_VERSAO);
  const versaoOutput = parseJsonSeguro(versaoNode.output, {}) || {};

  const vendedor = texto(json.vendedor, informacoes.vendedor);
  const nomeCliente = texto(informacoes.nome_cliente, informacoes.nome, json.nome_cliente);
  const telefoneCliente = texto(informacoes.telefone_cliente, informacoes.telefone);
  const cpfCnpj = texto(informacoes.cpf_cnpj, informacoes.cpf);
  const email = texto(informacoes.email);
  const dataNascimento = texto(informacoes.data_nascimento);
  const genero = formatarGenero(texto(informacoes.genero));
  const possuiCnh = normalizarBooleano(informacoes.possui_cnh);

  // valor_entrada já sai em centavos do normaliza_informacoes1
  const valorEntradaCentavos = numero(informacoes.valor_entrada);

  // Veículo
  const marcaVeiculo = texto(informacoes.veiculo_marca, informacoes.marca);
  const modeloVeiculo = texto(informacoes.veiculo_modelo, informacoes.modelo);
  const versaoVeiculo = texto(versaoOutput.nome_versao, informacoes.veiculo_versao);
  const anoFab = numero(informacoes.ano_fabricacao);
  const anoMod = numero(informacoes.ano_modelo);
  const anoVeiculo = anoFab && anoMod
    ? (anoFab === anoMod ? String(anoFab) : \`\${anoFab}/\${anoMod}\`)
    : texto(informacoes.veiculo_ano);
  const placaVeiculo = texto(informacoes.placa_veiculo, informacoes.placa);

  const modeloLimpo = removerPrefixoRepetido(modeloVeiculo, marcaVeiculo);
  let versaoLimpa = removerPrefixoRepetido(versaoVeiculo, marcaVeiculo);
  versaoLimpa = removerPrefixoRepetido(versaoLimpa, modeloLimpo);
  const veiculoNomeCompleto = [marcaVeiculo, modeloLimpo, versaoLimpa, anoVeiculo]
    .map(v => String(v || '').trim()).filter(Boolean).join(' ').toUpperCase();

  // Todos os bancos consultados (sem filtro), ordenados: com oferta primeiro
  const todosBancos = (Array.isArray(simulacao.results) ? simulacao.results : [])
    .map(r => montarBanco(r, valorEntradaCentavos))
    .sort((a, b) => {
      const pa = PRIORIDADE[a.status] || 99;
      const pb = PRIORIDADE[b.status] || 99;
      return pa !== pb ? pa - pb : a.banco.localeCompare(b.banco);
    });

  // Valor do veículo: node de valor > informações > entrada + financiado da primeira oferta
  const primeiraOferta = todosBancos.flatMap(b => b.condicoes)[0];
  const valorVeiculoCentavos = numero(
    valorNode.valor_venda_centavos,
    informacoes.valor_venda_centavos,
    primeiraOferta ? primeiraOferta.entrada_centavos + primeiraOferta.valor_financiado_centavos : null
  );

  const bancosComOferta = todosBancos.filter(b => b.status === 'aprovado');
  const bancosReprocessar = todosBancos.filter(b => b.status === 'reprocessar');
  const bancosReprovados = todosBancos.filter(b => b.status === 'reprovado');
  const bancosSemRetorno = todosBancos.filter(b => b.status === 'sem_retorno');

  const statusGeral = montarStatusGeral(todosBancos, statusSimulacao);

  const bancosPendentes = Math.max(
    0,
    numero(progresso.pending_banks) ?? ((numero(progresso.expected_banks) || 0) - todosBancos.length)
  );

  // ─────────────────────────────────────────────
  // Texto vendedor
  // ─────────────────────────────────────────────

  let textoVendedor = \`*Resumo da simulação*\\n\\n\`;
  if (vendedor) textoVendedor += \`🧑💼 *Vendedor:* \${vendedor}\\n\`;
  textoVendedor += \`👤 *Cliente:* \${nomeCliente || 'Não informado'}\\n\`;
  textoVendedor += \`📞 *Telefone:* \${formatarTelefone(telefoneCliente)}\\n\`;
  textoVendedor += \`📄 *CPF/CNPJ:* \${formatarCpfCnpj(cpfCnpj)}\\n\`;
  if (email) textoVendedor += \`✉️ *E-mail:* \${email}\\n\`;
  if (dataNascimento) textoVendedor += \`🎂 *Nascimento:* \${formatarDataBR(dataNascimento)}\\n\`;
  if (genero) textoVendedor += \`⚧ *Gênero:* \${genero}\\n\`;
  if (possuiCnh !== null) textoVendedor += \`🪪 *Possui CNH:* \${possuiCnh ? 'Sim' : 'Não'}\\n\`;

  textoVendedor += \`\\n🚗 *Veículo:* \${veiculoNomeCompleto || 'Não informado'}\\n\`;
  if (placaVeiculo) textoVendedor += \`🔖 *Placa:* \${placaVeiculo}\\n\`;
  if (valorVeiculoCentavos !== null) textoVendedor += \`💰 *Valor do veículo:* \${moeda(valorVeiculoCentavos)}\\n\`;
  if (valorEntradaCentavos !== null) textoVendedor += \`💵 *Entrada informada:* \${moeda(valorEntradaCentavos)}\\n\`;
  textoVendedor += \`\\n\`;

  if (!statusGeral.simulacao_finalizada || bancosPendentes > 0) {
    textoVendedor += \`⏳ *Simulação ainda em processamento* (\${progresso.finished_banks ?? '?'} de \${progresso.expected_banks ?? '?'} bancos)\\n\\n\`;
  }

  textoVendedor += \`🏦 *Bancos consultados (\${todosBancos.length})*\\n\\n\`;
  textoVendedor += todosBancos.length > 0
    ? montarListaBancos(todosBancos, true)
    : \`Nenhum banco retornou resultado.\\n\\n\`;

  textoVendedor += \`📌 *Resumo técnico:*\\n\`;
  textoVendedor += \`Status geral: \${statusGeral.status_geral_descricao}\\n\`;
  textoVendedor += \`Com oferta: \${bancosComOferta.length}\\n\`;
  textoVendedor += \`Precisa de ajuste: \${bancosReprocessar.length}\\n\`;
  textoVendedor += \`Sem oferta: \${bancosReprovados.length}\\n\`;
  textoVendedor += \`Sem retorno: \${bancosSemRetorno.length}\\n\`;
  if (simulacao.id) textoVendedor += \`ID simulação: \${simulacao.id}\\n\`;

  // ─────────────────────────────────────────────
  // Texto cliente
  // ─────────────────────────────────────────────

  const saudacao = nomeCliente ? \`Olá, \${nomeCliente}! Tudo bem? 😊\` : \`Olá! Tudo bem? 😊\`;

  let textoCliente = \`\${saudacao}\\n\\n\`;
  textoCliente += statusGeral.simulacao_finalizada
    ? \`Sua simulação de financiamento foi realizada! ✅\\n\\n\`
    : \`Sua simulação de financiamento está sendo processada pelos bancos. ⏳\\n\\n\`;

  textoCliente += \`🚗 *\${veiculoNomeCompleto || 'Veículo selecionado'}*\\n\`;
  if (valorVeiculoCentavos !== null) textoCliente += \`💰 Valor do veículo: \${moeda(valorVeiculoCentavos)}\\n\`;
  if (valorEntradaCentavos !== null) textoCliente += \`💵 Entrada informada: \${moeda(valorEntradaCentavos)}\\n\`;
  textoCliente += \`\\n\`;

  if (todosBancos.length > 0) {
    textoCliente += \`Confira o resultado em cada banco consultado:\\n\\n\`;
    textoCliente += montarListaBancos(todosBancos, false);
  }

  if (bancosComOferta.length > 0) {
    textoCliente += \`_Condições sujeitas à análise de crédito e confirmação do banco._\\n\\n\`;
    textoCliente += \`Em breve um de nossos vendedores entrará em contato com você para dar sequência. 🚀\`;
  } else if (statusGeral.status_geral === 'sem_retorno') {
    textoCliente += \`Assim que os bancos responderem, um de nossos vendedores entra em contato com você.\`;
  } else {
    textoCliente += \`No momento, não encontramos uma condição aprovada automaticamente, mas isso não significa que você precise desistir. Em breve um de nossos vendedores entrará em contato para analisar outras formas de aprovação.\`;
  }

  saida.push({
    json: {
      texto_vendedor: textoVendedor.trim(),
      texto_cliente: textoCliente.trim(),

      simulacao_id: simulacao.id || null,
      simulacao_status: statusSimulacao || null,
      simulacao_finalizada: statusGeral.simulacao_finalizada,

      status_geral: statusGeral.status_geral,
      status_geral_descricao: statusGeral.status_geral_descricao,
      aprovado: statusGeral.aprovado,
      reprocessar: statusGeral.reprocessar,
      reprovado: statusGeral.reprovado,
      sem_retorno: statusGeral.sem_retorno,
      tem_aprovado: statusGeral.tem_aprovado,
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
        veiculo_id_estoque: texto(informacoes.id_veiculo),
        placa: placaVeiculo || null,
        valor_veiculo_centavos: valorVeiculoCentavos,
        valor_entrada_informada_centavos: valorEntradaCentavos,
        bancos_com_oferta: bancosComOferta.length,
        bancos_reprocessar: bancosReprocessar.length,
        bancos_reprovados: bancosReprovados.length,
        bancos_sem_retorno: bancosSemRetorno.length,
        total_bancos: statusGeral.total_bancos,
        status_geral: statusGeral.status_geral,
        status_geral_descricao: statusGeral.status_geral_descricao,
      },

      bancos: todosBancos,
    },
  });
}

return saida;`

export function isDefaultJsSimulacaoZinix(code?: string | null): boolean {
  if (!code || !code.trim()) return true
  return code.trim().replace(/\r\n/g, "\n") === DEFAULT_JS_SIMULACAO_ZINIX.trim().replace(/\r\n/g, "\n")
}
