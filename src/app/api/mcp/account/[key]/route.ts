import { NextRequest, NextResponse } from "next/server";
import { serveAccountMcp } from "@/server/mcp/account";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Connecteur du compte : https://…/api/mcp/account/{jeton} (à coller dans Claude → Connecteurs). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  return serveAccountMcp(req, key);
}
export const GET = async () => NextResponse.json({ error: "Utilisez POST (protocole MCP)." }, { status: 405, headers: { Allow: "POST" } });
export const DELETE = async () => NextResponse.json({ error: "Utilisez POST (protocole MCP)." }, { status: 405, headers: { Allow: "POST" } });
