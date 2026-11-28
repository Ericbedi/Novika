import { NextRequest } from "next/server";
import { methodNotAllowed, serveMcp } from "@/server/mcp/serve";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Serveur MCP d'une boutique : https://…/api/mcp/{boutique}/{clé} (à coller dans Claude → Connecteurs). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ store: string; key: string }> }) {
  const { store, key } = await ctx.params;
  return serveMcp(req, store, key);
}
export const GET = async () => methodNotAllowed();
export const DELETE = async () => methodNotAllowed();
