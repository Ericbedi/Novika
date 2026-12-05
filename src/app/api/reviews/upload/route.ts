import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";
import { REVIEW_AUDIO_TYPES, REVIEW_MAX_BYTES, REVIEW_PHOTO_TYPES } from "@/lib/review-links";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav",
};

/** Photo ou vocal d'avis : seulement avec un lien d'avis valide et non utilisé. */
export async function POST(req: NextRequest) {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") || "").replace(/[^a-f0-9]/gi, "").slice(0, 80);
  const file = form?.get("file");
  if (!secret || !token || !(file instanceof File)) return NextResponse.json({ success: false, error: "Fichier ou lien manquant." }, { status: 400 });
  if (file.size <= 0 || file.size > REVIEW_MAX_BYTES) return NextResponse.json({ success: false, error: "Fichier trop lourd (8 Mo maximum)." }, { status: 413 });
  const type = file.type.split(";")[0];
  const isPhoto = (REVIEW_PHOTO_TYPES as readonly string[]).includes(type);
  const isAudio = (REVIEW_AUDIO_TYPES as readonly string[]).includes(type);
  if (!isPhoto && !isAudio) return NextResponse.json({ success: false, error: "Format non accepté." }, { status: 415 });

  const supabase = await createAdminClient();
  if (!(await allowRequest(supabase, `review-upload:ip:${clientIp(req)}`, 40, 600))) return NextResponse.json(TOO_MANY, { status: 429 });
  const { data: link, error: linkErr } = await (supabase as any).rpc("review_link_get_server", { p_secret: secret, p_token: token });
  if (linkErr || !link?.success || link.used || link.expired) return NextResponse.json({ success: false, error: "Ce lien d'avis n'est plus valable." }, { status: 403 });

  const path = `reviews/${randomUUID()}.${EXT[type]}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await (supabase as any).storage.from("review-media").upload(path, bytes, { contentType: type, upsert: false });
  if (error) return NextResponse.json({ success: false, error: "Envoi impossible. Réessayez." }, { status: 500 });
  const url = (supabase as any).storage.from("review-media").getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ success: true, url, kind: isPhoto ? "photo" : "audio" });
}
