import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";
import { REVIEW_MAX_PHOTOS } from "@/lib/review-links";

export const dynamic = "force-dynamic";

/** Dépôt de l'avis : il reste « en attente » jusqu'à validation par la boutique. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const secret = process.env.PRODUCT_SYNC_SECRET;
  const token = String(body.token || "").replace(/[^a-f0-9]/gi, "").slice(0, 80);
  const rating = Math.round(Number(body.rating) || 0);
  const comment = String(body.comment || "").slice(0, 1000);
  const photos: string[] = (Array.isArray(body.photos) ? body.photos : [])
    .filter((u: unknown) => typeof u === "string" && /^https:\/\//.test(u) && u.includes("/storage/v1/object/public/review-media/"))
    .slice(0, REVIEW_MAX_PHOTOS);
  const audio = typeof body.audio === "string" && /^https:\/\//.test(body.audio) && body.audio.includes("/review-media/") ? body.audio : null;
  const productId = typeof body.productId === "string" && /^[0-9a-f-]{36}$/i.test(body.productId) ? body.productId : null;
  if (!secret || !token || rating < 1 || rating > 5) return NextResponse.json({ success: false, error: "Choisissez une note de 1 à 5." }, { status: 400 });

  const supabase = await createAdminClient();
  if (!(await allowRequest(supabase, `review-submit:ip:${clientIp(req)}`, 10, 600))) return NextResponse.json(TOO_MANY, { status: 429 });
  const { data, error } = await (supabase as any).rpc("review_submit_server", {
    p_secret: secret, p_token: token, p_rating: rating, p_comment: comment,
    p_photos: photos, p_audio: audio, p_product: productId,
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Envoi impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true });
}
