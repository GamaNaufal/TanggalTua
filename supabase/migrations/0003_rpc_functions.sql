-- TanggalTua Fase 2 — Migration 0003: Server-Side Validation, Moderation, & Admin RPCs
-- Aligns with PRD Sections 5.4, 5.5, 5.6, 5.9, 7.2 and MockAdapter semantics.
-- Every SECURITY DEFINER function pins SET search_path = public, auth, explicitly revokes
-- default Supabase EXECUTE grants from PUBLIC/anon/authenticated, and re-grants strictly
-- to authenticated (internal helpers receive zero client grants).

-- ============================================================================
-- Internal Guard Helpers (NO EXECUTE grant to anon/authenticated/PUBLIC)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.require_active_contributor()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_is_banned boolean;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu untuk mengirim kontribusi.'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.is_banned
    INTO v_is_banned
  FROM public.profiles p
  WHERE p.id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil pengguna tidak ditemukan. Silakan masuk ulang.'
      USING ERRCODE = '42501';
  END IF;

  IF v_is_banned THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.require_active_contributor() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.require_admin()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses khusus admin. Masuk dengan akun admin terlebih dahulu.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.require_admin() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- Authenticated User Read & Write RPCs
-- ============================================================================

-- 1. Personal contribution history (allowed for banned users so they can inspect status)
CREATE OR REPLACE FUNCTION public.rpc_get_my_contributions()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_prices jsonb;
  v_reviews jsonb;
  v_suggested_places jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu untuk melihat riwayat kontribusi.'
      USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', pe.id,
        'place_id', pe.place_id,
        'place_name', coalesce(p.name, 'Tempat Makan'),
        'menu_item_id', pe.menu_item_id,
        'menu_name', coalesce(m.name, 'Menu'),
        'price', pe.price,
        'status', pe.status,
        'flag_reason', pe.flag_reason,
        'created_at', pe.created_at
      )
      ORDER BY pe.created_at DESC, pe.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_prices
  FROM public.price_entries pe
  LEFT JOIN public.places p ON p.id = pe.place_id
  LEFT JOIN public.menu_items m ON m.id = pe.menu_item_id
  WHERE pe.user_id = v_uid;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'place_id', r.place_id,
        'place_name', coalesce(p.name, 'Tempat Makan'),
        'portion_rating', r.portion_rating,
        'taste_rating', r.taste_rating,
        'cleanliness_rating', r.cleanliness_rating,
        'comment', r.comment,
        'tags', to_jsonb(r.tags),
        'status', r.status,
        'created_at', r.created_at,
        'updated_at', r.updated_at
      )
      ORDER BY r.updated_at DESC, r.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_reviews
  FROM public.reviews r
  LEFT JOIN public.places p ON p.id = r.place_id
  WHERE r.user_id = v_uid;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'category', p.category,
        'zone', p.zone,
        'status', p.status,
        'created_at', p.created_at
      )
      ORDER BY p.created_at DESC, p.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_suggested_places
  FROM public.places p
  WHERE p.created_by = v_uid
    AND p.is_seed = false;

  RETURN jsonb_build_object(
    'prices', v_prices,
    'reviews', v_reviews,
    'suggested_places', v_suggested_places
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_get_my_contributions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_get_my_contributions() TO authenticated;

-- 2. Atomically suggest a new pending place + initial active menu item + initial price entry
--    Child rows remain hidden from public views until places.status becomes 'active'.
CREATE OR REPLACE FUNCTION public.rpc_suggest_place(
  p_name text,
  p_category text,
  p_zone text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_opening_hours text,
  p_initial_menu_name text,
  p_initial_menu_category text,
  p_initial_price integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_now timestamptz := now();
  v_name text;
  v_address text;
  v_opening_hours text;
  v_menu_name text;
  v_recent_price_count integer;
  v_place public.places;
  v_menu_item public.menu_items;
  v_price_entry public.price_entries;
BEGIN
  v_uid := public.require_active_contributor();

  -- Lock caller profile to serialize hourly rate limits and concurrent ban changes
  PERFORM 1
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.is_banned = false
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  v_name := trim(coalesce(p_name, ''));
  v_address := trim(coalesce(p_address, ''));
  v_opening_hours := trim(coalesce(p_opening_hours, ''));
  v_menu_name := trim(coalesce(p_initial_menu_name, ''));

  IF v_name = '' OR v_address = '' OR v_opening_hours = '' OR v_menu_name = '' THEN
    RAISE EXCEPTION 'Semua kolom usulan tempat makan dan menu awal wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  IF p_category IS NULL OR p_category NOT IN (
    'Warteg',
    'Ayam/Penyetan',
    'Nasi Goreng/Mie',
    'Soto/Bakso/Berkuah',
    'Warmindo/Burjo',
    'Kantin/Kafe Mahasiswa',
    'Lainnya'
  ) THEN
    RAISE EXCEPTION 'Kategori tempat makan tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_zone IS NULL OR p_zone NOT IN (
    'Banjarsari',
    'Gondang',
    'Baskoro',
    'Sirojudin',
    'Bulusan',
    'Timoho',
    'Mulawarman / Ngesrep',
    'Area Kampus / Jatisari'
  ) THEN
    RAISE EXCEPTION 'Kawasan Tembalang tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_initial_menu_category IS NULL OR p_initial_menu_category NOT IN (
    'main', 'side', 'drink', 'package'
  ) THEN
    RAISE EXCEPTION 'Kategori menu tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL
     OR NOT (p_lat BETWEEN -90 AND 90)
     OR NOT (p_lng BETWEEN -180 AND 180)
     OR (p_lat = 0 AND p_lng = 0) THEN
    RAISE EXCEPTION 'Koordinat lokasi pada peta tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_initial_price IS NULL OR p_initial_price < 2000 OR p_initial_price > 150000 THEN
    RAISE EXCEPTION 'Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::integer
    INTO v_recent_price_count
  FROM public.price_entries pe
  WHERE pe.user_id = v_uid
    AND pe.created_at >= v_now - interval '1 hour';

  IF v_recent_price_count >= 10 THEN
    RAISE EXCEPTION 'Batas maksimal 10 input harga per jam telah tercapai. Coba lagi nanti.'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.places (
    name, category, zone, address, lat, lng, opening_hours, status, is_seed, created_by, created_at
  )
  VALUES (
    v_name, p_category, p_zone, v_address, p_lat, p_lng, v_opening_hours, 'pending', false, v_uid, v_now
  )
  RETURNING * INTO v_place;

  INSERT INTO public.menu_items (
    place_id, name, category, status, is_seed, created_by, created_at
  )
  VALUES (
    v_place.id, v_menu_name, p_initial_menu_category, 'active', false, v_uid, v_now
  )
  RETURNING * INTO v_menu_item;

  INSERT INTO public.price_entries (
    menu_item_id, place_id, user_id, price, status, flag_reason, is_seed, created_at
  )
  VALUES (
    v_menu_item.id, v_place.id, v_uid, p_initial_price, 'active', NULL, false, v_now
  )
  RETURNING * INTO v_price_entry;

  RETURN jsonb_build_object(
    'place', to_jsonb(v_place),
    'menu_item', to_jsonb(v_menu_item),
    'price_entry', to_jsonb(v_price_entry)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_suggest_place(text, text, text, text, double precision, double precision, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_suggest_place(text, text, text, text, double precision, double precision, text, text, text, integer) TO authenticated;

-- 3. Submit a price update (or publish-first new menu + initial price)
CREATE OR REPLACE FUNCTION public.rpc_submit_price(
  p_place_id uuid,
  p_menu_item_id uuid DEFAULT NULL,
  p_menu_name text DEFAULT NULL,
  p_menu_category text DEFAULT 'main',
  p_price integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_now timestamptz := now();
  v_menu_name text;
  v_menu_category text;
  v_recent_price_count integer;
  v_has_duplicate boolean;
  v_sorted_prices integer[];
  v_prior_count integer := 0;
  v_median_price numeric;
  v_status text := 'active';
  v_flag_reason text := NULL;
  v_menu_item public.menu_items;
  v_price_entry public.price_entries;
BEGIN
  v_uid := public.require_active_contributor();

  -- Lock caller profile first (consistent lock order: profiles -> places -> menu_items)
  PERFORM 1
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.is_banned = false
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  IF p_place_id IS NULL THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.places p
  WHERE p.id = p_place_id
    AND p.status = 'active'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  IF p_price IS NULL OR p_price < 2000 OR p_price > 150000 THEN
    RAISE EXCEPTION 'Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::integer
    INTO v_recent_price_count
  FROM public.price_entries pe
  WHERE pe.user_id = v_uid
    AND pe.created_at >= v_now - interval '1 hour';

  IF v_recent_price_count >= 10 THEN
    RAISE EXCEPTION 'Batas maksimal 10 input harga per jam telah tercapai. Coba lagi nanti.'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_menu_item_id IS NOT NULL THEN
    SELECT m.*
      INTO v_menu_item
    FROM public.menu_items m
    WHERE m.id = p_menu_item_id
      AND m.place_id = p_place_id
      AND m.status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Menu tidak ditemukan atau sudah dinonaktifkan.'
        USING ERRCODE = '22023';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.price_entries pe
      WHERE pe.menu_item_id = v_menu_item.id
        AND pe.user_id = v_uid
        AND pe.price = p_price
        AND pe.created_at >= v_now - interval '24 hours'
    )
    INTO v_has_duplicate;

    IF v_has_duplicate THEN
      RAISE EXCEPTION 'Harga yang sama untuk menu ini sudah dikirim dalam 24 jam terakhir.'
        USING ERRCODE = 'P0001';
    END IF;

    SELECT array_agg(sub.price ORDER BY sub.price ASC)
      INTO v_sorted_prices
    FROM (
      SELECT pe.price
      FROM public.price_entries pe
      WHERE pe.menu_item_id = v_menu_item.id
        AND pe.status = 'active'
      ORDER BY pe.created_at DESC, pe.id DESC
      LIMIT 3
    ) sub;

    v_prior_count := coalesce(array_length(v_sorted_prices, 1), 0);
    IF v_prior_count >= 2 THEN
      IF v_prior_count = 2 THEN
        v_median_price := (v_sorted_prices[1]::numeric + v_sorted_prices[2]::numeric) / 2.0;
      ELSE
        v_median_price := v_sorted_prices[2]::numeric;
      END IF;

      IF v_median_price > 0
         AND abs(p_price::numeric - v_median_price) > (v_median_price * 0.50) THEN
        v_status := 'flagged';
        v_flag_reason := 'Harga menyimpang lebih dari 50% dari median riwayat harga aktif terbaru.';
      END IF;
    END IF;
  ELSE
    v_menu_name := trim(coalesce(p_menu_name, ''));
    IF v_menu_name = '' THEN
      RAISE EXCEPTION 'Pilih menu yang ada atau isi nama menu baru.'
        USING ERRCODE = '22023';
    END IF;

    v_menu_category := coalesce(nullif(trim(p_menu_category), ''), 'main');
    IF v_menu_category NOT IN ('main', 'side', 'drink', 'package') THEN
      RAISE EXCEPTION 'Kategori menu tidak valid.'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.menu_items (
      place_id, name, category, status, is_seed, created_by, created_at
    )
    VALUES (
      p_place_id, v_menu_name, v_menu_category, 'active', false, v_uid, v_now
    )
    RETURNING * INTO v_menu_item;
  END IF;

  INSERT INTO public.price_entries (
    menu_item_id, place_id, user_id, price, status, flag_reason, is_seed, created_at
  )
  VALUES (
    v_menu_item.id, p_place_id, v_uid, p_price, v_status, v_flag_reason, false, v_now
  )
  RETURNING * INTO v_price_entry;

  -- Mask menu_item.created_by if created by another user so no foreign UUID is exposed
  RETURN jsonb_build_object(
    'menu_item', jsonb_build_object(
      'id', v_menu_item.id,
      'place_id', v_menu_item.place_id,
      'name', v_menu_item.name,
      'category', v_menu_item.category,
      'status', v_menu_item.status,
      'merged_into_id', v_menu_item.merged_into_id,
      'is_seed', v_menu_item.is_seed,
      'created_by', CASE WHEN v_menu_item.created_by = v_uid THEN v_uid ELSE NULL END,
      'created_at', v_menu_item.created_at
    ),
    'price_entry', to_jsonb(v_price_entry)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_submit_price(uuid, uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_price(uuid, uuid, text, text, integer) TO authenticated;

-- 4. Upsert a single review per (place_id, user_id); blocks edits to admin-rejected reviews
CREATE OR REPLACE FUNCTION public.rpc_upsert_review(
  p_place_id uuid,
  p_portion_rating integer,
  p_taste_rating integer,
  p_cleanliness_rating integer,
  p_comment text DEFAULT NULL,
  p_tags text[] DEFAULT '{}'::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_comment text;
  v_tags text[];
  v_review public.reviews;
BEGIN
  v_uid := public.require_active_contributor();

  PERFORM 1
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.is_banned = false
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  IF p_place_id IS NULL THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.places p
  WHERE p.id = p_place_id
    AND p.status = 'active'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  IF p_portion_rating IS NULL OR p_taste_rating IS NULL OR p_cleanliness_rating IS NULL
     OR NOT (p_portion_rating BETWEEN 1 AND 5)
     OR NOT (p_taste_rating BETWEEN 1 AND 5)
     OR NOT (p_cleanliness_rating BETWEEN 1 AND 5) THEN
    RAISE EXCEPTION 'Rating porsi, rasa, dan kebersihan harus bilangan bulat 1 sampai 5.'
      USING ERRCODE = '22023';
  END IF;

  v_comment := nullif(trim(coalesce(p_comment, '')), '');
  IF v_comment IS NOT NULL AND char_length(v_comment) > 500 THEN
    RAISE EXCEPTION 'Komentar ulasan maksimal 500 karakter.'
      USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(array_agg(t.tag ORDER BY t.first_ord), '{}'::text[])
    INTO v_tags
  FROM (
    SELECT trim(u.val) AS tag, min(u.ord) AS first_ord
    FROM unnest(coalesce(p_tags, '{}'::text[])) WITH ORDINALITY AS u(val, ord)
    WHERE trim(coalesce(u.val, '')) <> ''
    GROUP BY trim(u.val)
  ) t;

  INSERT INTO public.reviews (
    place_id, user_id, portion_rating, taste_rating, cleanliness_rating,
    comment, tags, status, is_seed
  )
  VALUES (
    p_place_id, v_uid, p_portion_rating, p_taste_rating, p_cleanliness_rating,
    v_comment, v_tags, 'active', false
  )
  ON CONFLICT (place_id, user_id) DO UPDATE
    SET portion_rating = EXCLUDED.portion_rating,
        taste_rating = EXCLUDED.taste_rating,
        cleanliness_rating = EXCLUDED.cleanliness_rating,
        comment = EXCLUDED.comment,
        tags = EXCLUDED.tags,
        is_seed = false,
        updated_at = now()
    WHERE public.reviews.status <> 'rejected'
  RETURNING * INTO v_review;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ulasan Anda untuk tempat makan ini telah disembunyikan oleh admin.'
      USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'id', v_review.id,
    'place_id', v_review.place_id,
    'author_label', 'Mahasiswa Undip',
    'portion_rating', v_review.portion_rating,
    'taste_rating', v_review.taste_rating,
    'cleanliness_rating', v_review.cleanliness_rating,
    'comment', v_review.comment,
    'tags', to_jsonb(v_review.tags),
    'created_at', v_review.created_at,
    'updated_at', v_review.updated_at,
    'is_own', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_upsert_review(uuid, integer, integer, integer, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_upsert_review(uuid, integer, integer, integer, text, text[]) TO authenticated;

-- 5. Submit a live crowd report (60-minute per-place cooldown) and return updated live summary
CREATE OR REPLACE FUNCTION public.rpc_submit_crowd_report(
  p_place_id uuid,
  p_level integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_now timestamptz := now();
  v_in_cooldown boolean;
  v_avg_level numeric;
  v_sample_count integer;
  v_last_reported_at timestamptz;
  v_level_label text;
BEGIN
  v_uid := public.require_active_contributor();

  PERFORM 1
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.is_banned = false
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  IF p_place_id IS NULL THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.places p
  WHERE p.id = p_place_id
    AND p.status = 'active'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan atau belum aktif.'
      USING ERRCODE = '22023';
  END IF;

  IF p_level IS NULL OR NOT (p_level BETWEEN 1 AND 3) THEN
    RAISE EXCEPTION 'Level keramaian harus 1, 2, atau 3.'
      USING ERRCODE = '22023';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.crowd_reports cr
    WHERE cr.user_id = v_uid
      AND cr.place_id = p_place_id
      AND cr.reported_at >= v_now - interval '60 minutes'
  )
  INTO v_in_cooldown;

  IF v_in_cooldown THEN
    RAISE EXCEPTION 'Laporan keramaian untuk tempat ini baru bisa dikirim setiap 60 menit.'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.crowd_reports (place_id, user_id, level, is_seed, reported_at)
  VALUES (p_place_id, v_uid, p_level, false, v_now);

  SELECT
    round(avg(cr.level::numeric), 2),
    count(*)::integer,
    max(cr.reported_at)
  INTO v_avg_level, v_sample_count, v_last_reported_at
  FROM public.crowd_reports cr
  WHERE cr.place_id = p_place_id
    AND cr.reported_at >= v_now - interval '90 minutes'
    AND cr.reported_at <= v_now;

  IF v_avg_level < 1.67 THEN
    v_level_label := 'sepi';
  ELSIF v_avg_level <= 2.33 THEN
    v_level_label := 'sedang';
  ELSE
    v_level_label := 'ramai';
  END IF;

  RETURN jsonb_build_object(
    'level', v_level_label,
    'source', 'live',
    'last_reported_at', v_last_reported_at,
    'sample_count', v_sample_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_submit_crowd_report(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_crowd_report(uuid, integer) TO authenticated;

-- 6. Submit a community moderation report without mutating target active status
CREATE OR REPLACE FUNCTION public.rpc_report_content(
  p_target_type text,
  p_target_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_reason text;
  v_exists boolean := false;
  v_report public.moderation_reports;
BEGIN
  v_uid := public.require_active_contributor();

  PERFORM 1
  FROM public.profiles p
  WHERE p.id = v_uid
    AND p.is_banned = false
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.'
      USING ERRCODE = '42501';
  END IF;

  v_reason := trim(coalesce(p_reason, ''));
  IF v_reason = '' THEN
    RAISE EXCEPTION 'Alasan laporan wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  IF p_target_id IS NULL OR p_target_type IS NULL OR p_target_type NOT IN (
    'place', 'menu_item', 'price_entry', 'review'
  ) THEN
    RAISE EXCEPTION 'Data yang dilaporkan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF p_target_type = 'place' THEN
    SELECT EXISTS (SELECT 1 FROM public.places p WHERE p.id = p_target_id) INTO v_exists;
  ELSIF p_target_type = 'menu_item' THEN
    SELECT EXISTS (SELECT 1 FROM public.menu_items m WHERE m.id = p_target_id) INTO v_exists;
  ELSIF p_target_type = 'price_entry' THEN
    SELECT EXISTS (SELECT 1 FROM public.price_entries pe WHERE pe.id = p_target_id) INTO v_exists;
  ELSE
    SELECT EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = p_target_id) INTO v_exists;
  END IF;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'Data yang dilaporkan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.moderation_reports (
    target_type, target_id, reporter_id, reason, status
  )
  VALUES (
    p_target_type, p_target_id, v_uid, v_reason, 'open'
  )
  RETURNING * INTO v_report;

  RETURN to_jsonb(v_report);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_report_content(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_report_content(text, uuid, text) TO authenticated;

-- ============================================================================
-- Admin-Only Moderation & Analytics RPCs
-- ============================================================================

-- 7. Full moderation queue (exposes contributor email strictly to verified non-banned admins)
CREATE OR REPLACE FUNCTION public.rpc_admin_get_queue()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_pending_places jsonb;
  v_active_places jsonb;
  v_flagged_prices jsonb;
  v_open_reports jsonb;
  v_active_reviews jsonb;
  v_active_menus jsonb;
  v_users jsonb;
BEGIN
  PERFORM public.require_admin();

  SELECT coalesce(
    jsonb_agg(to_jsonb(p) ORDER BY p.created_at ASC, p.id ASC),
    '[]'::jsonb
  )
  INTO v_pending_places
  FROM public.places p
  WHERE p.status = 'pending';

  SELECT coalesce(
    jsonb_agg(to_jsonb(p) ORDER BY p.name ASC, p.id ASC),
    '[]'::jsonb
  )
  INTO v_active_places
  FROM public.places p
  WHERE p.status = 'active';

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'entry', to_jsonb(pe),
        'place_name', coalesce(p.name, 'Tempat Makan'),
        'menu_name', coalesce(m.name, 'Menu'),
        'user_email', coalesce(u.email::text, '-')
      )
      ORDER BY pe.created_at DESC, pe.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_flagged_prices
  FROM public.price_entries pe
  LEFT JOIN public.places p ON p.id = pe.place_id
  LEFT JOIN public.menu_items m ON m.id = pe.menu_item_id
  LEFT JOIN auth.users u ON u.id = pe.user_id
  WHERE pe.status = 'flagged';

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'report', to_jsonb(mr),
        'target_label', CASE mr.target_type
          WHEN 'place' THEN coalesce(tp.name, 'Tempat tidak ditemukan')
          WHEN 'menu_item' THEN coalesce(tm.name, 'Menu tidak ditemukan')
          WHEN 'price_entry' THEN CASE
            WHEN tpe.id IS NOT NULL THEN coalesce(tpe_menu.name, 'Menu') || ' (Rp ' || tpe.price::text || ')'
            ELSE 'Harga tidak ditemukan'
          END
          WHEN 'review' THEN CASE
            WHEN tr.id IS NOT NULL THEN 'Ulasan di ' || coalesce(tr_place.name, 'Tempat')
            ELSE 'Ulasan tidak ditemukan'
          END
          ELSE 'Data tidak ditemukan'
        END,
        'target_status', CASE mr.target_type
          WHEN 'place' THEN coalesce(tp.status, 'unknown')
          WHEN 'menu_item' THEN coalesce(tm.status, 'unknown')
          WHEN 'price_entry' THEN coalesce(tpe.status, 'unknown')
          WHEN 'review' THEN coalesce(tr.status, 'unknown')
          ELSE 'unknown'
        END,
        'reporter_email', coalesce(u.email::text, '-')
      )
      ORDER BY mr.created_at DESC, mr.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_open_reports
  FROM public.moderation_reports mr
  LEFT JOIN public.places tp ON mr.target_type = 'place' AND tp.id = mr.target_id
  LEFT JOIN public.menu_items tm ON mr.target_type = 'menu_item' AND tm.id = mr.target_id
  LEFT JOIN public.price_entries tpe ON mr.target_type = 'price_entry' AND tpe.id = mr.target_id
  LEFT JOIN public.menu_items tpe_menu ON tpe_menu.id = tpe.menu_item_id
  LEFT JOIN public.reviews tr ON mr.target_type = 'review' AND tr.id = mr.target_id
  LEFT JOIN public.places tr_place ON tr_place.id = tr.place_id
  LEFT JOIN auth.users u ON u.id = mr.reporter_id
  WHERE mr.status = 'open';

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'review', to_jsonb(r),
        'place_name', coalesce(p.name, 'Tempat Makan'),
        'user_email', coalesce(u.email::text, '-')
      )
      ORDER BY r.updated_at DESC, r.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_active_reviews
  FROM public.reviews r
  LEFT JOIN public.places p ON p.id = r.place_id
  LEFT JOIN auth.users u ON u.id = r.user_id
  WHERE r.status = 'active';

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'menu', to_jsonb(m),
        'place_name', p.name,
        'price_count', stats.price_count,
        'latest_price', stats.latest_price
      )
      ORDER BY p.name ASC, m.name ASC, m.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_active_menus
  FROM public.menu_items m
  JOIN public.places p ON p.id = m.place_id
  LEFT JOIN LATERAL (
    SELECT
      count(*)::integer AS price_count,
      (array_agg(pe.price ORDER BY pe.created_at DESC, pe.id DESC))[1] AS latest_price
    FROM public.price_entries pe
    WHERE pe.menu_item_id = m.id
      AND pe.status = 'active'
  ) stats ON true
  WHERE m.status = 'active'
    AND p.status = 'active';

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', pr.id,
        'email', coalesce(u.email::text, ''),
        'role', pr.role,
        'is_banned', pr.is_banned,
        'created_at', pr.created_at
      )
      ORDER BY pr.created_at ASC, pr.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_users
  FROM public.profiles pr
  LEFT JOIN auth.users u ON u.id = pr.id;

  RETURN jsonb_build_object(
    'pending_places', v_pending_places,
    'active_places', v_active_places,
    'flagged_prices', v_flagged_prices,
    'open_reports', v_open_reports,
    'active_reviews', v_active_reviews,
    'active_menus', v_active_menus,
    'users', v_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_get_queue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_get_queue() TO authenticated;

-- 8. Approve or reject a pending place suggestion (with optional snake_case patch & rejection cascade)
CREATE OR REPLACE FUNCTION public.rpc_admin_resolve_place(
  p_place_id uuid,
  p_decision text,
  p_patch jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_patch jsonb;
  v_place public.places;
  v_name text;
  v_category text;
  v_zone text;
  v_address text;
  v_opening_hours text;
  v_lat double precision;
  v_lng double precision;
  v_has_lat boolean;
  v_has_lng boolean;
BEGIN
  v_admin_id := public.require_admin();

  IF p_decision IS NULL OR p_decision NOT IN ('active', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan moderasi tempat makan tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_patch IS NOT NULL AND jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'Data perubahan tempat makan tidak valid.'
      USING ERRCODE = '22023';
  END IF;
  v_patch := coalesce(p_patch, '{}'::jsonb);

  SELECT p.*
    INTO v_place
  FROM public.places p
  WHERE p.id = p_place_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF v_place.status <> 'pending' THEN
    RAISE EXCEPTION 'Usulan tempat makan sudah diproses sebelumnya.'
      USING ERRCODE = 'P0001';
  END IF;

  v_name := v_place.name;
  v_category := v_place.category;
  v_zone := v_place.zone;
  v_address := v_place.address;
  v_opening_hours := v_place.opening_hours;
  v_lat := v_place.lat;
  v_lng := v_place.lng;

  IF v_patch ? 'name' THEN
    IF jsonb_typeof(v_patch->'name') <> 'string' OR trim(v_patch->>'name') = '' THEN
      RAISE EXCEPTION 'Nama tempat makan tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_name := trim(v_patch->>'name');
  END IF;

  IF v_patch ? 'address' THEN
    IF jsonb_typeof(v_patch->'address') <> 'string' OR trim(v_patch->>'address') = '' THEN
      RAISE EXCEPTION 'Alamat tempat makan tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_address := trim(v_patch->>'address');
  END IF;

  IF v_patch ? 'opening_hours' THEN
    IF jsonb_typeof(v_patch->'opening_hours') <> 'string' OR trim(v_patch->>'opening_hours') = '' THEN
      RAISE EXCEPTION 'Jam operasional tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_opening_hours := trim(v_patch->>'opening_hours');
  END IF;

  IF v_patch ? 'category' THEN
    IF jsonb_typeof(v_patch->'category') <> 'string' OR (v_patch->>'category') NOT IN (
      'Warteg',
      'Ayam/Penyetan',
      'Nasi Goreng/Mie',
      'Soto/Bakso/Berkuah',
      'Warmindo/Burjo',
      'Kantin/Kafe Mahasiswa',
      'Lainnya'
    ) THEN
      RAISE EXCEPTION 'Kategori tempat makan tidak valid.'
        USING ERRCODE = '22023';
    END IF;
    v_category := v_patch->>'category';
  END IF;

  IF v_patch ? 'zone' THEN
    IF jsonb_typeof(v_patch->'zone') <> 'string' OR (v_patch->>'zone') NOT IN (
      'Banjarsari',
      'Gondang',
      'Baskoro',
      'Sirojudin',
      'Bulusan',
      'Timoho',
      'Mulawarman / Ngesrep',
      'Area Kampus / Jatisari'
    ) THEN
      RAISE EXCEPTION 'Kawasan Tembalang tidak valid.'
        USING ERRCODE = '22023';
    END IF;
    v_zone := v_patch->>'zone';
  END IF;

  v_has_lat := v_patch ? 'lat';
  v_has_lng := v_patch ? 'lng';
  IF v_has_lat OR v_has_lng THEN
    IF NOT (v_has_lat AND v_has_lng)
       OR jsonb_typeof(v_patch->'lat') <> 'number'
       OR jsonb_typeof(v_patch->'lng') <> 'number' THEN
      RAISE EXCEPTION 'Koordinat lintang dan bujur harus diisi bersamaan.'
        USING ERRCODE = '22023';
    END IF;
    v_lat := (v_patch->>'lat')::double precision;
    v_lng := (v_patch->>'lng')::double precision;
    IF NOT (v_lat BETWEEN -90 AND 90)
       OR NOT (v_lng BETWEEN -180 AND 180)
       OR (v_lat = 0 AND v_lng = 0) THEN
      RAISE EXCEPTION 'Koordinat lokasi pada peta tidak valid.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.places
  SET name = v_name,
      category = v_category,
      zone = v_zone,
      address = v_address,
      opening_hours = v_opening_hours,
      lat = v_lat,
      lng = v_lng,
      status = p_decision
  WHERE id = p_place_id
  RETURNING * INTO v_place;

  IF p_decision = 'rejected' THEN
    UPDATE public.menu_items
    SET status = 'rejected'
    WHERE place_id = p_place_id;

    UPDATE public.price_entries
    SET status = 'rejected'
    WHERE place_id = p_place_id;
  END IF;

  UPDATE public.moderation_reports
  SET status = 'resolved',
      resolved_by = v_admin_id
  WHERE status = 'open'
    AND target_type = 'place'
    AND target_id = p_place_id;

  RETURN to_jsonb(v_place);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_resolve_place(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_resolve_place(uuid, text, jsonb) TO authenticated;

-- 9. Update metadata or close an already-active place
CREATE OR REPLACE FUNCTION public.rpc_admin_update_active_place(
  p_place_id uuid,
  p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_patch jsonb;
  v_place public.places;
  v_name text;
  v_category text;
  v_zone text;
  v_address text;
  v_opening_hours text;
  v_lat double precision;
  v_lng double precision;
  v_status text;
  v_has_lat boolean;
  v_has_lng boolean;
BEGIN
  v_admin_id := public.require_admin();

  IF p_patch IS NOT NULL AND jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'Data perubahan tempat makan tidak valid.'
      USING ERRCODE = '22023';
  END IF;
  v_patch := coalesce(p_patch, '{}'::jsonb);

  SELECT p.*
    INTO v_place
  FROM public.places p
  WHERE p.id = p_place_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tempat makan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF v_place.status <> 'active' THEN
    RAISE EXCEPTION 'Hanya tempat makan aktif yang dapat disunting atau ditutup.'
      USING ERRCODE = 'P0001';
  END IF;

  v_name := v_place.name;
  v_category := v_place.category;
  v_zone := v_place.zone;
  v_address := v_place.address;
  v_opening_hours := v_place.opening_hours;
  v_lat := v_place.lat;
  v_lng := v_place.lng;
  v_status := v_place.status;

  IF v_patch ? 'name' THEN
    IF jsonb_typeof(v_patch->'name') <> 'string' OR trim(v_patch->>'name') = '' THEN
      RAISE EXCEPTION 'Nama tempat makan tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_name := trim(v_patch->>'name');
  END IF;

  IF v_patch ? 'address' THEN
    IF jsonb_typeof(v_patch->'address') <> 'string' OR trim(v_patch->>'address') = '' THEN
      RAISE EXCEPTION 'Alamat tempat makan tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_address := trim(v_patch->>'address');
  END IF;

  IF v_patch ? 'opening_hours' THEN
    IF jsonb_typeof(v_patch->'opening_hours') <> 'string' OR trim(v_patch->>'opening_hours') = '' THEN
      RAISE EXCEPTION 'Jam operasional tidak boleh kosong.'
        USING ERRCODE = '22023';
    END IF;
    v_opening_hours := trim(v_patch->>'opening_hours');
  END IF;

  IF v_patch ? 'category' THEN
    IF jsonb_typeof(v_patch->'category') <> 'string' OR (v_patch->>'category') NOT IN (
      'Warteg',
      'Ayam/Penyetan',
      'Nasi Goreng/Mie',
      'Soto/Bakso/Berkuah',
      'Warmindo/Burjo',
      'Kantin/Kafe Mahasiswa',
      'Lainnya'
    ) THEN
      RAISE EXCEPTION 'Kategori tempat makan tidak valid.'
        USING ERRCODE = '22023';
    END IF;
    v_category := v_patch->>'category';
  END IF;

  IF v_patch ? 'zone' THEN
    IF jsonb_typeof(v_patch->'zone') <> 'string' OR (v_patch->>'zone') NOT IN (
      'Banjarsari',
      'Gondang',
      'Baskoro',
      'Sirojudin',
      'Bulusan',
      'Timoho',
      'Mulawarman / Ngesrep',
      'Area Kampus / Jatisari'
    ) THEN
      RAISE EXCEPTION 'Kawasan Tembalang tidak valid.'
        USING ERRCODE = '22023';
    END IF;
    v_zone := v_patch->>'zone';
  END IF;

  v_has_lat := v_patch ? 'lat';
  v_has_lng := v_patch ? 'lng';
  IF v_has_lat OR v_has_lng THEN
    IF NOT (v_has_lat AND v_has_lng)
       OR jsonb_typeof(v_patch->'lat') <> 'number'
       OR jsonb_typeof(v_patch->'lng') <> 'number' THEN
      RAISE EXCEPTION 'Koordinat lintang dan bujur harus diisi bersamaan.'
        USING ERRCODE = '22023';
    END IF;
    v_lat := (v_patch->>'lat')::double precision;
    v_lng := (v_patch->>'lng')::double precision;
    IF NOT (v_lat BETWEEN -90 AND 90)
       OR NOT (v_lng BETWEEN -180 AND 180)
       OR (v_lat = 0 AND v_lng = 0) THEN
      RAISE EXCEPTION 'Koordinat lokasi pada peta tidak valid.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_patch ? 'status' THEN
    IF jsonb_typeof(v_patch->'status') <> 'string'
       OR (v_patch->>'status') NOT IN ('active', 'closed') THEN
      RAISE EXCEPTION 'Status tempat makan tidak valid.'
        USING ERRCODE = '22023';
    END IF;
    v_status := v_patch->>'status';
  END IF;

  UPDATE public.places
  SET name = v_name,
      category = v_category,
      zone = v_zone,
      address = v_address,
      opening_hours = v_opening_hours,
      lat = v_lat,
      lng = v_lng,
      status = v_status
  WHERE id = p_place_id
  RETURNING * INTO v_place;

  IF v_place.status = 'closed' THEN
    UPDATE public.moderation_reports
    SET status = 'resolved',
        resolved_by = v_admin_id
    WHERE status = 'open'
      AND target_type = 'place'
      AND target_id = p_place_id;
  END IF;

  RETURN to_jsonb(v_place);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_update_active_place(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_active_place(uuid, jsonb) TO authenticated;

-- 10. Resolve a flagged or community-reported price entry
CREATE OR REPLACE FUNCTION public.rpc_admin_resolve_price_flag(
  p_price_id uuid,
  p_decision text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_entry public.price_entries;
BEGIN
  v_admin_id := public.require_admin();

  IF p_decision IS NULL OR p_decision NOT IN ('active', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan moderasi harga tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.price_entries
  SET status = p_decision,
      flag_reason = CASE WHEN p_decision = 'active' THEN NULL ELSE flag_reason END
  WHERE id = p_price_id
  RETURNING * INTO v_entry;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entri harga tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.moderation_reports
  SET status = 'resolved',
      resolved_by = v_admin_id
  WHERE status = 'open'
    AND target_type = 'price_entry'
    AND target_id = p_price_id;

  RETURN to_jsonb(v_entry);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_resolve_price_flag(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_resolve_price_flag(uuid, text) TO authenticated;

-- 11. Resolve a review (approve or hide/reject)
CREATE OR REPLACE FUNCTION public.rpc_admin_resolve_review(
  p_review_id uuid,
  p_decision text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_review public.reviews;
BEGIN
  v_admin_id := public.require_admin();

  IF p_decision IS NULL OR p_decision NOT IN ('active', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan moderasi ulasan tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.reviews
  SET status = p_decision
  WHERE id = p_review_id
  RETURNING * INTO v_review;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ulasan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.moderation_reports
  SET status = 'resolved',
      resolved_by = v_admin_id
  WHERE status = 'open'
    AND target_type = 'review'
    AND target_id = p_review_id;

  RETURN to_jsonb(v_review);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_resolve_review(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_resolve_review(uuid, text) TO authenticated;

-- 12. Merge a duplicate/typo menu item into a canonical active menu item at the same place
CREATE OR REPLACE FUNCTION public.rpc_admin_merge_menu_item(
  p_source_id uuid,
  p_target_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_source public.menu_items;
  v_target public.menu_items;
BEGIN
  v_admin_id := public.require_admin();

  IF p_source_id IS NULL OR p_target_id IS NULL THEN
    RAISE EXCEPTION 'Menu sumber atau menu tujuan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF p_source_id = p_target_id THEN
    RAISE EXCEPTION 'Tidak dapat menggabungkan menu dengan dirinya sendiri.'
      USING ERRCODE = '22023';
  END IF;

  -- Lock both rows in deterministic UUID order to prevent deadlocks
  PERFORM 1
  FROM public.menu_items m
  WHERE m.id IN (p_source_id, p_target_id)
  ORDER BY m.id
  FOR UPDATE;

  SELECT m.* INTO v_source FROM public.menu_items m WHERE m.id = p_source_id;
  SELECT m.* INTO v_target FROM public.menu_items m WHERE m.id = p_target_id;

  IF v_source.id IS NULL OR v_target.id IS NULL THEN
    RAISE EXCEPTION 'Menu sumber atau menu tujuan tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF v_source.place_id <> v_target.place_id THEN
    RAISE EXCEPTION 'Menu yang digabung harus berada di tempat makan yang sama.'
      USING ERRCODE = '22023';
  END IF;

  IF v_source.status <> 'active' THEN
    RAISE EXCEPTION 'Menu sumber harus berstatus aktif.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'Menu tujuan harus berstatus aktif.'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.menu_items
  SET status = 'merged',
      merged_into_id = p_target_id
  WHERE id = p_source_id;

  UPDATE public.price_entries
  SET menu_item_id = p_target_id
  WHERE menu_item_id = p_source_id;

  UPDATE public.moderation_reports
  SET status = 'resolved',
      resolved_by = v_admin_id
  WHERE status = 'open'
    AND target_type = 'menu_item'
    AND target_id = p_source_id;

  RETURN to_jsonb(v_target);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_merge_menu_item(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_merge_menu_item(uuid, uuid) TO authenticated;

-- 13. Hide a spam/invalid menu item (p_reason retained for API parity; schema has no reason column)
CREATE OR REPLACE FUNCTION public.rpc_admin_hide_menu_item(
  p_menu_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_menu public.menu_items;
BEGIN
  v_admin_id := public.require_admin();

  UPDATE public.menu_items
  SET status = 'rejected'
  WHERE id = p_menu_id
  RETURNING * INTO v_menu;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Menu tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.moderation_reports
  SET status = 'resolved',
      resolved_by = v_admin_id
  WHERE status = 'open'
    AND target_type = 'menu_item'
    AND target_id = p_menu_id;

  RETURN to_jsonb(v_menu);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_hide_menu_item(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_hide_menu_item(uuid, text) TO authenticated;

-- 14. Ban/unban a user; blocks self-ban and optionally hides active prices & reviews
--     Note: crowd_reports has no status column in 0001_schema.sql and matches MockAdapter
--     by leaving historical crowd reports untouched.
CREATE OR REPLACE FUNCTION public.rpc_admin_set_user_ban(
  p_user_id uuid,
  p_banned boolean,
  p_hide_existing boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_profile public.profiles;
  v_email text;
BEGIN
  v_admin_id := public.require_admin();

  IF p_user_id IS NULL OR p_banned IS NULL THEN
    RAISE EXCEPTION 'Parameter penangguhan pengguna tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_admin_id AND p_banned THEN
    RAISE EXCEPTION 'Admin tidak dapat menangguhkan akunnya sendiri.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET is_banned = p_banned
  WHERE id = p_user_id
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengguna tidak ditemukan.'
      USING ERRCODE = '22023';
  END IF;

  IF p_banned AND coalesce(p_hide_existing, true) THEN
    UPDATE public.price_entries
    SET status = 'rejected'
    WHERE user_id = p_user_id
      AND status = 'active';

    UPDATE public.reviews
    SET status = 'rejected'
    WHERE user_id = p_user_id
      AND status = 'active';
  END IF;

  SELECT u.email::text
    INTO v_email
  FROM auth.users u
  WHERE u.id = v_profile.id;

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'email', coalesce(v_email, ''),
    'role', v_profile.role,
    'is_banned', v_profile.is_banned,
    'created_at', v_profile.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_set_user_ban(uuid, boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_user_ban(uuid, boolean, boolean) TO authenticated;

-- 15. Trial KPI metrics (active_places includes pre-seed; prices/reviews/users strictly non-seed)
CREATE OR REPLACE FUNCTION public.rpc_admin_get_trial_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_active_places integer;
  v_non_seed_price_entries integer;
  v_non_seed_reviews integer;
  v_non_seed_active_users integer;
BEGIN
  PERFORM public.require_admin();

  SELECT count(*)::integer
    INTO v_active_places
  FROM public.places p
  WHERE p.status = 'active';

  SELECT count(*)::integer
    INTO v_non_seed_price_entries
  FROM public.price_entries pe
  WHERE pe.is_seed = false
    AND pe.status = 'active';

  SELECT count(*)::integer
    INTO v_non_seed_reviews
  FROM public.reviews r
  WHERE r.is_seed = false
    AND r.status = 'active';

  SELECT count(DISTINCT contributors.user_id)::integer
    INTO v_non_seed_active_users
  FROM (
    SELECT pe.user_id
    FROM public.price_entries pe
    WHERE pe.is_seed = false
      AND pe.status <> 'rejected'
    UNION
    SELECT r.user_id
    FROM public.reviews r
    WHERE r.is_seed = false
      AND r.status <> 'rejected'
    UNION
    SELECT cr.user_id
    FROM public.crowd_reports cr
    WHERE cr.is_seed = false
    UNION
    SELECT p.created_by AS user_id
    FROM public.places p
    WHERE p.is_seed = false
      AND p.status <> 'rejected'
      AND p.created_by IS NOT NULL
  ) contributors
  JOIN public.profiles pr
    ON pr.id = contributors.user_id
   AND pr.is_banned = false;

  RETURN jsonb_build_object(
    'active_places', v_active_places,
    'non_seed_price_entries', v_non_seed_price_entries,
    'non_seed_reviews', v_non_seed_reviews,
    'non_seed_active_users', v_non_seed_active_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_get_trial_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_get_trial_metrics() TO authenticated;
