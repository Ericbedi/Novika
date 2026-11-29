import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, shopSlug, userRole, count, details, timestamp } = body || {};

    const clean = (v: unknown) => String(v ?? "").replace(/[\r\n\u2028\u2029]+/g, " ").slice(0, 200);
    console.info(
      `[AUDIT] [${clean(timestamp) || new Date().toISOString()}] shop=${clean(shopSlug)} role=${clean(userRole)} action=${clean(action)} count=${clean(count)} details="${clean(details)}"`
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
