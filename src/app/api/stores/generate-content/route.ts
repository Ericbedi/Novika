import { NextRequest, NextResponse } from "next/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { AI_CONFIG, getGeminiApiKey } from "@/config/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface HomeTexts {
  heroHeadline: string;
  heroSubheadline: string;
  heroCta: string;
  announcement: string;
  benefits: { title: string; description: string }[];
  featuredTitle: string;
  storyTitle: string;
  storyText: string;
  footerTagline: string;
}

interface Content {
  tagline: string;
  shopDescription: string;
  productTitle: string;
  shortDescription: string;
  bullets: string[];
  home: HomeTexts;
  aiUsed: boolean;
}

function capitalize(s: string): string {
  const t = s.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** Texte sobre sans promesse inventée, utilisé quand l'IA n'est pas disponible. */
function fallbackContent(name: string, what: string, city: string): Content {
  const w = what.trim().replace(/^(des|du|de la|de l'|les|la|le|l')\s*/i, "") || what.trim();
  const product = capitalize(w);
  return {
    tagline: `${product} livrés chez vous${city ? " à " + city : ""}, paiement à la livraison`,
    shopDescription: `${name} vous propose ${what.trim()}. Commandez en ligne et payez en espèces à la réception de votre colis.`,
    productTitle: product,
    shortDescription: `${product} proposés par ${name}. Vous commandez en quelques secondes et vous payez uniquement à la livraison.`,
    bullets: ["Paiement à la livraison", "Commande simple en quelques secondes", "Livraison à domicile", "Service client joignable sur WhatsApp"],
    home: {
      heroHeadline: `${product} livrés chez vous`.slice(0, 70),
      heroSubheadline: `Commandez en ligne chez ${name} et payez à la livraison.`,
      heroCta: "Commander maintenant",
      announcement: "Paiement à la livraison",
      benefits: [
        { title: "Paiement à la livraison", description: "Vous payez en espèces quand vous recevez votre commande." },
        { title: "Livraison à domicile", description: `Votre colis vous est livré${city ? " à " + city : ""}.` },
        { title: "Service client WhatsApp", description: "Une question ? Écrivez-nous directement sur WhatsApp." },
      ],
      featuredTitle: "Nos produits",
      storyTitle: `À propos de ${name}`,
      storyText: `${name} vous propose ${what.trim()}. Passez commande en quelques secondes, nous vous rappelons pour confirmer la livraison.`,
      footerTagline: `${name} : ${what.trim()}`.slice(0, 120),
    },
    aiUsed: false,
  };
}

export async function POST(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").slice(0, 80);
  const what = String(body.what || "").slice(0, 500);
  const city = String(body.city || "").slice(0, 60);
  const imageB64 = typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/\w+;base64,/, "") : "";
  if (!name || !what) return NextResponse.json({ success: false, error: "Nom et activité requis." }, { status: 400 });

  const fallback = fallbackContent(name, what, city);
  let key = "";
  try {
    key = getGeminiApiKey();
  } catch {
    key = "";
  }
  if (!key) return NextResponse.json({ success: true, content: fallback });

  const prompt = `Tu écris pour une boutique en ligne francophone d'Afrique de l'Ouest (paiement à la livraison).
Boutique : « ${name} ». Ce qu'elle vend : « ${what} ».${imageB64 ? " Une photo du produit est jointe : décris uniquement ce qui est réellement visible." : ""}
Réponds UNIQUEMENT en JSON : {"tagline": "...", "shopDescription": "...", "productTitle": "...", "shortDescription": "...", "bullets": ["...","...","...","..."],
"home": {"heroHeadline": "...", "heroSubheadline": "...", "heroCta": "...", "announcement": "...", "benefits": [{"title": "...", "description": "..."},{"title": "...", "description": "..."},{"title": "...", "description": "..."}], "featuredTitle": "...", "storyTitle": "...", "storyText": "...", "footerTagline": "..."}}
Règles strictes : français simple et chaleureux ; tagline ≤ 70 caractères ; shopDescription ≤ 200 caractères ; productTitle ≤ 70 caractères ; shortDescription 2 à 3 phrases ; 4 puces courtes.
Page d'accueil : heroHeadline ≤ 60 caractères ; heroSubheadline ≤ 130 caractères ; heroCta ≤ 24 caractères (verbe d'action) ; announcement ≤ 70 caractères ; 3 avantages (title ≤ 30, description ≤ 90) ; featuredTitle ≤ 35 ; storyTitle ≤ 50 ; storyText 2 à 3 phrases ; footerTagline ≤ 100.
Les avantages ne peuvent porter que sur : le paiement à la livraison, la livraison à domicile, le contact par WhatsApp, et ce qui est visible sur la photo ou écrit dans la description du vendeur. Aucun délai, aucune garantie, aucun retour, aucune gratuité.
Interdit : inventer un prix, une promotion, un avis client, une certification, un chiffre de ventes, un effet médical ou une matière non visible.`;

  try {
    const parts: Record<string, unknown>[] = [{ text: prompt }];
    if (imageB64) parts.push({ inline_data: { mime_type: "image/jpeg", data: imageB64 } });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 22000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${AI_CONFIG.DEFAULT_MODEL}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.6 } }),
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return NextResponse.json({ success: true, content: fallback });
    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const j = JSON.parse(text);
    const bullets = Array.isArray(j.bullets) ? j.bullets.map((b: unknown) => String(b).slice(0, 90)).filter(Boolean).slice(0, 4) : [];
    const hj = (j.home && typeof j.home === "object" ? j.home : {}) as Record<string, unknown>;
    const cut = (v: unknown, fb: string, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : fb);
    const fh = fallback.home;
    const benefits = Array.isArray(hj.benefits)
      ? (hj.benefits as Record<string, unknown>[])
          .map((b, i) => ({ title: cut(b?.title, fh.benefits[i]?.title || "", 40), description: cut(b?.description, fh.benefits[i]?.description || "", 120) }))
          .filter((b) => b.title)
          .slice(0, 3)
      : [];
    const home: HomeTexts = {
      heroHeadline: cut(hj.heroHeadline, fh.heroHeadline, 80),
      heroSubheadline: cut(hj.heroSubheadline, fh.heroSubheadline, 170),
      heroCta: cut(hj.heroCta, fh.heroCta, 30),
      announcement: cut(hj.announcement, fh.announcement, 90),
      benefits: benefits.length === 3 ? benefits : fh.benefits,
      featuredTitle: cut(hj.featuredTitle, fh.featuredTitle, 45),
      storyTitle: cut(hj.storyTitle, fh.storyTitle, 60),
      storyText: cut(hj.storyText, fh.storyText, 450),
      footerTagline: cut(hj.footerTagline, fh.footerTagline, 120),
    };
    const content: Content = {
      tagline: String(j.tagline || fallback.tagline).slice(0, 90),
      shopDescription: String(j.shopDescription || fallback.shopDescription).slice(0, 260),
      productTitle: String(j.productTitle || fallback.productTitle).slice(0, 90),
      shortDescription: String(j.shortDescription || fallback.shortDescription).slice(0, 600),
      bullets: bullets.length ? bullets : fallback.bullets,
      home,
      aiUsed: true,
    };
    return NextResponse.json({ success: true, content });
  } catch {
    return NextResponse.json({ success: true, content: fallback });
  }
}
