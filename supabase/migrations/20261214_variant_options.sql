-- Options structurées des variantes (Couleur, Taille…) + exposition de toutes les variantes d'un produit.
ALTER TABLE public.variants ADD COLUMN IF NOT EXISTS option_values jsonb;

CREATE OR REPLACE VIEW public.product_availability AS
 SELECT p.id AS product_id,
    p.store_id AS shop_id,
    s.slug AS shop_slug,
    p.title AS name,
    p.slug,
    p.description,
    p.category,
    p.sale_price,
    p.compare_at_price,
    p.status,
    p.published_to_storefront,
    p.deleted_at,
        CASE
            WHEN _stock_initialized(p.id) THEN p.stock_qty
            ELSE COALESCE(sl.available_stock, 0)
        END AS available_stock,
        CASE
            WHEN _stock_initialized(p.id) THEN p.stock_qty
            ELSE COALESCE(sl.physical_stock, 0)
        END AS physical_stock,
    v.id AS variant_id,
    v.title AS variant_title,
    pm.media_url AS image_url,
    p.legacy_id,
    p.short_code,
    _stock_initialized(p.id) AS stock_tracked,
    v.price AS variant_price,
    v.image_url AS variant_image,
    v.option_values AS variant_options
   FROM products p
     JOIN shops s ON p.store_id = s.id
     LEFT JOIN stock_levels sl ON p.id = sl.product_id
     LEFT JOIN variants v ON p.id = v.product_id
     LEFT JOIN product_media pm ON p.id = pm.product_id AND pm."position" = 0
  WHERE p.status = 'active'::product_status_type AND (p.published_to_storefront = true OR p.published_to_storefront IS NULL) AND p.deleted_at IS NULL;

-- La publication enregistre les options de chaque variante
DO $mig$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.sync_products_to_supabase'::regproc);
  IF position(E'cost_price,\n              image_url\n            ) VALUES (' in d) = 0
     OR position(E'v_var_item->>''image''\n            ) RETURNING' in d) = 0 THEN
    RAISE EXCEPTION 'motif introuvable';
  END IF;
  d := replace(d, E'cost_price,\n              image_url\n            ) VALUES (', E'cost_price,\n              image_url,\n              option_values\n            ) VALUES (');
  d := replace(d, E'v_var_item->>''image''\n            ) RETURNING', E'v_var_item->>''image'',\n              v_var_item->''optionValues''\n            ) RETURNING');
  EXECUTE d;
END
$mig$;
