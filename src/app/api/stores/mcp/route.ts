import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { generateMcpKey, hashMcpKey } from "@/server/mcp/keys";
import { MCP_TOOLS } from "@/server/mcp/registry";

export const dynamic = "force-dynamic";

const MANAGERS = ["owner", "admin", "manager"];
const noStore = { "Cache-Control": "no-store" };

function toolCatalog() {
  return MCP_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, area: t.area, write: t.write }));
}

/** État du connecteur Claude de la boutique (jamais la clé elle-même : seul son hash existe en base). */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const { data } = await (a.supabase as any).rpc("mcp_key_status_server", { p_secret: a.secret, p_slug: store });
  return NextResponse.json({ success: true, status: data || { enabled: false }, tools: toolCatalog(), origin: req.nextUrl.origin }, { headers: noStore });
}

/** Actions : enable / regenerate (nouvelle clé, affichée une seule fois), mode (read|write), disable. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || "");
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const supabase = a.supabase as any;
  const mode = body.mode === "write" ? "write" : "read";

  if (body.action === "enable" || body.action === "regenerate") {
    const key = generateMcpKey();
    const { data, error } = await supabase.rpc("mcp_key_set_server", { p_secret: a.secret, p_slug: store, p_hash: hashMcpKey(key), p_mode: mode });
    if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Création de la clé impossible." }, { status: 500 });
    return NextResponse.json({ success: true, key, url: `${req.nextUrl.origin}/api/mcp/${store.replace(/[^a-z0-9-]/gi, "")}/${key}` }, { headers: noStore });
  }
  if (body.action === "mode") {
    const { data } = await supabase.rpc("mcp_key_mode_server", { p_secret: a.secret, p_slug: store, p_mode: mode });
    if (!data?.success) return NextResponse.json({ success: false, error: "Activez d'abord le connecteur." }, { status: 400 });
    return NextResponse.json({ success: true, mode }, { headers: noStore });
  }
  if (body.action === "disable") {
    const { data } = await supabase.rpc("mcp_key_revoke_server", { p_secret: a.secret, p_slug: store });
    return NextResponse.json({ success: !!data?.success }, { headers: noStore });
  }
  return NextResponse.json({ success: false, error: "Action inconnue." }, { status: 400 });
}
