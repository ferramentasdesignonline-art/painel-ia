import { NextResponse } from "next/server";
import { getNocoDBClientes } from "@/lib/nocodb/sistema";

export const dynamic = "force-dynamic";

/**
 * Webhook de Chat da OLX (Anúncios de Veículos)
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Estrutura padrão do Webhook OLX Chat
    const conversationId = body.conversation_id || body.chat_id;
    const adId = body.ad_id || body.advertisement_id; // ID do carro na OLX!
    const sender = body.buyer || body.sender || {};
    const message = body.message?.text || body.text;
    const storeOlxId = body.account_id || body.user_id;

    console.log(`[OLX Webhook] Mensagem no anúncio ${adId} (Conversa: ${conversationId}): "${message}"`);

    if (!message) {
      return NextResponse.json({ status: "NO_MESSAGE" }, { status: 200 });
    }

    // Busca a concessionária que tem esse account_id da OLX
    try {
      const clientes = await getNocoDBClientes();
      const cliente = clientes.find((c: any) => {
        let canais: any = {};
        try {
          if (c.canais_config) {
            canais = typeof c.canais_config === "string" ? JSON.parse(c.canais_config) : c.canais_config;
          }
        } catch {}
        return canais.olx?.ativo && (canais.olx?.account_id === storeOlxId || canais.olx?.client_id === storeOlxId);
      });

      if (cliente) {
        console.log(`[OLX Webhook] Concessionária identificada: ${cliente.nome}`);
        // Próximo passo: disparar resposta via API OLX
      }
    } catch (err) {
      console.error("[OLX Webhook] Erro ao localizar loja:", err);
    }

    return NextResponse.json({ status: "SUCCESS" }, { status: 200 });
  } catch (err: any) {
    console.error("[OLX Webhook] Erro:", err);
    return NextResponse.json({ status: "ERROR" }, { status: 200 });
  }
}
