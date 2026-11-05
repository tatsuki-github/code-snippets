-- The technical Auth account receives only Storage access, not knowledge DB
-- membership. Its app_metadata can be assigned only by the Auth administrator.
-- Vanilla Postgres test databases do not install the Supabase Storage schemas.
do $$ begin
 if to_regclass('storage.objects') is not null then
  execute $policy$create policy knowledge_storage_signer_read on storage.objects
   for select to authenticated using(bucket_id='knowledge-private'
    and (auth.jwt()->'app_metadata'->>'knowledge_storage_signer')='true')$policy$;
 end if;
end $$;
