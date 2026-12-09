-- La fonction push_subscribe_server met à jour la colonne is_active, qui n'existait pas :
-- aucun appareil ne pouvait donc s'enregistrer pour les alertes. Ajout de la colonne (appliqué le 9 décembre 2026).
alter table public.push_subscriptions add column if not exists is_active boolean not null default true;
