-- TanggalTua Fase 2 — Migration 0002: Strict RLS Policies & PII-Free Public Views
-- Aligns with PRD Sections 6.4, 7.1, 7.2 and locks down raw PII tables.

-- 1. Enable Row Level Security on all 7 domain tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crowd_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;

-- 2. Admin check helper (SECURITY DEFINER avoids recursive RLS reads on profiles)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_banned = false
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 3. Lock down raw table privileges:
--    - Zero anon access on raw tables (public reads go strictly through PII-free views)
--    - Zero direct client INSERT/UPDATE/DELETE/TRUNCATE (writes go through SECURITY DEFINER RPCs)
REVOKE ALL ON TABLE
  public.profiles,
  public.places,
  public.menu_items,
  public.price_entries,
  public.reviews,
  public.crowd_reports,
  public.moderation_reports
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.profiles,
  public.places,
  public.menu_items,
  public.price_entries,
  public.reviews,
  public.crowd_reports,
  public.moderation_reports
TO authenticated;

-- 4. Strict owner-or-admin SELECT policies on raw tables (TO authenticated only)
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "places_select_own_or_admin" ON public.places;
CREATE POLICY "places_select_own_or_admin"
  ON public.places
  FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by OR public.is_admin());

DROP POLICY IF EXISTS "menu_items_select_own_or_admin" ON public.menu_items;
CREATE POLICY "menu_items_select_own_or_admin"
  ON public.menu_items
  FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by OR public.is_admin());

DROP POLICY IF EXISTS "price_entries_select_own_or_admin" ON public.price_entries;
CREATE POLICY "price_entries_select_own_or_admin"
  ON public.price_entries
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "reviews_select_own_or_admin" ON public.reviews;
CREATE POLICY "reviews_select_own_or_admin"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "crowd_reports_select_own_or_admin" ON public.crowd_reports;
CREATE POLICY "crowd_reports_select_own_or_admin"
  ON public.crowd_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- Admin-only SELECT on moderation_reports: prevents non-admin reporters from reading resolved_by (admin UUID)
DROP POLICY IF EXISTS "moderation_reports_select_own_or_admin" ON public.moderation_reports;
DROP POLICY IF EXISTS "moderation_reports_select_admin" ON public.moderation_reports;
CREATE POLICY "moderation_reports_select_admin"
  ON public.moderation_reports
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 5. Definer-owned PII-free public views (security_invoker = false)
--    Intentional security_invoker = false (Supabase Security Advisor 0010_security_definer_view):
--    these views act as the definer-owned PII-stripping boundary so anon/authenticated
--    can read active non-PII columns without gaining SELECT on raw PII tables.
--    Never project user_id, created_by, email, reporter_id, resolved_by, is_banned, or role.
CREATE OR REPLACE VIEW public.public_places_view
WITH (security_invoker = false) AS
SELECT
  p.id,
  p.name,
  p.category,
  p.zone,
  p.address,
  p.lat,
  p.lng,
  p.opening_hours,
  p.status,
  p.created_at
FROM public.places p
WHERE p.status = 'active';

CREATE OR REPLACE VIEW public.public_menu_items_view
WITH (security_invoker = false) AS
SELECT
  m.id,
  m.place_id,
  m.name,
  m.category,
  m.status,
  m.created_at
FROM public.menu_items m
JOIN public.places p ON p.id = m.place_id
WHERE m.status = 'active'
  AND p.status = 'active';

CREATE OR REPLACE VIEW public.public_price_entries_view
WITH (security_invoker = false) AS
SELECT
  pe.id,
  pe.menu_item_id,
  pe.place_id,
  pe.price,
  'Mahasiswa Undip'::text AS author_label,
  pe.created_at
FROM public.price_entries pe
JOIN public.menu_items m ON m.id = pe.menu_item_id
JOIN public.places p ON p.id = pe.place_id
WHERE pe.status = 'active'
  AND m.status = 'active'
  AND p.status = 'active'
  AND m.place_id = p.id;

CREATE OR REPLACE VIEW public.public_reviews_view
WITH (security_invoker = false) AS
SELECT
  r.id,
  r.place_id,
  'Mahasiswa Undip'::text AS author_label,
  r.portion_rating,
  r.taste_rating,
  r.cleanliness_rating,
  r.comment,
  r.tags,
  r.created_at,
  r.updated_at,
  (r.user_id = auth.uid()) AS is_own
FROM public.reviews r
JOIN public.places p ON p.id = r.place_id
WHERE r.status = 'active'
  AND p.status = 'active';

CREATE OR REPLACE VIEW public.public_crowd_reports_view
WITH (security_invoker = false) AS
SELECT
  cr.id,
  cr.place_id,
  cr.level,
  cr.reported_at
FROM public.crowd_reports cr
JOIN public.places p ON p.id = cr.place_id
WHERE p.status = 'active';

REVOKE ALL ON public.public_places_view FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.public_menu_items_view FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.public_price_entries_view FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.public_reviews_view FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.public_crowd_reports_view FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.public_places_view TO anon, authenticated;
GRANT SELECT ON public.public_menu_items_view TO anon, authenticated;
GRANT SELECT ON public.public_price_entries_view TO anon, authenticated;
GRANT SELECT ON public.public_reviews_view TO anon, authenticated;
GRANT SELECT ON public.public_crowd_reports_view TO anon, authenticated;
