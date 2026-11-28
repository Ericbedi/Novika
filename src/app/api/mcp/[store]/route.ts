import { NextRequest } from "next/server";
import { methodNotAllowed, serveMcp } from "@/server/mcp/serve";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Variante avec la clé dans l'en-tête Authorization: Bearer (pour les clients MCP qui le permettent). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ store: string }> }) {
  const { store } = await ctx.params;
  const key = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return serveMcp(req, store, key);
}
export const GET = async () => methodNotAllowed();
