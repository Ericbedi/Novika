-- Trois statuts de traitement supplémentaires pour les closeuses.
alter type public.order_status add value if not exists 'no_answer';
alter type public.order_status add value if not exists 'duplicate';
alter type public.order_status add value if not exists 'variant_unavailable';
