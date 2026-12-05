import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { allowRequest, clientIp } from "@/server/rate-limit";
import { csvCell } from "@/lib/csv";

export const dynamic = "force-dynamic";

const HEADERS = ["N° commande", "Date", "Client", "Téléphone", "Pays", "Ville", "Adresse", "Produits", "Montant", "Devise", "Statut", "Closeuse", "Livreur"];

/** Flux CSV des commandes d'une boutique, lu par Google Sheets avec =IMPORTDATA(). Protégé par un jeton secret. */
export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").replace(/[^a-f0-9]/gi, "").slice(0, 80);
  if (token.length < 32) return new NextResponse("Jeton invalide", { status: 401 });
  const supabase = await createClient();
  if (!(await allowRequest(supabase, `feed:ip:${clientIp(req)}`, 60, 600))) {
    return new NextResponse("Trop de demandes", { status: 429 });
  }
  const { data, error } = await (supabase as any).rpc("orders_feed_server", { p_token: token });
  if (error) return new NextResponse("Lecture impossible", { status: 500 });
  if (!data?.success) return new NextResponse("Jeton invalide", { status: 401 });
  const rows: Record<string, unknown>[] = data.rows || [];
  const lines = [HEADERS, ...rows.map((r) => [
    r.order_number, r.created_at, r.customer, r.phone, r.country, r.city, r.address, r.products, r.total, r.currency, r.status, r.closer, r.rider,
  ])].map((l) => l.map(csvCell).join(","));
  return new NextResponse(lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" },
  });
}
