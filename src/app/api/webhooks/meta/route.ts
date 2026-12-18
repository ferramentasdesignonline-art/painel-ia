import { NextResponse } from "next/server";
import { getNocoDBClientes } from "@/lib/nocodb/sistema";

export const dynamic = "force-dynamic";

const META_VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN || "autodesign_meta_token_2026";

/**
 * GET: Validação do Webhook pelo Meta for Developers
 * A Meta envia: hub.mode=subscribe, hub.challenge e hub.verify_token
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("hub.mode");
    const token = searchParams.get("hub.verify_token");
    const challenge = searchParams.get("hub.challenge");

    if (mode === "subscribe" && token === META_VERIFY_TOKEN) {
      console.log("[Meta Webhook] Validação realizada com sucesso!");
      return new Response(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    console.warn("[Meta Webhook] Falha de validação do token:", token);
    return new Response("Token de verificação inválido", { status: 403 });
  } catch (err: any) {
    console.error("[Meta Webhook] Erro em GET:", err);
    return new Response("Erro interno", { status: 500 });
  }
}

/**
 * POST: Recebimento das mensagens do Instagram Direct e Facebook Messenger
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // A Meta exige resposta 200 rápida imediata (em menos de 5s)
    if (body.object === "instagram" || body.object === "page") {
      const entries = body.entry || [];

      for (const entry of entries) {
        const pageOrIgId = entry.id; // ID da Página ou do Instagram
        const messagingList = entry.messaging || [];

        for (const msgEvent of messagingList) {
          const senderId = msgEvent.sender?.id;
          const recipientId = msgEvent.recipient?.id;
          const text = msgEvent.message?.text;

          // Ignora mensagens de eco (enviadas pelo próprio bot/página)
          if (msgEvent.message?.is_echo) continue;
          if (!text) continue;

          console.log(`[Meta Webhook] Mensagem de ${senderId} para ${recipientId}: "${text}"`);

          // Identifica qual cliente possui esse page_id ou ig_id
          try {
            const clientes = await getNocoDBClientes();
            const cliente = clientes.find((c: any) => {
              let canais: any = {};
              try {
                if (c.canais_config) {
                  canais = typeof c.canais_config === "string" ? JSON.parse(c.canais_config) : c.canais_config;
                }
              } catch {}

              const isInsta = canais.instagram?.ativo && String(canais.instagram?.page_id) === String(pageOrIgId);
              const isFace = canais.facebook?.ativo && String(canais.facebook?.page_id) === String(pageOrIgId);
              return isInsta || isFace;
            });

            if (cliente) {
              console.log(`[Meta Webhook] Concessionária identificada: ${cliente.nome} (ID: ${cliente.id})`);
              // Encaminha para o motor da IA (n8n ou dispatcher interno)
              // POST para n8n webhook ou executa fila
            } else {
              console.warn(`[Meta Webhook] Nenhuma concessionária encontrada com Page/IG ID ${pageOrIgId}`);
            }
          } catch (lookupErr) {
            console.error("[Meta Webhook] Erro ao buscar concessionária:", lookupErr);
          }
        }
      }

      return NextResponse.json({ status: "EVENT_RECEIVED" }, { status: 200 });
    }

    return NextResponse.json({ status: "IGNORED" }, { status: 200 });
  } catch (err: any) {
    console.error("[Meta Webhook] Erro ao processar mensagem:", err);
    // Sempre retorna 200 para a Meta não desativar o webhook
    return NextResponse.json({ status: "ERROR_HANDLED" }, { status: 200 });
  }
}
