-- Harden RLS policies for Supabase Data API usage.
-- Goal:
-- - Public data (AppDatabase/Page/PublicPage): SELECT for everyone, mutations for app admins only
-- - Private data (PrivatePage): read/write for app admins only

-- 1) Admin registry (by auth.uid()).
CREATE TABLE IF NOT EXISTS public.app_admins (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_admins FORCE ROW LEVEL SECURITY;

-- 2) Stable helper to avoid policy recursion and keep app_admins hidden.
-- SECURITY DEFINER is safe here because it only checks auth.uid() (no arbitrary input).
CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_admins a
    WHERE a.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_app_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_app_admin() TO anon, authenticated;

-- 3) Ensure RLS is enabled on all app tables.
ALTER TABLE "AppDatabase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Page" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicPage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrivatePage" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "AppDatabase" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Page" FORCE ROW LEVEL SECURITY;
ALTER TABLE "PublicPage" FORCE ROW LEVEL SECURITY;
ALTER TABLE "PrivatePage" FORCE ROW LEVEL SECURITY;

-- 4) Drop legacy permissive policies (created by older migrations).
DROP POLICY IF EXISTS "data_api_all_AppDatabase" ON "AppDatabase";
DROP POLICY IF EXISTS "data_api_all_Page" ON "Page";
DROP POLICY IF EXISTS "data_api_all_PublicPage" ON "PublicPage";
DROP POLICY IF EXISTS "data_api_all_PrivatePage" ON "PrivatePage";

-- 5) Public tables: anyone can read, only admins can mutate.
-- AppDatabase
DROP POLICY IF EXISTS "appdatabase_read" ON "AppDatabase";
DROP POLICY IF EXISTS "appdatabase_insert_admin" ON "AppDatabase";
DROP POLICY IF EXISTS "appdatabase_update_admin" ON "AppDatabase";
DROP POLICY IF EXISTS "appdatabase_delete_admin" ON "AppDatabase";

CREATE POLICY "appdatabase_read"
ON "AppDatabase"
FOR SELECT
USING (true);

CREATE POLICY "appdatabase_insert_admin"
ON "AppDatabase"
FOR INSERT
WITH CHECK (public.is_app_admin());

CREATE POLICY "appdatabase_update_admin"
ON "AppDatabase"
FOR UPDATE
USING (public.is_app_admin())
WITH CHECK (public.is_app_admin());

CREATE POLICY "appdatabase_delete_admin"
ON "AppDatabase"
FOR DELETE
USING (public.is_app_admin());

-- Page
DROP POLICY IF EXISTS "page_read" ON "Page";
DROP POLICY IF EXISTS "page_insert_admin" ON "Page";
DROP POLICY IF EXISTS "page_update_admin" ON "Page";
DROP POLICY IF EXISTS "page_delete_admin" ON "Page";

CREATE POLICY "page_read"
ON "Page"
FOR SELECT
USING (true);

CREATE POLICY "page_insert_admin"
ON "Page"
FOR INSERT
WITH CHECK (public.is_app_admin());

CREATE POLICY "page_update_admin"
ON "Page"
FOR UPDATE
USING (public.is_app_admin())
WITH CHECK (public.is_app_admin());

CREATE POLICY "page_delete_admin"
ON "Page"
FOR DELETE
USING (public.is_app_admin());

-- PublicPage
DROP POLICY IF EXISTS "publicpage_read" ON "PublicPage";
DROP POLICY IF EXISTS "publicpage_insert_admin" ON "PublicPage";
DROP POLICY IF EXISTS "publicpage_update_admin" ON "PublicPage";
DROP POLICY IF EXISTS "publicpage_delete_admin" ON "PublicPage";

CREATE POLICY "publicpage_read"
ON "PublicPage"
FOR SELECT
USING (true);

CREATE POLICY "publicpage_insert_admin"
ON "PublicPage"
FOR INSERT
WITH CHECK (public.is_app_admin());

CREATE POLICY "publicpage_update_admin"
ON "PublicPage"
FOR UPDATE
USING (public.is_app_admin())
WITH CHECK (public.is_app_admin());

CREATE POLICY "publicpage_delete_admin"
ON "PublicPage"
FOR DELETE
USING (public.is_app_admin());

-- 6) Private tables: admins only (read/write).
DROP POLICY IF EXISTS "privatepage_read_admin" ON "PrivatePage";
DROP POLICY IF EXISTS "privatepage_insert_admin" ON "PrivatePage";
DROP POLICY IF EXISTS "privatepage_update_admin" ON "PrivatePage";
DROP POLICY IF EXISTS "privatepage_delete_admin" ON "PrivatePage";

CREATE POLICY "privatepage_read_admin"
ON "PrivatePage"
FOR SELECT
USING (public.is_app_admin());

CREATE POLICY "privatepage_insert_admin"
ON "PrivatePage"
FOR INSERT
WITH CHECK (public.is_app_admin());

CREATE POLICY "privatepage_update_admin"
ON "PrivatePage"
FOR UPDATE
USING (public.is_app_admin())
WITH CHECK (public.is_app_admin());

CREATE POLICY "privatepage_delete_admin"
ON "PrivatePage"
FOR DELETE
USING (public.is_app_admin());

