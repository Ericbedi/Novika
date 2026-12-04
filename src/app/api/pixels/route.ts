import { NextRequest, NextResponse } from "next/server";
import { loadPixelConfig, savePixelConfig } from "@/server/meta/pixel-config";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { authorizeShop } from "@/server/auth/shop-access";
import {
  metaPixelsStore,
  validatePixelId,
  canAddPixel,
  ShopPixel,
} from "@/lib/meta-pixels";
import { canManagePixels, canViewPixels } from "@/config/permissions";
import { UserRole } from "@/server/data/types";

// Rôle lu depuis la session signée (jamais depuis un en-tête que le navigateur peut forger)
async function getUserRole(req: NextRequest): Promise<UserRole> {
  const auth = await getAuthFromRequest(req);
  const r = auth?.role;
  if (r === "owner" || r === "admin" || r === "manager" || r === "closer" || r === "rider" || r === "agency") return r as UserRole;
  return "none" as UserRole;
}

// GET /api/pixels?store=<storeSlug>
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const storeSlug = searchParams.get("store") || "kelio";
    const role = await getUserRole(req);
    // Configuration enregistrée en base (plus de pixels perdus à chaque mise à jour du site)
    await loadPixelConfig(storeSlug);

    if (!canViewPixels(role)) {
      // Vitrine publique : seuls les identifiants des pixels actifs (nécessaires au suivi des pubs), sans journal ni réglages internes
      const publicPixels = metaPixelsStore
        .getPixels(storeSlug, false)
        .filter((p) => p.isActive)
        .map((p) => ({ id: p.id, pixelId: p.pixelId, isActive: true, applyToAllProducts: p.applyToAllProducts, productIds: p.productIds, capiTrigger: p.capiTrigger }));
      return NextResponse.json({ success: true, storeSlug, pixels: publicPixels, settings: metaPixelsStore.getSettings(storeSlug), canManage: false });
    }

    const pixels = metaPixelsStore.getPixels(storeSlug, true);
    const settings = metaPixelsStore.getSettings(storeSlug);
    const auditLogs = metaPixelsStore.getAuditLogs(storeSlug);

    return NextResponse.json({
      success: true,
      storeSlug,
      pixels,
      settings,
      auditLogs,
      canManage: canManagePixels(role),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

// POST /api/pixels
export async function POST(req: NextRequest) {
  try {
    const role = await getUserRole(req);
    if (!canManagePixels(role)) {
      return NextResponse.json(
        { error: "Accès refusé : Seuls les administrateurs peuvent ajouter un pixel." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const access = await authorizeShop(req, String(body?.storeSlug || ""));
    if (!access.ok) return access.res;
    const {
      storeSlug,
      name,
      pixelId,
      isActive = true,
      applyToAllProducts = true,
      productIds = [],
      capiEnabled = false,
      capiToken,
      capiTrigger = "on_order",
      testEventCode,
    } = body;

    if (!storeSlug || !name || !pixelId) {
      return NextResponse.json(
        { error: "Champs obligatoires manquants (nom, identifiant de pixel)." },
        { status: 400 }
      );
    }

    // 1. Validation de l'ID (15-16 chiffres uniquement)
    const val = validatePixelId(pixelId);
    if (!val.isValid) {
      return NextResponse.json({ error: val.error }, { status: 400 });
    }

    // 2. Vérification de la limite de 3 pixels et des doublons côté serveur
    await loadPixelConfig(storeSlug);
    const current = metaPixelsStore.getPixels(storeSlug, false);
    const check = canAddPixel(current, pixelId);
    if (!check.allowed) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const result = metaPixelsStore.addPixel(
      storeSlug,
      {
        name: name.trim(),
        pixelId: pixelId.trim(),
        isActive: Boolean(isActive),
        applyToAllProducts: Boolean(applyToAllProducts),
        productIds: Array.isArray(productIds) ? productIds : [],
        capiEnabled: Boolean(capiEnabled),
        capiToken: capiToken?.trim() || undefined,
        capiTrigger: capiTrigger === "on_delivery" ? "on_delivery" : "on_order",
        testEventCode: testEventCode?.trim() || undefined,
      },
      `${role} (API)`
    );

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    await savePixelConfig(storeSlug);

    return NextResponse.json({
      success: true,
      pixel: result.pixel,
      message: "Pixel Meta ajouté avec succès.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

// PUT /api/pixels
export async function PUT(req: NextRequest) {
  try {
    const role = await getUserRole(req);
    if (!canManagePixels(role)) {
      return NextResponse.json(
        { error: "Accès refusé : Seuls les administrateurs peuvent modifier un pixel." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { storeSlug, id, updates, settingsUpdate } = body;

    if (!storeSlug) {
      return NextResponse.json({ error: "Boutique requise." }, { status: 400 });
    }
    const access = await authorizeShop(req, String(storeSlug));
    if (!access.ok) return access.res;

    await loadPixelConfig(storeSlug);
    // Mise à jour des paramètres globaux de la boutique (ex: orderEventToSend)
    if (settingsUpdate) {
      const okWhen = (v: unknown) => v === "on_order" || v === "on_delivery" || v === "lead_only" || v === "order_and_delivery";
      const pe = settingsUpdate.paymentEvents && typeof settingsUpdate.paymentEvents === "object" ? settingsUpdate.paymentEvents : null;
      const paymentEvents = pe
        ? {
            ...(okWhen(pe.prepaid) ? { prepaid: pe.prepaid } : {}),
            ...(okWhen(pe.cod) ? { cod: pe.cod } : {}),
          }
        : undefined;
      const s = metaPixelsStore.updateSettings(
        storeSlug,
        settingsUpdate.orderEventToSend === "Lead" ? "Lead" : settingsUpdate.orderEventToSend === "Purchase" ? "Purchase" : undefined,
        paymentEvents
      );
      await savePixelConfig(storeSlug);
      return NextResponse.json({ success: true, settings: s });
    }

    if (!id || !updates) {
      return NextResponse.json({ error: "Identifiant interne du pixel et mises à jour requis." }, { status: 400 });
    }

    const res = metaPixelsStore.updatePixel(storeSlug, id, updates, `${role} (API)`);
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    await savePixelConfig(storeSlug);

    return NextResponse.json({
      success: true,
      pixel: res.pixel,
      message: "Pixel Meta mis à jour.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}

// DELETE /api/pixels?id=<pixelIdInternal>&store=<storeSlug>
export async function DELETE(req: NextRequest) {
  try {
    const role = await getUserRole(req);
    if (!canManagePixels(role)) {
      return NextResponse.json(
        { error: "Accès refusé : Seuls les administrateurs peuvent supprimer un pixel." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const storeSlug = searchParams.get("store") || "kelio";
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Identifiant du pixel requis." }, { status: 400 });
    }
    const access = await authorizeShop(req, storeSlug);
    if (!access.ok) return access.res;

    await loadPixelConfig(storeSlug);
    const res = metaPixelsStore.deletePixel(storeSlug, id, `${role} (API)`);
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    await savePixelConfig(storeSlug);

    return NextResponse.json({
      success: true,
      message: "Pixel supprimé avec succès.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
  }
}
