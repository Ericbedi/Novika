-- Les fonctions d'enregistrement de l'accueil et des pages n'étaient pas appelables par le serveur (droit EXECUTE manquant),
-- ce qui faisait échouer « Enregistrer » dans Apparence. Elles restent protégées par le secret serveur.
GRANT EXECUTE ON FUNCTION public.shop_home_save_server(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_page_save_server(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_page_delete_server(text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_pages_list_server(text, text) TO anon, authenticated;
