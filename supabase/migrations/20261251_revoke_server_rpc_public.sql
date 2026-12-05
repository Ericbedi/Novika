-- Fonctions de gestion réservées au backend (service role) : plus appelables par anon/authenticated.
revoke execute on function public.accounting_report_server(text, text, date, date) from public, anon, authenticated;
revoke execute on function public.ledger_server(text, text, date, date) from public, anon, authenticated;
revoke execute on function public.purchase_list_server(text, text) from public, anon, authenticated;
revoke execute on function public.purchase_add_server(text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.purchase_delete_server(text, text, uuid) from public, anon, authenticated;
grant execute on function public.accounting_report_server(text, text, date, date) to service_role;
grant execute on function public.ledger_server(text, text, date, date) to service_role;
grant execute on function public.purchase_list_server(text, text) to service_role;
grant execute on function public.purchase_add_server(text, text, jsonb) to service_role;
grant execute on function public.purchase_delete_server(text, text, uuid) to service_role;
