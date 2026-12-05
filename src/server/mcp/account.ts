import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { compact, rpcError } from "./handler";
import { hashMcpKey, looksLikeMcpKey } from "./keys";
import { ORDER_STATUSES } from "./registry";

/**
 * Connecteur MCP « compte » : UN jeton par propriétaire, donne accès à toutes SES boutiques, en lecture seule.
 * URL : https://…/api/mcp/account/{jeton}
 */

const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 60000;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
type Owner = { email: string };

const ok = (id: any, result: unknown) => ({ jsonrpc: "2.0", id, result });

const TOOLS = [
  {
    name: "list_shops",
    title: "Lister mes boutiques",
    description: "Toutes les boutiques du compte, avec leur nom, devise et pays. Une boutique créée apparaît immédiatement.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_orders",
    title: "Lister les commandes (sans limite)",
    description:
      "Commandes d'une boutique sur une période, par pages de 500 maximum. Tri stable (date puis identifiant). " +
      "Si next_cursor n'est pas null, rappelez l'outil avec cursor = next_cursor jusqu'à ce qu'il soit null. " +
      "Dates au fuseau Africa/Lome, bornes incluses. Aucune donnée client (nom, téléphone, adresse) n'est renvoyée.",
    inputSchema: {
      type: "object",
      properties: {
        shop: { type: "string", description: "Identifiant de la boutique (champ « shop » de list_shops)" },
        since: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "Date de début AAAA-MM-JJ (incluse)" },
        until: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "Date de fin AAAA-MM-JJ (incluse)" },
        status: { type: "array", items: { type: "string", enum: [...ORDER_STATUSES] }, description: "Ne garder que ces statuts" },
        limit: { type: "integer", minimum: 1, maximum: 500, description: "Lignes par page (défaut 200, maximum 500)" },
        cursor: { type: "string", description: "Curseur renvoyé par la page précédente" },
      },
      required: ["shop", "since", "until"],
      additionalProperties: false,
    },
  },
  {
    name: "product_performance",
    title: "Performance par produit",
    description:
      "Totaux par produit sur une période (calculés en base, sans limite de volume) : commandes, livrées, retours, en cours, " +
      "quantités livrées, chiffre livré, frais livreur, coût d'achat. Les commandes en doublon sont exclues.",
    inputSchema: {
      type: "object",
      properties: {
        shop: { type: "string" },
        since: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        until: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      },
      required: ["shop", "since", "until"],
      additionalProperties: false,
    },
  },
];

function textResult(payload: unknown, isError = false) {
  let text = typeof payload === "string" ? payload : JSON.stringify(compact(payload), null, 1);
  if (text.length > MAX_TEXT) text = `${text.slice(0, MAX_TEXT)}\n… [réponse tronquée : relancez avec cursor ou une période plus courte]`;
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

/** Curseur opaque : base64url de {created_at, id}. */
const encodeCursor = (c: unknown) => Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
function decodeCursor(s: string): { created_at: string; id: string } | null {
  try {
    const v = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
    if (typeof v?.created_at === "string" && typeof v?.id === "string" && /^[0-9a-f-]{36}$/i.test(v.id)) return v;
  } catch { /* curseur invalide */ }
  return null;
}

async function ownedShops(supabase: any, secret: string, owner: string): Promise<{ shop: string; currency: string }[]> {
  const { data } = await supabase.rpc("account_mcp_shops_server", { p_secret: secret, p_owner: owner });
  return Array.isArray(data?.shops) ? data.shops : [];
}

async function audit(supabase: any, secret: string, slug: string, tool: string, args: unknown, ok: boolean) {
  try {
    // Journal : outil, boutique, paramètres (période, filtres) et résultat
    await supabase.rpc("mcp_log_server", { p_secret: secret, p_slug: slug, p_tool: tool, p_args: args, p_ok: ok });
  } catch { /* journal best-effort */ }
}

async function callTool(name: string, args: any, owner: Owner, supabase: any, secret: string) {
  if (name === "list_shops") {
    const shops = await ownedShops(supabase, secret, owner.email);
    return textResult({ total: shops.length, shops });
  }

  if (name !== "list_orders" && name !== "product_performance") return textResult(`Outil inconnu : ${name}`, true);

  const a = args || {};
  if (typeof a.shop !== "string" || !DATE.test(a.since || "") || !DATE.test(a.until || "")) {
    return textResult("Paramètres invalides : shop, since et until (AAAA-MM-JJ) sont obligatoires.", true);
  }
  if (a.since > a.until) return textResult("La date de début doit être avant la date de fin.", true);

  // La boutique doit appartenir au propriétaire du jeton : sinon, réponse neutre
  const mine = await ownedShops(supabase, secret, owner.email);
  if (!mine.some((s: any) => s.shop === a.shop)) {
    return textResult("Boutique introuvable sur ce compte. Appelez list_shops pour voir les identifiants.", true);
  }

  if (name === "product_performance") {
    const { data, error } = await supabase.rpc("account_product_performance_server", { p_secret: secret, p_shop_slug: a.shop, p_since: a.since, p_until: a.until });
    const ok = !error && data?.success !== false;
    await audit(supabase, secret, a.shop, name, { since: a.since, until: a.until, products: data?.products?.length ?? 0 }, ok);
    return ok ? textResult(data) : textResult(data?.error || "Lecture impossible.", true);
  }

  // list_orders
  const limit = Math.min(Math.max(Number(a.limit) || 200, 1), 500);
  let after: { created_at: string; id: string } | null = null;
  if (a.cursor) {
    after = decodeCursor(String(a.cursor));
    if (!after) return textResult("Curseur invalide : relancez sans cursor.", true);
  }
  const statuses = Array.isArray(a.status) && a.status.length ? a.status.filter((s: string) => (ORDER_STATUSES as readonly string[]).includes(s)) : null;
  const { data, error } = await supabase.rpc("account_orders_page_server", {
    p_secret: secret, p_shop_slug: a.shop, p_since: a.since, p_until: a.until, p_statuses: statuses,
    p_limit: limit, p_after_created: after?.created_at ?? null, p_after_id: after?.id ?? null,
  });
  const ok = !error && data?.success !== false;
  const returned = data?.returned ?? 0;
  await audit(supabase, secret, a.shop, name, { since: a.since, until: a.until, status: statuses, limit, returned }, ok);
  if (!ok) return textResult(data?.error || "Lecture impossible.", true);
  return textResult({
    shop: a.shop, since: a.since, until: a.until,
    total: data.total, returned, next_cursor: data.next_cursor ? encodeCursor(data.next_cursor) : null,
    orders: data.orders,
  });
}

async function handle(msg: Rpc, owner: Owner, supabase: any, secret: string): Promise<object | null> {
  const id = msg.id;
  const notif = id === undefined || id === null;
  switch (msg.method) {
    case "initialize":
      return ok(id, {
        protocolVersion: msg.params?.protocolVersion || "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "novika", title: "Novika — mes boutiques", version: "1.0.0" },
        instructions:
          "Tu es connecté à toutes les boutiques du compte sur Novika, en lecture seule. Commence par list_shops. " +
          "Pour de grandes périodes, suis next_cursor jusqu'à null. Réponds en français et n'invente aucune donnée : tout vient des outils.",
      });
    case "ping": return ok(id, {});
    case "tools/list": return ok(id, { tools: TOOLS.map((t) => ({ ...t, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } })) });
    case "tools/call": return ok(id, await callTool(msg.params?.name, msg.params?.arguments, owner, supabase, secret));
    case "resources/list": return ok(id, { resources: [] });
    case "prompts/list": return ok(id, { prompts: [] });
    default:
      if (notif || (msg.method || "").startsWith("notifications/")) return null;
      return rpcError(id, -32601, `Méthode inconnue : ${msg.method}`);
  }
}

/** Point d'entrée : vérifie le jeton (hash), puis traite la requête MCP. */
export async function serveAccountMcp(req: NextRequest, key: string): Promise<NextResponse> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  const unauthorized = () =>
    NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Jeton d'accès invalide ou révoqué." } }, { status: 401, headers: H });
  if (!secret || !looksLikeMcpKey(key)) return unauthorized();

  const supabase = (await createClient()) as any;
  const { data: v } = await supabase.rpc("account_mcp_verify_server", { p_secret: secret, p_hash: hashMcpKey(key) });
  if (!v?.success || !v.owner_email) return unauthorized();
  const owner: Owner = { email: String(v.owner_email).toLowerCase() };

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json(rpcError(null, -32700, "JSON invalide"), { status: 400, headers: H });
  }
  const messages: any[] = Array.isArray(body) ? body : [body];
  if (messages.length > 20) return NextResponse.json(rpcError(null, -32600, "Trop de messages"), { status: 400, headers: H });

  const out: object[] = [];
  for (const m of messages) {
    const r = await handle(m, owner, supabase, secret);
    if (r) out.push(r);
  }
  if (out.length === 0) return new NextResponse(null, { status: 202, headers: H });
  return NextResponse.json(Array.isArray(body) ? out : out[0], { headers: H });
}
