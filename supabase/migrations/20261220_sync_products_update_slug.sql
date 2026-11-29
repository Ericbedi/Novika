-- Correctif : quand le propriétaire change l'adresse (slug) ou la catégorie d'un produit dans l'admin,
-- la modification n'était pas répercutée dans la table publique products : la vitrine renvoyait une 404
-- aux visiteurs. _products_update_from_admin (appelée par sync_products_update_server) met désormais
-- aussi à jour slug et category.
CREATE OR REPLACE FUNCTION public._products_update_from_admin(p_shop_slug text, p_products jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE
  v_shop_id uuid; v_item jsonb; v_pid uuid; v_legacy text; v_slug text; v_status text;
  v_updated int := 0; v_img text; v_idx int; v_new_slug text; v_cat text;
BEGIN
  SELECT id INTO v_shop_id FROM shops WHERE slug = p_shop_slug LIMIT 1;
  IF v_shop_id IS NULL THEN RETURN 0; END IF;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_products) LOOP
    BEGIN
      v_pid := NULL;
      v_legacy := NULLIF(TRIM(COALESCE(v_item->>'id', '')), '');
      v_slug := NULLIF(TRIM(COALESCE(v_item->>'slug', '')), '');
      IF v_legacy IS NOT NULL THEN SELECT id INTO v_pid FROM products WHERE store_id = v_shop_id AND legacy_id = v_legacy LIMIT 1; END IF;
      IF v_pid IS NULL AND v_slug IS NOT NULL THEN SELECT id INTO v_pid FROM products WHERE store_id = v_shop_id AND slug = v_slug LIMIT 1; END IF;
      IF v_pid IS NULL THEN CONTINUE; END IF;

      -- Nouvelle adresse : celle du référencement (seo.slug) si présente, sinon le slug du produit.
      v_new_slug := lower(NULLIF(TRIM(COALESCE(NULLIF(v_item->'seo'->>'slug', ''), v_item->>'slug', '')), ''));
      IF v_new_slug IS NOT NULL AND (v_new_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
         OR EXISTS (SELECT 1 FROM products WHERE store_id = v_shop_id AND slug = v_new_slug AND id <> v_pid)) THEN
        v_new_slug := NULL; -- invalide ou déjà pris par un autre produit : on garde l'adresse actuelle
      END IF;
      v_cat := LEFT(NULLIF(TRIM(COALESCE(v_item->>'category', '')), ''), 100);

      v_status := lower(COALESCE(v_item->>'productStatus', v_item->>'status', 'active'));
      UPDATE products SET
        title = COALESCE(NULLIF(TRIM(COALESCE(v_item->>'title', v_item->>'name', '')), ''), title),
        description = COALESCE(v_item->>'description', description),
        slug = COALESCE(v_new_slug, slug),
        category = COALESCE(v_cat, category),
        sale_price = COALESCE(NULLIF(COALESCE(v_item->>'salePrice', v_item->>'price'), '')::int, sale_price),
        compare_at_price = NULLIF(v_item->>'compareAtPrice', '')::int,
        status = (CASE WHEN v_status = 'draft' THEN 'draft' WHEN v_status = 'archived' THEN 'archived' ELSE 'active' END)::product_status_type,
        published_to_storefront = (v_status NOT IN ('draft','archived') AND COALESCE(v_item->>'published_to_storefront', 'true') <> 'false' AND (v_item->>'deletedAt') IS NULL)
      WHERE id = v_pid;
      IF jsonb_typeof(v_item->'images') = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_item->'images') u WHERE u ~* '^https?://') THEN
        DELETE FROM product_media WHERE product_id = v_pid;
        v_idx := 0;
        FOR v_img IN SELECT jsonb_array_elements_text(v_item->'images') LOOP
          IF v_img ~* '^https?://' THEN
            INSERT INTO product_media(product_id, media_url, media_type, position, alt_text)
            VALUES (v_pid, TRIM(v_img), 'image', v_idx, COALESCE(v_item->>'title', v_item->>'name'));
            v_idx := v_idx + 1;
          END IF;
        END LOOP;
      END IF;
      v_updated := v_updated + 1;
    EXCEPTION WHEN OTHERS THEN CONTINUE;
    END;
  END LOOP;
  RETURN v_updated;
END;
$f$;

REVOKE ALL ON FUNCTION public._products_update_from_admin(text, jsonb) FROM public, anon, authenticated;
