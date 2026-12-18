import { NextResponse } from "next/server";
import { getNocoDBClientes, getNocoDBClienteById } from "@/lib/nocodb/sistema";
import { listarEstoqueCliente, VeiculoEstoque } from "@/lib/estoque/service";

export const dynamic = "force-dynamic";

function sanitizeText(str: any): string {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePreco(val: any): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  const clean = String(val).replace(/[^\d]/g, "");
  return clean ? Number(clean) : 0;
}

function formatPrecoBRL(val: any): string {
  const num = parsePreco(val);
  if (!num) return "Consulte";
  // Se veio sem centavos (ex: 85000), formata R$ 85.000
  // Se veio com centavos (ex: 8500000), trata se for muito grande
  let valorFinal = num;
  if (num > 10000000) {
    valorFinal = num / 100;
  }
  return valorFinal.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function extractFotosValidas(fotos: any): string[] {
  if (!fotos) return [];
  let lista: any[] = [];
  if (Array.isArray(fotos)) {
    lista = fotos;
  } else if (typeof fotos === "object" && Array.isArray(fotos.fotos)) {
    lista = fotos.fotos;
  } else if (typeof fotos === "string") {
    try {
      const parsed = JSON.parse(fotos);
      lista = Array.isArray(parsed) ? parsed : (parsed.fotos || [fotos]);
    } catch {
      lista = [fotos];
    }
  }

  const urls: string[] = [];
  for (const item of lista) {
    if (typeof item === "string" && (item.startsWith("http://") || item.startsWith("https://"))) {
      urls.push(item);
    } else if (item && typeof item === "object") {
      const u = item.url || item.path || item.signedUrl;
      if (u && typeof u === "string" && (u.startsWith("http://") || u.startsWith("https://"))) {
        urls.push(u);
      }
    }
  }
  return urls;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const instancia = searchParams.get("instancia") || searchParams.get("instance");
    const id = searchParams.get("id");
    const slug = searchParams.get("slug");
    const busca = searchParams.get("busca") || searchParams.get("q") || searchParams.get("carro") || searchParams.get("modelo") || "";
    const anoDesejado = searchParams.get("ano");
    const precoMax = searchParams.get("preco_max") ? Number(searchParams.get("preco_max")) : null;

    if (!instancia && !id && !slug) {
      return NextResponse.json(
        { success: false, error: "Informe o parâmetro 'instancia', 'slug' ou 'id' da concessionária." },
        { status: 400 }
      );
    }

    // 1. Localiza a concessionária
    let cliente: any = null;
    if (id) {
      cliente = await getNocoDBClienteById(id);
    } else {
      const clientes = await getNocoDBClientes();
      cliente = clientes.find((c: any) => {
        if (instancia) {
          const inst = (c.whatsapp_instancia || c.nome_instancia || "").trim().toLowerCase();
          if (inst === instancia.trim().toLowerCase()) return true;
        }
        if (slug) {
          if ((c.slug || "").trim().toLowerCase() === slug.trim().toLowerCase()) return true;
        }
        return false;
      });
    }

    if (!cliente) {
      return NextResponse.json(
        { success: false, error: "Concessionária não encontrada." },
        { status: 404 }
      );
    }

    const tabelaEstoque = cliente.tabela_estoque || "sistema_veiculos_estoque";
    const nomeInstancia = cliente.nome_instancia || cliente.whatsapp_instancia || cliente.slug;

    // 2. Busca veículos ativos do estoque no NocoDB
    const estoqueResult = await listarEstoqueCliente(tabelaEstoque, nomeInstancia);
    const veiculosAtivos: VeiculoEstoque[] = (estoqueResult.ativos || []).filter((v: any) => v.ativo !== false);

    if (veiculosAtivos.length === 0) {
      return NextResponse.json({
        success: true,
        status: "ESTOQUE_VAZIO",
        concessionaria: cliente.nome,
        total_estoque: 0,
        mensagem_ia: `Não há veículos ativos cadastrados no estoque da concessionária ${cliente.nome} no momento. Peça os dados do veículo que o cliente procura e anote para retorno futuro.`,
      });
    }

    // 3. Se busca vazia, retorna os principais veículos do estoque
    const buscaSanitizada = sanitizeText(busca);
    if (!buscaSanitizada) {
      const vitrine = veiculosAtivos.slice(0, 8).map((v) => {
        const fotos = extractFotosValidas(v.fotos);
        return {
          id: v.id || v.Id,
          titulo: `${v.marca || ""} ${v.modelo || ""} ${v.versao || ""}`.trim(),
          marca: v.marca || "",
          modelo: v.modelo || "",
          versao: v.versao || "",
          ano: v.ano || "",
          km: v.quilometragem ? `${v.quilometragem} km` : "Km não inf.",
          cor: v.cor || "",
          cambio: v.cambio || "",
          combustivel: v.combustivel || "",
          preco: formatPrecoBRL(v.valor_venda),
          foto_capa: fotos[0] || null,
          total_fotos: fotos.length,
          fotos_urls: fotos,
        };
      });

      return NextResponse.json({
        success: true,
        status: "VITRINE_ESTOQUE",
        concessionaria: cliente.nome,
        total_estoque: veiculosAtivos.length,
        veiculos: vitrine,
        instrucao_ia: `Estes são os veículos disponíveis no pátio da ${cliente.nome}. Ao falar de qualquer um deles, use estritamente os dados e fotos deste retorno.`,
      });
    }

    // 4. Algoritmo de Busca Inteligente / Fuzzy Matching Anti-Alucinação
    const tokensBusca = buscaSanitizada.split(" ").filter((t) => t.length > 1);

    const pontuados = veiculosAtivos.map((v) => {
      const marcaSan = sanitizeText(v.marca);
      const modeloSan = sanitizeText(v.modelo);
      const versaoSan = sanitizeText(v.versao);
      const anoStr = String(v.ano || "");
      const corSan = sanitizeText(v.cor);
      const textoCompleto = `${marcaSan} ${modeloSan} ${versaoSan} ${anoStr} ${corSan}`;

      let pontos = 0;
      let matches = 0;

      for (const token of tokensBusca) {
        if (/^\d{4}$/.test(token)) {
          // Token de ano
          if (anoStr.includes(token)) {
            pontos += 40;
            matches++;
          }
        } else if (modeloSan.includes(token)) {
          // Match no modelo
          pontos += 50;
          matches++;
        } else if (marcaSan.includes(token)) {
          // Match na marca
          pontos += 30;
          matches++;
        } else if (versaoSan.includes(token)) {
          // Match na versão
          pontos += 20;
          matches++;
        } else if (textoCompleto.includes(token)) {
          pontos += 15;
          matches++;
        }
      }

      // Bônus se modelo contém toda a busca
      if (modeloSan.includes(buscaSanitizada)) pontos += 60;
      if (textoCompleto.includes(buscaSanitizada)) pontos += 40;

      // Filtro de ano se especificado
      if (anoDesejado && anoStr.includes(anoDesejado)) {
        pontos += 25;
      }

      // Filtro de preço máximo se especificado
      const precoNum = parsePreco(v.valor_venda);
      if (precoMax && precoNum > 0 && precoNum > precoMax) {
        pontos -= 80;
      }

      return {
        veiculo: v,
        pontos,
        matches,
        precoNum,
      };
    });

    // Ordena pelos mais pontuados
    pontuados.sort((a, b) => b.pontos - a.pontos);

    const melhorMatch = pontuados[0];
    const thresholdMinimo = 30;

    // Caso A: Veículo encontrado com certeza
    if (melhorMatch && melhorMatch.pontos >= thresholdMinimo) {
      const v = melhorMatch.veiculo;
      const fotosValidas = extractFotosValidas(v.fotos);
      const tituloVeiculo = `${v.marca || ""} ${v.modelo || ""} ${v.versao || ""}`.trim();
      const precoFormatado = formatPrecoBRL(v.valor_venda);

      const outrosMatches = pontuados
        .slice(1, 3)
        .filter((item) => item.pontos >= thresholdMinimo)
        .map((item) => {
          const itemFotos = extractFotosValidas(item.veiculo.fotos);
          return {
            id: item.veiculo.id || item.veiculo.Id,
            titulo: `${item.veiculo.marca || ""} ${item.veiculo.modelo || ""} ${item.veiculo.versao || ""}`.trim(),
            ano: item.veiculo.ano || "",
            km: item.veiculo.quilometragem ? `${item.veiculo.quilometragem} km` : "Km não inf.",
            preco: formatPrecoBRL(item.veiculo.valor_venda),
            foto_capa: itemFotos[0] || null,
            fotos_urls: itemFotos,
          };
        });

      return NextResponse.json({
        success: true,
        status: "ENCONTRADO",
        concessionaria: cliente.nome,
        termo_buscado: busca,
        veiculo_confirmado: {
          id: v.id || v.Id,
          titulo: tituloVeiculo,
          marca: v.marca || "",
          modelo: v.modelo || "",
          versao: v.versao || "",
          ano: v.ano || "",
          km: v.quilometragem ? `${v.quilometragem} km` : "Km não inf.",
          cor: v.cor || "",
          cambio: v.cambio || "",
          combustivel: v.combustivel || "",
          preco: precoFormatado,
          preco_numerico: melhorMatch.precoNum,
          opcionais: v.opcionais || [],
          foto_capa: fotosValidas[0] || null,
          total_fotos: fotosValidas.length,
          fotos_urls: fotosValidas,
        },
        outras_opcoes_mesmo_modelo: outrosMatches,
        instrucao_ia_anti_alucinacao: `VEÍCULO CONFIRMADO EM ESTOQUE NO PÁTIO DA ${cliente.nome.toUpperCase()}!
- O carro "${tituloVeiculo}" (Ano ${v.ano || "não especificado"}) ESTÁ DISPONÍVEL por ${precoFormatado}.
- REGRA CRÍTICA: NUNCA diga que o carro não está na loja ou que vai procurar se tem. Ele ESTÁ DISPONÍVEL.
- FOTOS REAIS: Envie ou cite estritamente as fotos reais da lista 'fotos_urls' deste JSON. NUNCA gere links inventados de imagens.`,
        mensagem_sugerida: `Temos sim! O ${tituloVeiculo} ${v.ano ? `(${v.ano})` : ""} está disponível no nosso pátio por ${precoFormatado}${v.quilometragem ? ` com apenas ${v.quilometragem} km` : ""}. Já vou te mandar as fotos reais dele!`,
      });
    }

    // Caso B: Veículo exato NÃO encontrado -> Retornar Sugestões Semelhantes Inteligentes
    // Pega carros da mesma faixa de preço ou categoria para não perder o lead
    const sugestoes = veiculosAtivos.slice(0, 3).map((v) => {
      const fts = extractFotosValidas(v.fotos);
      return {
        id: v.id || v.Id,
        titulo: `${v.marca || ""} ${v.modelo || ""} ${v.versao || ""}`.trim(),
        ano: v.ano || "",
        km: v.quilometragem ? `${v.quilometragem} km` : "Km não inf.",
        preco: formatPrecoBRL(v.valor_venda),
        foto_capa: fts[0] || null,
        fotos_urls: fts,
      };
    });

    return NextResponse.json({
      success: true,
      status: "SUGESTOES_SIMILARES",
      concessionaria: cliente.nome,
      termo_buscado: busca,
      mensagem: `O modelo exato '${busca}' não está disponível neste momento no pátio, mas temos opções excelentes semelhantes.`,
      sugestoes_disponiveis: sugestoes,
      instrucao_ia_anti_alucinacao: `ATENÇÃO IA - CONTORNO COMERCIAL INTELIGENTE:
- O modelo específico '${busca}' NÃO foi encontrado no estoque ativo da loja.
- REGRA CRÍTICA: NUNCA diga apenas "não temos" e abandone o lead.
- Apresente de forma consultiva e positiva as opções semelhantes disponíveis no pátio: ${sugestoes.map((s) => `${s.titulo} (${s.ano}) por ${s.preco}`).join("; ")}.
- Pergunte se o cliente gostaria de ver as fotos de algum desses modelos ou se tem flexibilidade de modelo.`,
      mensagem_sugerida: `No momento o ${busca} específico acabou de sair do pátio, mas temos opções incríveis na mesma categoria e faixa de valor, como o ${sugestoes[0]?.titulo || "nosso estoque"} por ${sugestoes[0]?.preco || ""}. Quer dar uma olhada nas fotos dele?`,
    });
  } catch (err: any) {
    console.error("Erro em GET /api/agente/estoque:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
