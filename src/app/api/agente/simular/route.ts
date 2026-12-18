import { NextResponse } from "next/server";
import { listarEstoqueCliente } from "@/lib/estoque/service";

export const dynamic = "force-dynamic";

function sanitize(str: string) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function extractFotos(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((f) => typeof f === "string" && f.startsWith("http"));
  if (typeof raw === "object" && Array.isArray(raw.fotos)) return raw.fotos.filter((f: any) => typeof f === "string" && f.startsWith("http"));
  try {
    const p = JSON.parse(raw);
    if (Array.isArray(p)) return p.filter((f) => typeof f === "string" && f.startsWith("http"));
    if (p && Array.isArray(p.fotos)) return p.fotos.filter((f: any) => typeof f === "string" && f.startsWith("http"));
  } catch {}
  return [];
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      mensagem = "",
      config = {},
    } = body;

    const texto = sanitize(mensagem);
    const iaNome = config.ia_nome || "Sofia";
    const lojaNome = config.nome_loja || "Auto Design Online";
    const tomVoz = config.tom_voz || "amigavel";
    const regrasLoja: string[] = config.regras_loja || [
      "Nunca falar preço de troca. Chamar o vendedor.",
      "Nunca prometer desconto ou taxa de financiamento.",
      "Sempre oferecer visita ao final.",
    ];
    const gatilhos = config.gatilhos_humano || {
      troca_desconto: true,
      irritacao: true,
      pede_pessoa: true,
      duvida_tecnica: true,
    };
    const vendedores: any[] = config.vendedores || [{ nome: "Marcos" }, { nome: "Carla" }, { nome: "Diego" }];
    const primeiroVendedor = vendedores[0]?.nome || "nosso consultor";

    const endereco = config.endereco || { rua: "Av. dos Automóveis, 123", cidade: "São Paulo", estado: "SP" };
    const horarios = config.horarios || { seg_sex: "08:00 às 18:00", sabado: "08:00 às 13:00" };
    const enderecoFormatado = endereco.rua ? `${endereco.rua}, ${endereco.cidade || ""} - ${endereco.estado || "SP"}` : "em nosso showroom central";

    const regrasAplicadas: { tipo: string; descricao: string }[] = [];
    let resposta = "";
    let fotos: string[] = [];
    let estoqueConsultado: any = null;

    // 1. GATILHO: Lead pede avaliação de troca ou desconto
    if (
      gatilhos.troca_desconto &&
      ((texto.includes("quanto") && (texto.includes("pag") || texto.includes("val") || texto.includes("dao"))) ||
        texto.includes("avaliacao") ||
        texto.includes("avalia") ||
        texto.includes("troca") ||
        texto.includes("desconto") ||
        texto.includes("fipe") ||
        texto.includes("menor preco") ||
        texto.includes("pega meu") ||
        texto.includes("aceita meu"))
    ) {
      regrasAplicadas.push({
        tipo: "regra_loja",
        descricao: "Regra aplicada: Nunca falar preço de troca. Chamar o vendedor.",
      });
      regrasAplicadas.push({
        tipo: "transbordo_humano",
        descricao: `Gatilho acionado: Lead pediu avaliação/desconto -> Roleta de vendedores ativada (Vendedor: ${primeiroVendedor})`,
      });

      if (tomVoz === "formal") {
        resposta = `Para realizar uma avaliação precisa e justa do seu seminovo, encaminharei o seu atendimento ao Sr. ${primeiroVendedor}, nosso consultor de vendas. Um instante, por gentileza!`;
      } else if (tomVoz === "direto") {
        resposta = `Sobre a avaliação do seu usado, vou transferir agora para o ${primeiroVendedor} da nossa equipe de vendas. Ele já assume aqui!`;
      } else {
        resposta = `Pra avaliar direito e te passar o melhor valor da região, vou chamar o ${primeiroVendedor}, nosso especialista em seminovos da ${lojaNome}. Só um minutinho que ele já vai te mandar uma mensagem!`;
      }

      return NextResponse.json({
        success: true,
        resposta,
        fotos: [],
        regras_aplicadas: regrasAplicadas,
        estoque_consultado: null,
      });
    }

    // 2. GATILHO: Lead pede para falar com pessoa humana
    if (
      gatilhos.pede_pessoa &&
      (texto.includes("humano") ||
        texto.includes("pessoa") ||
        texto.includes("atendente") ||
        texto.includes("falar com alguem") ||
        texto.includes("vendedor") ||
        texto.includes("gerente"))
    ) {
      regrasAplicadas.push({
        tipo: "transbordo_humano",
        descricao: `Gatilho acionado: Lead solicitou atendimento humano -> Notificação imediata enviada para ${primeiroVendedor}`,
      });

      resposta = `Com certeza! Já estou transferindo seu contato para o ${primeiroVendedor}, consultor comercial da ${lojaNome}. Ele já vai te responder por aqui!`;

      return NextResponse.json({
        success: true,
        resposta,
        fotos: [],
        regras_aplicadas: regrasAplicadas,
        estoque_consultado: null,
      });
    }

    // 3. GATILHO: Lead demonstra irritação ou reclamação
    if (
      gatilhos.irritacao &&
      (texto.includes("irritado") ||
        texto.includes("droga") ||
        texto.includes("pessimo") ||
        texto.includes("horrivel") ||
        texto.includes("demora") ||
        texto.includes("reclamar"))
    ) {
      regrasAplicadas.push({
        tipo: "transbordo_humano",
        descricao: "Gatilho acionado: Lead demonstrou insatisfação -> Escalação prioritária para Gerência Comercial",
      });

      resposta = `Peço sinceras desculpas pelo ocorrido! Já avisei a gerência da ${lojaNome} em regime de urgência para que o responsável entre em contato agora mesmo e resolva isso com você.`;

      return NextResponse.json({
        success: true,
        resposta,
        fotos: [],
        regras_aplicadas: regrasAplicadas,
        estoque_consultado: null,
      });
    }

    // 4. CONSULTA DE ESTOQUE (Se o cliente perguntar de algum carro ou marca)
    const tabelaEstoque = config.tabela_estoque || "auto_design_estoque";
    const nomeInstancia = config.whatsapp_instancia || "auto-design";

    let estoqueVeiculos: any[] = [];
    try {
      const resEstoque = await listarEstoqueCliente(tabelaEstoque, nomeInstancia);
      estoqueVeiculos = (resEstoque.ativos || []).filter((v: any) => v.ativo !== false);
    } catch {}

    const termosCarro = ["onix", "biz", "civic", "corolla", "tracker", "compass", "hb20", "gol", "polo", "bmw", "renegade", "creta", "kicks", "mobi", "kwid", "toro", "hilux", "fan", "titan"];
    const termoDetectado = termosCarro.find((t) => texto.includes(t)) || (texto.includes("tem") || texto.includes("carro") || texto.includes("moto") ? texto.split(" ").slice(-1)[0] : "");

    if (termoDetectado && estoqueVeiculos.length > 0) {
      const veiculoMatch = estoqueVeiculos.find((v: any) => {
        const full = `${sanitize(v.marca)} ${sanitize(v.modelo)} ${sanitize(v.versao)} ${v.ano || ""}`;
        return full.includes(termoDetectado);
      });

      if (veiculoMatch) {
        const fotosValidas = extractFotos(veiculoMatch.fotos);
        fotos = fotosValidas.slice(0, 4);
        const titulo = `${veiculoMatch.marca || ""} ${veiculoMatch.modelo || ""} ${veiculoMatch.versao || ""}`.trim();
        const preco = veiculoMatch.valor_venda ? `R$ ${Number(String(veiculoMatch.valor_venda).replace(/\D/g, "")).toLocaleString("pt-BR")}` : "sob consulta";

        regrasAplicadas.push({
          tipo: "estoque",
          descricao: `Veículo localizado no estoque: ${titulo} (${veiculoMatch.ano || "N/D"}) por ${preco} • ${fotosValidas.length} fotos reais`,
        });
        if (regrasLoja.some((r) => r.toLowerCase().includes("visita"))) {
          regrasAplicadas.push({
            tipo: "regra_loja",
            descricao: "Regra aplicada: Sempre oferecer visita ao final.",
          });
        }

        estoqueConsultado = {
          titulo,
          ano: veiculoMatch.ano,
          preco,
          km: veiculoMatch.quilometragem,
          total_fotos: fotosValidas.length,
          foto_capa: fotosValidas[0] || null,
        };

        if (tomVoz === "formal") {
          resposta = `Temos sim! O ${titulo} (${veiculoMatch.ano || "Seminovo"}) está disponível em nosso showroom por ${preco}${veiculoMatch.quilometragem ? ` com ${veiculoMatch.quilometragem} km` : ""}. Já estou anexando as fotos reais dele para sua análise. Gostaria de agendar uma visita para realizar um test-drive?`;
        } else if (tomVoz === "direto") {
          resposta = `Temos disponível! ${titulo} por ${preco}, impecável com procedência garantida. Seguem as fotos reais. Quando você pode vir na loja testar?`;
        } else {
          resposta = `Temos sim! O ${titulo} (${veiculoMatch.ano || ""}) tá lindíssimo aqui no pátio por ${preco}${veiculoMatch.quilometragem ? ` com apenas ${veiculoMatch.quilometragem} km` : ""}! Já separei as fotos reais dele aqui. Quer dar um pulinho aqui na ${lojaNome} pra ver de perto e dar uma volta nele?`;
        }

        return NextResponse.json({
          success: true,
          resposta,
          fotos,
          regras_aplicadas: regrasAplicadas,
          estoque_consultado: estoqueConsultado,
        });
      } else {
        // Veículo não encontrado -> Sugestões semelhantes
        const alternativa = estoqueVeiculos[0];
        const altTitulo = alternativa ? `${alternativa.marca || ""} ${alternativa.modelo || ""}`.trim() : "nossos seminovos";
        const altPreco = alternativa?.valor_venda ? `R$ ${Number(String(alternativa.valor_venda).replace(/\D/g, "")).toLocaleString("pt-BR")}` : "";

        regrasAplicadas.push({
          tipo: "estoque",
          descricao: `Veículo '${termoDetectado}' não disponível -> Contorno comercial ativo com sugestão de estoque`,
        });

        resposta = `O modelo '${termoDetectado}' específico acabou de ser reservado no nosso pátio! Mas temos opções impecáveis na mesma categoria, como o ${altTitulo} por ${altPreco}. Quer que eu te envie as fotos dele?`;

        return NextResponse.json({
          success: true,
          resposta,
          fotos: [],
          regras_aplicadas: regrasAplicadas,
          estoque_consultado: null,
        });
      }
    }

    // 5. FINANCIAMENTO
    if (texto.includes("financi") || texto.includes("parcela") || texto.includes("sem entrada") || texto.includes("score")) {
      regrasAplicadas.push({
        tipo: "credere",
        descricao: "Integração Bancária Ativa: Simulação de crédito multbancos",
      });

      resposta = `Trabalhamos com os maiores bancos do país (Santander, BV, Itaú, Bradesco, Pan e Safra) com aprovação rápida e as menores taxas! Você gostaria de fazer uma simulação sem compromisso? Se sim, me passa seu CPF e data de nascimento!`;

      return NextResponse.json({
        success: true,
        resposta,
        fotos: [],
        regras_aplicadas: regrasAplicadas,
        estoque_consultado: null,
      });
    }

    // 6. VISITA & HORÁRIOS
    if (texto.includes("onde fica") || texto.includes("endereco") || texto.includes("local") || texto.includes("horario") || texto.includes("visita") || texto.includes("sabado")) {
      regrasAplicadas.push({
        tipo: "regra_loja",
        descricao: "Regra aplicada: Informações oficiais de visitação e horários",
      });

      resposta = `A ${lojaNome} fica localizada ${enderecoFormatado}. Atendemos de segunda a sexta das ${horarios.seg_sex} e aos sábados das ${horarios.sabado}. Qual horário fica melhor para agendarmos sua visita e um café?`;

      return NextResponse.json({
        success: true,
        resposta,
        fotos: [],
        regras_aplicadas: regrasAplicadas,
        estoque_consultado: null,
      });
    }

    // 7. DEFAULT / SAUDAÇÃO
    resposta = `Olá! Sou a ${iaNome}, especialista em vendas da ${lojaNome}. É um prazer te atender! Como posso te ajudar hoje? Está procurando algum carro específico ou gostaria de conhecer nosso estoque?`;
    regrasAplicadas.push({
      tipo: "boas_vindas",
      descricao: `Acolhimento com tom de voz ${tomVoz} e apresentação da concessionária`,
    });

    return NextResponse.json({
      success: true,
      resposta,
      fotos: [],
      regras_aplicadas: regrasAplicadas,
      estoque_consultado: null,
    });
  } catch (err: any) {
    console.error("Erro em POST /api/agente/simular:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
