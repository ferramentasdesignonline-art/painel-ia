export type SimulacaoRespostaClienteModo =
  | "bancos_aprovados"
  | "vendedor_contato"
  | "aprovada_todas"

const JS_BASE_SIMPLES = (modoCliente: "vendedor_contato" | "aprovada_todas") => {
  const blocoCliente =
    modoCliente === "aprovada_todas"
      ? `  // ───────────── MENSAGEM DO CLIENTE ─────────────
  let tc = nomeCliente ? \`Olá, \${nomeCliente}! Tudo bem? 😊\\n\\n\` : 'Olá! Tudo bem? 😊\\n\\n';
  tc += 'Sua simulação de financiamento foi realizada e temos ótimas notícias! 🎉✅\\n\\n';

  tc += \`🚗 *\${veiculoCliente || 'Veículo selecionado'}*\\n\`;
  if (valorVeiculo !== null) tc += \`💰 Valor do veículo: \${moeda(valorVeiculo)}\\n\`;
  if (entrada !== null) tc += \`💵 Entrada informada: \${moeda(entrada)}\\n\`;
  tc += '\\nEm breve um de nossos vendedores entra em contato com você para apresentar as condições aprovadas! 🚀';`
      : `  // ───────────── MENSAGEM DO CLIENTE ─────────────
  let tc = nomeCliente ? \`Olá, \${nomeCliente}! Tudo bem? 😊\\n\\n\` : 'Olá! Tudo bem? 😊\\n\\n';
  tc += finalizada
    ? 'Sua simulação de financiamento foi realizada! ✅\\n\\n'
    : 'Sua simulação de financiamento está em andamento. ⏳\\n\\n';

  tc += \`🚗 *\${veiculoCliente || 'Veículo selecionado'}*\\n\`;
  if (valorVeiculo !== null) tc += \`💰 Valor do veículo: \${moeda(valorVeiculo)}\\n\`;
  if (entrada !== null) tc += \`💵 Entrada informada: \${moeda(entrada)}\\n\`;
  tc += '\\nEm breve um de nossos vendedores entra em contato com você para apresentar as opções e tirar suas dúvidas. 😊';`

  return `// Code node - Run Once for All Items
// Simulação → mensagem do vendedor e mensagem do cliente

// ───────────── CONFIGURE AQUI ─────────────
const NODE_INFORMACOES = 'normaliza_informacoes1';
const NODE_VALOR = 'formata_valor';
const NODE_VERSAO = 'resultado_versao';

const NOMES_BANCOS = {
  bv: 'Banco BV', c6: 'C6 Bank', pan: 'Banco Pan', santander: 'Santander',
  itau: 'Itaú', bradesco: 'Bradesco', safra: 'Safra', daycoval: 'Daycoval',
  omni: 'Omni', btg: 'BTG Pactual',
};

const STATUS_FINAIS = ['completed', 'partial', 'failed', 'expired'];
const PRIORIDADE = { aprovado: 1, reprocessar: 2, reprovado: 3, sem_retorno: 4 };
const DESCRICOES = {
  aprovado: 'Com oferta',
  reprocessar: 'Precisa de ajuste',
  reprovado: 'Sem oferta',
  sem_retorno: 'Sem retorno',
};

// ───────────── HELPERS ─────────────
const lista = v => (Array.isArray(v) ? v : []);
const minusculo = v => String(v || '').trim().toLowerCase();
const digitos = v => String(v ?? '').replace(/\\D/g, '');
const unicos = arr => arr.filter((v, i, a) => v !== null && v !== '' && a.indexOf(v) === i);

function parseJson(valor, fallback) {
  if (valor === null || valor === undefined || valor === '') return fallback;
  if (typeof valor === 'object') return valor;
  try { return JSON.parse(valor) || fallback; } catch (e) { return fallback; }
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

function moeda(centavos) {
  const n = numero(centavos);
  if (n === null) return 'Não informado';
  return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarCpfCnpj(valor) {
  const n = digitos(valor);
  if (n.length === 11) return n.replace(/(\\d{3})(\\d{3})(\\d{3})(\\d{2})/, '$1.$2.$3-$4');
  if (n.length === 14) return n.replace(/(\\d{2})(\\d{3})(\\d{3})(\\d{4})(\\d{2})/, '$1.$2.$3/$4-$5');
  return valor || 'Não informado';
}

function formatarTelefone(valor) {
  let n = digitos(valor);
  if (n.startsWith('55') && n.length >= 12) n = n.slice(2);
  if (n.length === 11) return n.replace(/(\\d{2})(\\d{5})(\\d{4})/, '($1) $2-$3');
  if (n.length === 10) return n.replace(/(\\d{2})(\\d{4})(\\d{4})/, '($1) $2-$3');
  return valor || 'Não informado';
}

function formatarData(valor) {
  const m = String(valor || '').match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  return m ? \`\${m[3]}/\${m[2]}/\${m[1]}\` : String(valor || 'Não informado');
}

function booleano(valor) {
  const t = minusculo(valor === false ? 'false' : valor);
  if (['sim', 's', 'true', '1'].includes(t)) return true;
  if (['não', 'nao', 'n', 'false', '0'].includes(t)) return false;
  return null;
}

function formatarGenero(valor) {
  const mapa = { male: 'Masculino', female: 'Feminino', masculino: 'Masculino', feminino: 'Feminino' };
  return mapa[minusculo(valor)] || valor || null;
}

function semPrefixo(valor, prefixo) {
  const t = String(valor || '').trim();
  const p = String(prefixo || '').trim();
  return p && t.toLowerCase().startsWith(p.toLowerCase() + ' ') ? t.slice(p.length).trim() : t;
}

// ───────────── BANCOS ─────────────
function classificarBanco(result, temOferta) {
  if (temOferta) return 'aprovado';
  const st = minusculo(result.status);
  const algum = s => st === s || lista(result.issues).some(i => minusculo(i.status) === s);

  if (['queued', 'processing', 'pending', 'unavailable'].includes(st)) return 'sem_retorno';
  if (algum('failed')) return 'reprocessar';
  if (algum('rejected')) return 'reprovado';
  return 'sem_retorno';
}

function montarBanco(result, entradaInformada) {
  const codigo = minusculo(result.bank) || 'sem_codigo';

  const condicoes = lista(result.conditions).map(c => {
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
  }).filter(c => c.parcelas && c.valor_parcela_centavos > 0);

  const mapa = {};
  for (const c of condicoes) {
    const chave = String(c.entrada_centavos);
    if (!mapa[chave]) {
      mapa[chave] = {
        entrada_centavos: c.entrada_centavos,
        valor_financiado_centavos: c.valor_financiado_centavos,
        entrada_informada: entradaInformada !== null && c.entrada_centavos === entradaInformada,
        alternativa: entradaInformada !== null && c.entrada_centavos !== entradaInformada,
        parcelas: [],
      };
    }
    mapa[chave].parcelas.push(c);
  }

  const grupos = Object.values(mapa);
  grupos.forEach(g => g.parcelas.sort((a, b) => a.parcelas - b.parcelas));
  grupos.sort((a, b) =>
    Number(b.entrada_informada) - Number(a.entrada_informada)
    || (b.entrada_centavos || 0) - (a.entrada_centavos || 0));

  const issues = lista(result.issues).map(i => ({
    codigo: i.code || null,
    mensagem: i.message || null,
    status: minusculo(i.status) || null,
    parcelas: numero(i.installments),
    entrada_centavos: numero(i.down_payment_cents),
  }));

  const prazos = st => unicos(issues.filter(i => i.status === st).map(i => i.parcelas))
    .sort((a, b) => a - b);

  const status = classificarBanco(result, condicoes.length > 0);

  return {
    banco: NOMES_BANCOS[codigo] || codigo.toUpperCase(),
    codigo,
    status_zinix: result.status || null,
    status,
    status_descricao: DESCRICOES[status],
    total_ofertas: condicoes.length,
    grupos,
    condicoes,
    issues,
    prazos_sem_oferta: prazos('rejected'),
    prazos_sem_resposta: prazos('unavailable'),
    motivos: unicos(issues.map(i => i.mensagem)),
    codigos_motivo: unicos(issues.map(i => i.codigo)),
  };
}

function definirStatusGeral(bancos, statusSimulacao, finalizada) {
  const tem = s => bancos.some(b => b.status === s);
  if (tem('aprovado')) return 'aprovado';
  if (!finalizada) return 'sem_retorno';
  if (statusSimulacao === 'failed' || tem('reprocessar')) return 'reprocessar';
  if (tem('sem_retorno') || bancos.length === 0) return 'sem_retorno';
  return 'reprovado';
}

// ───────────── BLOCOS DE TEXTO ─────────────
function blocoOfertas(banco, paraVendedor) {
  let t = \`🏦 *\${banco.banco}*\\n\`;

  for (const g of banco.grupos) {
    t += \`💰 Entrada: \${moeda(g.entrada_centavos)}\`;
    if (g.alternativa) t += paraVendedor ? ' _(alternativa do banco)_' : ' _(outra opção de entrada)_';
    t += \`\\n📊 Financiado: \${moeda(g.valor_financiado_centavos)}\\n\`;

    for (const p of g.parcelas) {
      t += \`✅ *\${p.parcelas}x de \${moeda(p.valor_parcela_centavos)}*\\n\`;
    }
    t += '\\n';
  }

  if (paraVendedor && banco.prazos_sem_oferta.length) {
    t += \`🚫 Prazos sem oferta: \${banco.prazos_sem_oferta.map(p => p + 'x').join(', ')}\\n\`;
  }
  if (paraVendedor && banco.prazos_sem_resposta.length) {
    t += \`⏳ Prazos sem resposta: \${banco.prazos_sem_resposta.map(p => p + 'x').join(', ')}\\n\`;
  }
  return t.trim() + '\\n\\n';
}

function blocoSemOferta(banco) {
  let t = \`🏦 *\${banco.banco}*: \${banco.status_descricao}\\n\`;
  for (const m of banco.motivos) t += \`• \${m}\\n\`;
  return t + '\\n';
}

// ───────────── EXECUÇÃO ─────────────
const saida = [];

for (const item of $input.all()) {
  const json = item.json || {};
  const simulacao = json.results ? json : parseJson(json.simulacao, {});
  const statusSimulacao = minusculo(simulacao.status);
  const finalizada = STATUS_FINAIS.includes(statusSimulacao);
  const progresso = simulacao.progress || {};

  const info = { ...lerNode(NODE_INFORMACOES), ...parseJson(json.informacoes, {}) };
  const valorNode = lerNode(NODE_VALOR);
  const versaoOutput = parseJson(lerNode(NODE_VERSAO).output, {});

  const vendedor = texto(json.vendedor, info.vendedor);
  const nomeCliente = texto(info.nome_cliente, info.nome, json.nome_cliente);
  const telefone = texto(info.telefone_cliente, info.telefone);
  const cpfCnpj = texto(info.cpf_cnpj, info.cpf);
  const email = texto(info.email);
  const nascimento = texto(info.data_nascimento);
  const genero = formatarGenero(texto(info.genero));
  const possuiCnh = booleano(info.possui_cnh);
  const entrada = numero(info.valor_entrada);

  const marca = texto(info.veiculo_marca, info.marca);
  const modelo = texto(info.veiculo_modelo, info.modelo);
  const versao = texto(versaoOutput.nome_versao, info.veiculo_versao);
  const versaoAssumida = versaoOutput.situacao === 'assumido';
  const anoFab = numero(info.ano_fabricacao);
  const anoMod = numero(info.ano_modelo);
  const ano = anoFab && anoMod
    ? (anoFab === anoMod ? String(anoFab) : \`\${anoFab}/\${anoMod}\`)
    : texto(info.veiculo_ano);
  const placa = texto(info.placa_veiculo, info.placa);

  const modeloLimpo = semPrefixo(modelo, marca);
  const versaoLimpa = semPrefixo(semPrefixo(versao, marca), modeloLimpo);
  const juntar = partes => partes.filter(Boolean).join(' ').toUpperCase();
  const veiculo = juntar([marca, modeloLimpo, versaoLimpa, ano]);
  const veiculoCliente = versaoAssumida ? juntar([marca, modeloLimpo, ano]) : veiculo;

  const bancos = lista(simulacao.results)
    .map(r => montarBanco(r, entrada))
    .sort((a, b) => PRIORIDADE[a.status] - PRIORIDADE[b.status] || a.banco.localeCompare(b.banco));

  const porStatus = s => bancos.filter(b => b.status === s);
  const comOferta = porStatus('aprovado');
  const reprocessar = porStatus('reprocessar');
  const semOferta = porStatus('reprovado');
  const semRetorno = porStatus('sem_retorno');
  const reconsultar = finalizada ? semRetorno : [];

  const statusGeral = definirStatusGeral(bancos, statusSimulacao, finalizada);

  const primeira = bancos.flatMap(b => b.condicoes)[0];
  const valorVeiculo = numero(
    valorNode.valor_venda_centavos,
    info.valor_venda_centavos,
    primeira ? primeira.entrada_centavos + primeira.valor_financiado_centavos : null
  );

  // ───────────── MENSAGEM DO VENDEDOR ─────────────
  let tv = '*Resumo da simulação*\\n\\n';
  if (vendedor) tv += \`🧑💼 *Vendedor:* \${vendedor}\\n\`;
  tv += \`👤 *Cliente:* \${nomeCliente || 'Não informado'}\\n\`;
  tv += \`📞 *Telefone:* \${formatarTelefone(telefone)}\\n\`;
  tv += \`📄 *CPF/CNPJ:* \${formatarCpfCnpj(cpfCnpj)}\\n\`;
  if (email) tv += \`✉️ *E-mail:* \${email}\\n\`;
  if (nascimento) tv += \`🎂 *Nascimento:* \${formatarData(nascimento)}\\n\`;
  if (genero) tv += \`⚧ *Gênero:* \${genero}\\n\`;
  if (possuiCnh !== null) tv += \`🪪 *Possui CNH:* \${possuiCnh ? 'Sim' : 'Não'}\\n\`;

  tv += \`\\n🚗 *Veículo:* \${veiculo || 'Não informado'}\\n\`;
  if (versaoAssumida) tv += '⚠️ _Versão escolhida por padrão, confirme com o cliente_\\n';
  if (placa) tv += \`🔖 *Placa:* \${placa}\\n\`;
  if (valorVeiculo !== null) tv += \`💰 *Valor do veículo:* \${moeda(valorVeiculo)}\\n\`;
  if (entrada !== null) tv += \`💵 *Entrada informada:* \${moeda(entrada)}\\n\`;
  tv += '\\n';

  if (!finalizada) {
    tv += \`⏳ *Simulação em processamento* (\${progresso.finished_banks ?? '?'} de \${progresso.expected_banks ?? '?'} bancos)\\n\\n\`;
  }

  tv += \`🏦 *Bancos consultados (\${bancos.length})*\\n\\n\`;
  tv += bancos.length
    ? bancos.map(b => (b.status === 'aprovado' ? blocoOfertas(b, true) : blocoSemOferta(b))).join('')
    : 'Nenhum banco retornou resultado.';

${blocoCliente}

  // ───────────── SAÍDA ─────────────
  saida.push({
    json: {
      texto_vendedor: tv.trim(),
      texto_cliente: tc.trim(),

      simulacao_id: simulacao.id || null,
      simulacao_status: statusSimulacao || null,
      simulacao_finalizada: finalizada,

      status_geral: statusGeral,
      status_geral_descricao: DESCRICOES[statusGeral],
      aprovado: statusGeral === 'aprovado',
      reprocessar: statusGeral === 'reprocessar',
      reprovado: statusGeral === 'reprovado',
      sem_retorno: statusGeral === 'sem_retorno',
      tem_aprovado: comOferta.length > 0,
      tem_reprocessar: reprocessar.length > 0,
      tem_reprovado: semOferta.length > 0,
      tem_sem_retorno: semRetorno.length > 0,
      bancos_reconsultar: reconsultar.map(b => b.codigo),

      resumo: {
        cliente: nomeCliente,
        telefone,
        cpf_cnpj: cpfCnpj ? formatarCpfCnpj(cpfCnpj) : null,
        veiculo: veiculo || null,
        veiculo_marca: marca,
        veiculo_modelo: modelo,
        veiculo_versao: versao,
        veiculo_versao_assumida: versaoAssumida,
        veiculo_ano: ano,
        veiculo_id_estoque: texto(info.id_veiculo),
        placa,
        valor_veiculo_centavos: valorVeiculo,
        valor_entrada_informada_centavos: entrada,
        bancos_com_oferta: comOferta.length,
        bancos_reprocessar: reprocessar.length,
        bancos_reprovados: semOferta.length,
        bancos_sem_retorno: semRetorno.length,
        total_bancos: bancos.length,
        status_geral: statusGeral,
        status_geral_descricao: DESCRICOES[statusGeral],
      },

      bancos,
    },
  });
}

return saida;`
}

const JS_BANCOS_APROVADOS = `// Code node - Run Once for All Items
// Resultado da simulação → textos para vendedor e cliente (todos os bancos)

const NODE_INFORMACOES = 'normaliza_informacoes1';
const NODE_VALOR = 'formata_valor';
const NODE_VERSAO = 'resultado_versao';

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

const DESCRICOES = {
  aprovado: 'Com oferta',
  reprocessar: 'Precisa de ajuste',
  reprovado: 'Sem oferta',
  sem_retorno: 'Sem retorno',
};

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

function montarBlocoSemOferta(banco, detalhado) {
  if (!detalhado) {
    return \`🏦 *\${banco.banco}*\\n\${MENSAGEM_CLIENTE_SEM_OFERTA[banco.status] || MENSAGEM_CLIENTE_SEM_OFERTA.reprovado}\\n\\n\`;
  }

  let t = \`🏦 *\${banco.banco}* — \${banco.status_descricao}\\n\`;
  for (const m of banco.motivos) t += \`• \${m}\\n\`;
  if (banco.codigos_motivo.length) t += \`Código: \${banco.codigos_motivo.join(', ')}\\n\`;
  return t + \`\\n\`;
}

function montarListaBancos(bancos, detalhado) {
  let t = '';
  for (const b of bancos) {
    t += b.status === 'aprovado' ? montarBlocoOfertas(b, detalhado) : montarBlocoSemOferta(b, detalhado);
  }
  return t;
}

const saida = [];

for (const item of $input.all()) {
  const json = item.json || {};
  const simulacao = json.results ? json : (parseJsonSeguro(json.simulacao, null) || {});
  const statusSimulacao = String(simulacao.status || '').toLowerCase();
  const progresso = simulacao.progress || {};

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
  const valorEntradaCentavos = numero(informacoes.valor_entrada);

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

  const todosBancos = (Array.isArray(simulacao.results) ? simulacao.results : [])
    .map(r => montarBanco(r, valorEntradaCentavos))
    .sort((a, b) => {
      const pa = PRIORIDADE[a.status] || 99;
      const pb = PRIORIDADE[b.status] || 99;
      return pa !== pb ? pa - pb : a.banco.localeCompare(b.banco);
    });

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

export function getJsSimulacaoPorModo(modo?: string | null): string {
  if (modo === "vendedor_contato") return JS_BASE_SIMPLES("vendedor_contato")
  if (modo === "aprovada_todas") return JS_BASE_SIMPLES("aprovada_todas")
  return JS_BANCOS_APROVADOS
}
