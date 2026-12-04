-- Les deux fonctions utilisées par les règles d'accès (RLS) ne dépendent plus du chemin de recherche de l'appelant.
-- Elles restent appelables : elles ne lisent que l'identité de la session (auth.uid / jeton) et renvoient faux ou vide sans connexion.
alter function public.is_store_admin(uuid) set search_path = public, pg_temp;
alter function public.get_auth_team_member(uuid) set search_path = public, pg_temp;
