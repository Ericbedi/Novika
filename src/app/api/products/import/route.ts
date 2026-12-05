import { NextRequest, NextResponse } from "next/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { canImportProducts } from "@/config/permissions";
import { executeAutoCsvImport } from "@/lib/csv-import-engine";
import { UserRole } from "@/server/data/types";
import { logAuthAudit } from "@/lib/audit-auth";
import { createClient } from "@/lib/supabase/server";
import { applyUpdateToExisting } from "@/server/products/update-existing-prices";
import { insertCopyOfProduct, isCopySlug } from "@/server/products/insert-copies";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      csvContent,
      fileName = "import.csv",
      fileSizeBytes = 0,
      storeSlug,
      existingProducts = [],
      duplicateStrategy = "skip",
      currency = "XOF",
    } = body;

    // 1. Vérification stricte des permissions (Admin et Co-admin uniquement)
    const userRole = ((await getAuthFromRequest(req))?.role || "none") as UserRole;
    if (!canImportProducts(userRole)) {
      logAuthAudit({
        event: "unauthorized_access",
        details: `Tentative non autorisée d'importation CSV par le rôle '${userRole}'`,
        ip: req.headers.get("x-forwarded-for") || undefined,
        userAgent: req.headers.get("user-agent") || undefined,
      });

      return NextResponse.json(
        {
          error: "Accès refusé. L'importation de produits est réservée à l'administrateur de la boutique.",
          code: "FORBIDDEN",
        },
        { status: 403 }
      );
    }

    if (!csvContent || typeof csvContent !== "string") {
      return NextResponse.json(
        { error: "Contenu CSV requis.", code: "INVALID_PAYLOAD" },
        { status: 400 }
      );
    }

    // 2. Limite de taille de fichier (20 Mo)
    if (fileSizeBytes > 20 * 1024 * 1024 || csvContent.length > 25 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Le fichier dépasse la taille maximale autorisée de 20 Mo.", code: "FILE_TOO_LARGE" },
        { status: 400 }
      );
    }

    // 3. Exécution de l'import
    const report = await executeAutoCsvImport({
      csvContent,
      fileName,
      fileSizeBytes: fileSizeBytes || new Blob([csvContent]).size,
      storeSlug: storeSlug || "kelio",
      userRole,
      existingProducts,
      duplicateStrategy,
      currency,
    });

    // 4. Persistance directe dans Supabase (Prompt 17-O)
    const allImported: any[] = report?.importedProducts || [];
    // Les copies (mode « Créer une copie distincte ») sont insérées à part : l'ancienne fiche reste intacte
    const copies = duplicateStrategy === "copy" ? allImported.filter((p: any) => isCopySlug(p.slug)) : [];
    const regular = allImported.filter((p: any) => !copies.includes(p));
    if (copies.length > 0) {
      try {
        const supabase = await createClient();
        for (const c of copies) await insertCopyOfProduct(supabase, storeSlug || "kelio", c);
      } catch (copyErr) {
        console.warn("[CSV Import] Copies non créées:", copyErr);
      }
    }
    if (regular.length > 0) {
      try {
        const supabase = await createClient();
        await (supabase as any).rpc("sync_products_to_supabase", {
          p_shop_slug: storeSlug || "kelio",
          p_products: regular,
        });
      } catch (dbSyncErr) {
        console.warn("[CSV Import] Note: Écriture Supabase asynchrone / hors ligne:", dbSyncErr);
      }
    }

    // 5. Mode « Mettre à jour » : les produits existants reçoivent les nouveaux prix et variantes
    if (duplicateStrategy === "update" && report?.importedProducts && report.importedProducts.length > 0) {
      try {
        const supabase = await createClient();
        await applyUpdateToExisting(supabase, storeSlug || "kelio", report.importedProducts);
      } catch (updErr) {
        console.warn("[CSV Import] Mise à jour des produits existants échouée:", updErr);
      }
    }

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("[CSV Import API] Erreur:", error);
    return NextResponse.json(
      {
        error: error.message || "Erreur lors de l'importation du fichier CSV.",
        code: "IMPORT_FAILED",
      },
      { status: 500 }
    );
  }
}
