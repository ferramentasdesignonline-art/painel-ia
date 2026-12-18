import { getNocoDBClientes } from "@/lib/nocodb/sistema";
import { AgentesManager } from "@/components/admin/AgentesManager";
import { listCredereStores } from "@/lib/credere/api";
import { fetchAllUazapiInstances } from "@/lib/wacloud/uazapi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AgentesPage() {
  let initialAgentes: any[] = [];
  let clientesDisponiveis: any[] = [];
  let credereStores: any[] = [];
  let uazapiInstances: any[] = [];

  try {
    const [allClientes, rawCredereStores, rawUazInstances] = await Promise.all([
      getNocoDBClientes(),
      listCredereStores().catch(() => []),
      fetchAllUazapiInstances().catch(() => []),
    ]);

    credereStores = (rawCredereStores || []).map((s: any) => ({
      id: s.id,
      name: s.name || s.display_name,
      city: s.city,
      uf: s.uf,
      cnpj: s.cnpj,
    }));

    uazapiInstances = (rawUazInstances || []).map((u: any) => ({
      name: u.name,
      token: u.token,
      status: u.status,
    }));

    const clientesComIA = allClientes.filter((c: any) => Boolean(c.ia_configurada));

    clientesDisponiveis = allClientes
      .filter((c: any) => !c.ia_configurada)
      .map((c: any) => ({
        id: c.id || c.Id,
        nome: c.nome,
        slug: c.slug,
        whatsapp_instancia: c.whatsapp_instancia || c.nome_instancia || "",
      }));

    initialAgentes = clientesComIA.map((c: any) => {
      let endereco = null;
      let horarios = null;
      let vendedores = [];
      let credereBancos = [];
      let canais = { instagram: { ativo: false }, facebook: { ativo: false }, olx: { ativo: false }, webchat: { ativo: false } };
      let comportamento = {
        agrupador_ativo: true,
        debounce_segundos: 6,
        quebrar_mensagens: true,
        delay_segundos: 2.5,
      };

      try {
        if (c.ia_endereco) endereco = typeof c.ia_endereco === "string" ? JSON.parse(c.ia_endereco) : c.ia_endereco;
      } catch {}
      try {
        if (c.ia_horarios) horarios = typeof c.ia_horarios === "string" ? JSON.parse(c.ia_horarios) : c.ia_horarios;
      } catch {}
      try {
        if (c.notificacao_vendedores) vendedores = typeof c.notificacao_vendedores === "string" ? JSON.parse(c.notificacao_vendedores) : c.notificacao_vendedores;
      } catch {}
      try {
        if (c.credere_bancos) credereBancos = typeof c.credere_bancos === "string" ? JSON.parse(c.credere_bancos) : c.credere_bancos;
      } catch {}
      try {
        if (c.comportamento_envio) {
          const parsed = typeof c.comportamento_envio === "string" ? JSON.parse(c.comportamento_envio) : c.comportamento_envio;
          comportamento = { ...comportamento, ...parsed };
        }
      } catch {}
      try {
        if (c.canais_config) {
          const parsed = typeof c.canais_config === "string" ? JSON.parse(c.canais_config) : c.canais_config;
          canais = { ...canais, ...parsed };
        }
      } catch {}

      return {
        id: c.id || c.Id,
        nome_loja: c.nome,
        slug: c.slug,
        email: c.email,
        active: c.active !== false,
        ia_configurada: true,
        ia_nome: c.ia_nome || "Sofia",
        ia_tom_voz: c.ia_tom_voz || "consultivo",
        ia_regras_prompt: c.ia_regras_prompt || "",
        ia_instagram: c.ia_instagram || "",
        ia_endereco: endereco,
        ia_horarios: horarios,
        llm_provider: c.llm_provider || "openai",
        llm_model: c.llm_model || "gpt-4o-mini",
        llm_temperature: c.llm_temperature !== null && c.llm_temperature !== undefined ? Number(c.llm_temperature) : 0.4,
        llm_api_key: c.llm_api_key || "",
        whatsapp_instancia: c.whatsapp_instancia || c.nome_instancia || "",
        whatsapp_token: c.whatsapp_token || "",
        whatsapp_api_url: c.whatsapp_api_url || "https://designonline.uazapi.com",
        canais_config: canais,
        tabela_estoque: c.tabela_estoque || "",
        credere_ativo: Boolean(c.modulo_bancos_habilitado),
        credere_store_id: c.credere_store_id || "",
        credere_token: c.credere_token || "",
        credere_bancos: credereBancos,
        notificacao_modo: c.notificacao_modo || "loja_fixo",
        notificacao_whatsapp: c.notificacao_whatsapp || "",
        notificacao_vendedores: Array.isArray(vendedores) ? vendedores : [],
        comportamento,
        followup_modo: c.followup_modo || "ia_contextual",
      };
    });
  } catch (err) {
    console.error("Erro ao carregar clientes para AgentesPage:", err);
  }

  return (
    <div className="p-4 sm:p-8 font-poppins max-w-7xl mx-auto">
      <AgentesManager
        initialAgentes={initialAgentes}
        initialClientesDisponiveis={clientesDisponiveis}
        initialCredereStores={credereStores}
        initialUazapiInstances={uazapiInstances}
      />
    </div>
  );
}
