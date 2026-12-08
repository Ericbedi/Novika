-- Injoignable : la date de rappel est gardée (rappel automatique le lendemain).
-- Appliquée en base le 8 décembre 2026 : la fonction order_set_status_server garde scheduled_at
-- pour les statuts scheduled, postponed et unreachable (le reste met scheduled_at à null).
select 1;
