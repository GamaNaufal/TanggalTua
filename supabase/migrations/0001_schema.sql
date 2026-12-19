-- TanggalTua Fase 2 — Migration 0001: Core Schema, Constraints, Indexes, & Auth Profile Trigger
-- Aligns with PRD Section 7.1 and src/lib/domain/{constants,types}.ts.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User profiles (extends Supabase auth.users without exposing PII to public views)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_banned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Food places around Undip Tembalang
CREATE TABLE IF NOT EXISTS public.places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  category text NOT NULL CHECK (
    category IN (
      'Warteg',
      'Ayam/Penyetan',
      'Nasi Goreng/Mie',
      'Soto/Bakso/Berkuah',
      'Warmindo/Burjo',
      'Kantin/Kafe Mahasiswa',
      'Lainnya'
    )
  ),
  zone text NOT NULL CHECK (
    zone IN (
      'Banjarsari',
      'Gondang',
      'Baskoro',
      'Sirojudin',
      'Bulusan',
      'Timoho',
      'Mulawarman / Ngesrep',
      'Area Kampus / Jatisari'
    )
  ),
  address text NOT NULL CHECK (char_length(trim(address)) > 0),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  opening_hours text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'active', 'rejected', 'closed')
  ),
  is_seed boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Menu items belonging to a place
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  category text NOT NULL CHECK (
    category IN ('main', 'side', 'drink', 'package')
  ),
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'merged', 'rejected')
  ),
  merged_into_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL CHECK (
    merged_into_id IS NULL OR merged_into_id <> id
  ),
  is_seed boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Crowdsourced menu price entries (append-only price history)
CREATE TABLE IF NOT EXISTS public.price_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  price integer NOT NULL CHECK (price BETWEEN 2000 AND 150000),
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'flagged', 'rejected')
  ),
  flag_reason text,
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Place reviews (one review per user per place, supporting upsert)
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  portion_rating integer NOT NULL CHECK (portion_rating BETWEEN 1 AND 5),
  taste_rating integer NOT NULL CHECK (taste_rating BETWEEN 1 AND 5),
  cleanliness_rating integer NOT NULL CHECK (cleanliness_rating BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR char_length(comment) <= 500),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'flagged', 'rejected')
  ),
  is_seed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_place_user_unique UNIQUE (place_id, user_id)
);

-- 6. Live & historical crowd level reports (1 = Sepi, 2 = Sedang, 3 = Ramai)
CREATE TABLE IF NOT EXISTS public.crowd_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 3),
  is_seed boolean NOT NULL DEFAULT false,
  reported_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Community moderation reports
CREATE TABLE IF NOT EXISTS public.moderation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (
    target_type IN ('place', 'menu_item', 'price_entry', 'review')
  ),
  target_id uuid NOT NULL,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'resolved', 'dismissed')
  ),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance indexes for directory, price history, rate limits, heatmaps, and moderation queues
CREATE INDEX IF NOT EXISTS idx_places_status_zone_category
  ON public.places (status, zone, category);

CREATE INDEX IF NOT EXISTS idx_places_created_by
  ON public.places (created_by)
  WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_menu_items_place_status
  ON public.menu_items (place_id, status);

CREATE INDEX IF NOT EXISTS idx_menu_items_merged_into
  ON public.menu_items (merged_into_id)
  WHERE merged_into_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_price_entries_menu_status_created
  ON public.price_entries (menu_item_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_entries_place_status_created
  ON public.price_entries (place_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_entries_user_created
  ON public.price_entries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_entries_status_seed
  ON public.price_entries (status, is_seed);

CREATE INDEX IF NOT EXISTS idx_reviews_place_status_updated
  ON public.reviews (place_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_user_updated
  ON public.reviews (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_status_seed
  ON public.reviews (status, is_seed);

CREATE INDEX IF NOT EXISTS idx_crowd_reports_place_reported
  ON public.crowd_reports (place_id, reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_crowd_reports_user_place_reported
  ON public.crowd_reports (user_id, place_id, reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_crowd_reports_reported_at
  ON public.crowd_reports (reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_reports_status_created
  ON public.moderation_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_reports_target
  ON public.moderation_reports (target_type, target_id);

-- Updated-at maintenance trigger for reviews
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_set_updated_at ON public.reviews;
CREATE TRIGGER trg_reviews_set_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatic profile provisioning when a new auth.users account is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
