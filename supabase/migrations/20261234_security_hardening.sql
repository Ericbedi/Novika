-- Audit sécurité : les statistiques de vitrine étaient exécutables par tout compte connecté
-- sans vérifier que la boutique lui appartient (fuite de données entre boutiques).
-- Aucune route de l'application ne les appelle : on les retire aux rôles publics et connectés.
REVOKE ALL ON FUNCTION public.get_storefront_funnel_stats(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_storefront_live_metrics(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_storefront_market_stats(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_storefront_funnel_stats(uuid, text, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_storefront_live_metrics(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_storefront_market_stats(uuid, text) TO service_role;
