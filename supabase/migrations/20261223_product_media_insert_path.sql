-- Les images ne sont déposées que par les routes serveur d'upload, qui nomment toujours le fichier
-- <boutique>/med_<horodatage>_<aléa>.<ext>. L'insertion anonyme est limitée à ce format précis
-- (le bucket impose déjà 8 Mo et les types jpeg/png/webp/gif ; aucune mise à jour ni suppression anonyme).
drop policy if exists product_media_insert on storage.objects;
create policy product_media_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'product-media'
    and name ~ '^[A-Za-z0-9-]{1,60}/med_[0-9]{10,16}_[a-z0-9]{1,12}\.(jpg|png|webp|gif)$'
  );
