import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { handleMcpMessage, rpcError, type McpContext } from "./handler";
import { hashMcpKey, looksLikeMcpKey } from "./keys";

export const MCP_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

const unauthorized = (why = "clé") => {
  console.log(`[mcp] 401 (${why})`);
  return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Clé d'accès invalide ou révoquée." } }, { status: 401, headers: MCP_HEADERS });
};

/** Point d'entrée commun : vérifie la clé de la boutique puis traite la requête MCP. */
export async function serveMcp(req: NextRequest, store: string, key: string): Promise<NextResponse> {
  const slug = (store || "").replace(/[^a-z0-9-]/gi, "");
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!slug || !secret || !looksLikeMcpKey(key)) return unauthorized(!secret ? "secret absent" : !slug ? "boutique" : "format de clé");

  const supabase = (await createClient()) as any;
  const call = (fn: string, args: Record<string, unknown>) => supabase.rpc(fn, { p_secret: secret, ...args });

  const { data: v } = await call("mcp_key_verify_server", { p_slug: slug, p_hash: hashMcpKey(key) });
  if (!v?.success) return unauthorized("clé inconnue");

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "JSON invalide"), { status: 400, headers: MCP_HEADERS });
  }

  const { data: shop } = await supabase.from("shops").select("name").eq("slug", slug).maybeSingle();
  const ctx: McpContext = { slug, mode: v.mode === "write" ? "write" : "read", rpc: call, storeName: shop?.name };

  const messages: any[] = Array.isArray(body) ? body : [body];
  if (messages.length > 20) return NextResponse.json(rpcError(null, -32600, "Trop de messages"), { status: 400, headers: MCP_HEADERS });
  console.log(`[mcp] ${slug} ${messages.map((m) => m?.method).join(",")}`);
  const out: object[] = [];
  for (const m of messages) {
    const r = await handleMcpMessage(m, ctx);
    if (r) out.push(r);
  }
  if (out.length === 0) return new NextResponse(null, { status: 202, headers: MCP_HEADERS });
  return NextResponse.json(Array.isArray(body) ? out : out[0], { headers: MCP_HEADERS });
}

export function methodNotAllowed() {
  return NextResponse.json({ error: "Utilisez POST (protocole MCP)." }, { status: 405, headers: { ...MCP_HEADERS, Allow: "POST" } });
}
