import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { getAccountingStart, clampFrom } from "@/server/finance/accounting-start";

export const dynamic = "force-dynamic";

const ALLOWED = ["owner", "admin", "manager"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Livre des comptes : un jour par ligne, à partir des commandes livrées et des dépenses. Réservé à la direction. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const store = sp.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const today = new Date().toISOString().slice(0, 10);
  const from = DATE.test(sp.get("from") || "") ? sp.get("from")! : today;
  const to = DATE.test(sp.get("to") || "") ? sp.get("to")! : today;
  const start = await getAccountingStart(store);
  const fromClamped = clampFrom(from, start);
  const { data, error } = await (a.supabase as any).rpc("ledger_server", { p_secret: a.secret, p_slug: store, p_from: fromClamped, p_to: to });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  return NextResponse.json({ success: true, days: data.days, remittances: data.remittances });
}
