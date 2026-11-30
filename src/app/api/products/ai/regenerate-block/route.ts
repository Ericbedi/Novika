import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { guardAi } from "@/server/auth/ai-guard";
import { AI_CONFIG, getGeminiApiKey } from "@/config/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TEXT_BLOCKS = [
  "problemAgitation",
  "solutionPresentation",
  "technicalSpecs",
  "objectionsHandling",
  "socialProof",
  "codReassurance",
  "offerAndPackaging",
  "callToAction",
] as const;

const Schema = z.object({
  blockKey: z.string(),
  currentContent: z.string().max(3000).default(""),
  customInstruction: z.string().max(400).optional(),
  productName: z.string().min(1).max(120),
  targetMarket: z.string().max(80).optional(),
  brandTone: z.string().max(80).optional(),
});

/** Réécrit un bloc de la fiche produit avec l'IA. Sans clé configurée, on le dit clairement : aucun faux texte n'est produit. */
export async function POST(req: NextRequest) {
  const guard = await guardAi(req);
  if (!guard.ok) return guard.res;

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message || "Données invalides." }, { status: 400 });
  }
  const d = parsed.data;
  if (!(TEXT_BLOCKS as readonly string[]).includes(d.blockKey)) {
    return NextResponse.json({ success: false, error: "Ce bloc se modifie à la main." }, { status: 400 });
  }

  let key = "";
  try {
    key = getGeminiApiKey();
  } catch {
    key = "";
  }
  if (!key) {
    return NextResponse.json(
      { success: false, error: "L'assistant IA n'est pas encore activé. Ajoutez la clé GEMINI_API_KEY dans les variables d'environnement Vercel." },
      { status: 503 }
    );
  }

  const prompt = `Tu réécris un paragraphe d'une fiche produit pour une boutique en ligne francophone d'Afrique de l'Ouest (paiement à la livraison).
Produit : « ${d.productName} ».${d.targetMarket ? ` Marché : ${d.targetMarket}.` : ""}${d.brandTone ? ` Ton : ${d.brandTone}.` : ""}
Paragraphe actuel : « ${d.currentContent || "(vide)"} »
${d.customInstruction ? `Consigne du vendeur : « ${d.customInstruction} »` : "Rends-le plus clair et plus convaincant sans changer le sens."}
Réponds UNIQUEMENT en JSON : {"text": "..."} avec un paragraphe de 2 à 4 phrases, en français simple.
Interdit : inventer un prix, une promotion, un avis client, un chiffre, une certification, une garantie, un effet médical ou toute information absente du paragraphe actuel.`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 22000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${AI_CONFIG.DEFAULT_MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.5 } }),
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return NextResponse.json({ success: false, error: "L'assistant IA est indisponible pour le moment. Réessayez." }, { status: 502 });
    const data = await res.json();
    const raw: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const text = String(JSON.parse(raw)?.text || "").trim().slice(0, 1200);
    if (!text) return NextResponse.json({ success: false, error: "L'assistant n'a rien proposé. Reformulez votre consigne." }, { status: 502 });
    return NextResponse.json({ success: true, blockKey: d.blockKey, regeneratedText: text });
  } catch {
    return NextResponse.json({ success: false, error: "L'assistant IA est indisponible pour le moment. Réessayez." }, { status: 502 });
  }
}
