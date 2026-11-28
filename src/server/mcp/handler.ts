import { MCP_TOOLS, toolJsonSchema, toolsForMode, type McpToolDef } from "./registry";

/** Appelle une fonction Supabase `*_server` (le secret et la boutique sont déjà liés par le serveur). */
export type McpRpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>;

export type McpContext = { slug: string; mode: "read" | "write"; rpc: McpRpc; storeName?: string };

const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_TEXT = 60000;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };

const ok = (id: any, result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: any, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Coupe les textes très longs (images encodées…) pour garder des réponses lisibles. */
export function compact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > 300 ? `${value.slice(0, 120)}… [texte long masqué]` : value;
  if (Array.isArray(value)) return value.map((v) => compact(v, depth + 1));
  if (value && typeof value === "object" && depth < 12) {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, compact(v, depth + 1)]));
  }
  return value;
}

function textResult(payload: unknown, isError = false) {
  let text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 1);
  if (text.length > MAX_TEXT) text = `${text.slice(0, MAX_TEXT)}\n… [réponse tronquée : affinez avec limit/search/status]`;
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

function describe(t: McpToolDef) {
  return {
    name: t.name,
    title: t.title,
    description: t.description + (t.write ? " (Modifie des données : demander confirmation à la personne avant d'appeler.)" : ""),
    inputSchema: toolJsonSchema(t),
    annotations: {
      title: t.title,
      readOnlyHint: !t.write,
      destructiveHint: false,
      idempotentHint: !t.write,
      openWorldHint: false,
    },
  };
}

export function listTools(mode: "read" | "write") {
  return toolsForMode(mode).map(describe);
}

async function callTool(name: string, args: unknown, ctx: McpContext) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) return textResult(`Outil inconnu : ${name}`, true);
  if (tool.write && ctx.mode !== "write") {
    return textResult("Cette boutique est connectée en lecture seule. Le propriétaire peut autoriser les modifications dans Réglages → Connecter à Claude.", true);
  }
  const parsed = tool.input.safeParse(args ?? {});
  if (!parsed.success) {
    return textResult(`Paramètres invalides : ${parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} — ${i.message}`).join(" ; ")}`, true);
  }
  const input = parsed.data;
  const rpcArgs = { [tool.slugParam]: ctx.slug, ...(tool.params ? tool.params(input) : {}) };
  let success = false;
  try {
    const { data, error } = await ctx.rpc(tool.rpc, rpcArgs);
    if (error || data?.success === false) {
      return textResult(data?.error || "L'opération a échoué côté boutique.", true);
    }
    success = true;
    const shaped = tool.shape ? tool.shape(data, input) : data;
    return textResult(compact(shaped));
  } catch {
    return textResult("Erreur interne pendant l'opération.", true);
  } finally {
    // Journal des actions de Claude : modifications, et toute erreur
    if (tool.write || !success) {
      try { await ctx.rpc("mcp_log_server", { p_slug: ctx.slug, p_tool: tool.name, p_args: tool.write ? input : { error: true }, p_ok: success }); } catch { /* journal best-effort */ }
    }
  }
}

/** Traite un message JSON-RPC MCP. Retourne null pour une notification (réponse HTTP 202). */
export async function handleMcpMessage(msg: Rpc, ctx: McpContext): Promise<object | null> {
  const id = msg.id;
  const isNotification = id === undefined || id === null;
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return ok(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: `novika-${ctx.slug}`, title: ctx.storeName ? `Novika — ${ctx.storeName}` : "Novika", version: "1.0.0" },
        instructions:
          `Tu es connecté à la boutique « ${ctx.storeName || ctx.slug} » sur Novika (vente à la livraison, paiement à la réception). ` +
          `Accès : ${ctx.mode === "write" ? "lecture et modifications (demande toujours confirmation avant de modifier)" : "lecture seule"}. ` +
          `Réponds en français, n'invente aucune donnée : tout vient des outils.`,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: listTools(ctx.mode) });
    case "tools/call":
      return ok(id, await callTool(msg.params?.name, msg.params?.arguments, ctx));
    case "resources/list":
      return ok(id, { resources: [] });
    case "prompts/list":
      return ok(id, { prompts: [] });
    default:
      if (isNotification || (msg.method || "").startsWith("notifications/")) return null;
      return fail(id, -32601, `Méthode inconnue : ${msg.method}`);
  }
}

export { fail as rpcError };
