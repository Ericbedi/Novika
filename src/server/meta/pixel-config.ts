import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { metaPixelsStore, type ShopPixel, type StorePixelSettings, type PixelAuditLog } from "@/lib/meta-pixels";

type PixelConfig = { pixels?: ShopPixel[]; settings?: StorePixelSettings; audit?: PixelAuditLog[] };

/** Lit la configuration des pixels d'une boutique (base de données) et la charge en mémoire. */
export async function loadPixelConfig(storeSlug: string): Promise<PixelConfig | null> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return null;
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).rpc("pixel_config_get_server", { p_secret: secret, p_slug: storeSlug });
    const cfg = (data && typeof data === "object" ? data : {}) as PixelConfig;
    metaPixelsStore.hydrate(storeSlug, cfg);
    return cfg;
  } catch {
    return null;
  }
}

/** Enregistre en base l'état actuel des pixels d'une boutique. */
export async function savePixelConfig(storeSlug: string): Promise<boolean> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return false;
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).rpc("pixel_config_set_server", {
      p_secret: secret,
      p_slug: storeSlug,
      p_data: metaPixelsStore.snapshot(storeSlug),
    });
    return data === true;
  } catch {
    return false;
  }
}
