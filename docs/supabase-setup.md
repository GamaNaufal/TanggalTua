# Panduan Setup Supabase & Deployment TanggalTua

Dokumen ini menjelaskan cara menyiapkan backend Supabase cloud untuk TanggalTua (Fase 2), menjalankan migrasi SQL, mengonfigurasi autentikasi dan Cloudflare Turnstile, mempromosikan admin pertama, memverifikasi keamanan RLS, serta melakukan deployment ke Vercel.

## 1. Prasyarat & Arsitektur Dual-Mode

TanggalTua mendukung dua mode backend data yang dipilih melalui `NEXT_PUBLIC_DATA_BACKEND` di `src/lib/config/env.ts`:

- `mock`: seluruh data dan simulasi akun berjalan di memori/browser lokal (`src/lib/repositories/mock/`), cocok untuk pengembangan offline atau demo tanpa proyek Supabase. Pada mode ini, `MOCK_DEMO_ACCOUNTS` tersedia di UI demo.
- `supabase`: seluruh pembacaan publik memakai view bebas PII (`public_*_view`), autentikasi memakai Supabase Auth, dan seluruh mutasi berjalan melalui fungsi PostgreSQL `SECURITY DEFINER` (`rpc_*`) pada `src/lib/repositories/supabase/`. Demo account switcher otomatis disembunyikan.

Aturan resolusi mode di `src/lib/config/env.ts`:
- Jika `NEXT_PUBLIC_DATA_BACKEND=mock`, aplikasi selalu memakai mode `mock` meskipun URL/key Supabase terisi.
- Jika `NEXT_PUBLIC_DATA_BACKEND=supabase`, variabel `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` wajib diisi (jika kosong, aplikasi melempar error konfigurasi).
- Jika `NEXT_PUBLIC_DATA_BACKEND` dikosongkan, aplikasi memilih `supabase` saat URL dan anon key terisi, atau jatuh ke `mock` jika salah satunya kosong.

Prasyarat sebelum memulai:
- Node.js 20+ dan npm terpasang.
- Akun Supabase (proyek cloud baru atau aktif).
- (Disarankan untuk produksi) Akun Cloudflare untuk widget Turnstile captcha pada halaman masuk dan daftar.

## 2. Variabel Lingkungan

Salin `.env.example` menjadi `.env.local` untuk pengembangan lokal:

```powershell
Copy-Item .env.example .env.local
```

Daftar lengkap variabel di `.env.example`:

```dotenv
# Mode backend data: "mock" (data lokal tanpa Supabase) atau "supabase".
# Jika dikosongkan, aplikasi memilih "supabase" saat URL dan anon key terisi, atau "mock" jika belum diisi.
NEXT_PUBLIC_DATA_BACKEND=mock

# URL project Supabase dan anon/publishable key (wajib saat NEXT_PUBLIC_DATA_BACKEND=supabase).
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Opsional: Cloudflare Turnstile site key untuk captcha pada sign up dan sign in.
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
```

Untuk mengaktifkan backend Supabase secara lokal, ubah `.env.local` menjadi:

```dotenv
NEXT_PUBLIC_DATA_BACKEND=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-atau-publishable-key>
NEXT_PUBLIC_TURNSTILE_SITE_KEY=<cloudflare-turnstile-site-key>
```

Jangan simpan Service Role Key atau Turnstile Secret Key di `.env.local` maupun variabel `NEXT_PUBLIC_*`. Aplikasi frontend TanggalTua hanya memakai anon key dan seluruh hak akses admin dijalankan melalui RLS serta RPC `SECURITY DEFINER`.

## 3. Urutan Migrasi SQL & Seed Data

Jalankan keempat file di `supabase/migrations/` melalui **Supabase Dashboard -> SQL Editor** secara berurutan dari `0001` sampai `0004`:

1. `supabase/migrations/0001_schema.sql`
   Membuat ekstensi `pgcrypto`, 7 tabel domain (`profiles`, `places`, `menu_items`, `price_entries`, `reviews`, `crowd_reports`, `moderation_reports`), constraint validasi, index, serta trigger otomatis pembuatan baris `profiles` saat user baru mendaftar di `auth.users`.
2. `supabase/migrations/0002_rls_and_views.sql`
   Mengaktifkan RLS pada seluruh 7 tabel domain, membuat fungsi `public.is_admin()`, mencabut akses langsung `anon` pada tabel mentah, menetapkan kebijakan `SELECT` ketat milik sendiri/admin untuk `authenticated`, dan membuat 5 view publik bebas PII (`public_places_view`, `public_menu_items_view`, `public_price_entries_view`, `public_reviews_view`, `public_crowd_reports_view`).
3. `supabase/migrations/0003_rpc_functions.sql`
   Membuat helper internal (`require_active_contributor`, `require_admin`), RPC user terautentikasi (`rpc_get_my_contributions`, `rpc_suggest_place`, `rpc_submit_price`, `rpc_upsert_review`, `rpc_submit_crowd_report`, `rpc_report_content`), dan RPC admin (`rpc_admin_get_queue`, `rpc_admin_resolve_place`, `rpc_admin_update_active_place`, `rpc_admin_resolve_price_flag`, `rpc_admin_resolve_review`, `rpc_admin_merge_menu_item`, `rpc_admin_hide_menu_item`, `rpc_admin_set_user_ban`, `rpc_admin_get_trial_metrics`).
4. `supabase/migrations/0004_seed_tembalang.sql`
   Mengisi data awal Tembalang secara idempoten (`ON CONFLICT (id) DO NOTHING`).

Fakta terverifikasi isi `0004_seed_tembalang.sql`:
- Memasukkan **32 tempat aktif** (`status = 'active'`, `is_seed = true`, `created_by = NULL`) dan **103 menu dasar aktif** (`status = 'active'`, `is_seed = true`, `created_by = NULL`).
- Memasukkan **nol** `price_entries`, **nol** `reviews`, **nol** `crowd_reports`, dan **nol** `moderation_reports`.
- Sebagai catatan, `src/lib/seed/tembalang.ts` memiliki 106 menu total di 33 tempat, tetapi 3 menu milik tempat demo `pending` (`p33`) sengaja dikecualikan agar antrean moderasi awal bersih di produksi.

Jika `src/lib/seed/tembalang.ts` diubah dan SQL seed perlu dibuat ulang, jalankan:

```powershell
npm run db:seed-sql
```

Perintah ini menjalankan `node scripts/generate-supabase-seed.mjs` untuk menulis ulang `supabase/migrations/0004_seed_tembalang.sql` dengan UUIDv5 deterministik.

## 4. Konfigurasi Supabase Auth & Cloudflare Turnstile

Ikuti langkah berikut di **Supabase Dashboard**:

1. **Nonaktifkan "Confirm email" (Decision 1A)**
   - Buka **Authentication -> Providers -> Email** (atau **Sign In / Providers -> Email**).
   - Pastikan provider **Email** aktif dan matikan opsi **"Confirm email"**.
   - Dengan pengaturan ini, akun baru yang mendaftar lewat email + kata sandi langsung aktif tanpa menunggu verifikasi email, dan tidak ada pembatasan domain `.ac.id`.
2. **Aktifkan Cloudflare Turnstile pada Attack Protection**
   - Buat widget Turnstile di Cloudflare Dashboard untuk mendapatkan **Site Key** dan **Secret Key**. Masukkan domain produksi Vercel serta `localhost` ke daftar hostname widget.
   - Di aplikasi TanggalTua (`.env.local` dan environment variables Vercel), isi `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dengan **Site Key**.
   - Di Supabase Dashboard, buka **Authentication -> Attack Protection** (atau **Bot and Abuse Protection**), aktifkan **Enable Captcha protection**, pilih provider **Cloudflare Turnstile**, lalu tempel **Secret Key** dari Cloudflare.
   - Saat `NEXT_PUBLIC_TURNSTILE_SITE_KEY` terisi, `TurnstileWidget` di `/login` otomatis meminta token captcha sebelum `signIn` dan `signUp` dikirim ke Supabase Auth.

## 5. Promosi Admin Pertama

1. Daftar satu akun terlebih dahulu melalui halaman `/login` (tab daftar) pada aplikasi yang sudah terhubung ke Supabase, atau buat user di **Authentication -> Users**.
2. Jalankan SQL berikut di **Supabase Dashboard -> SQL Editor** dengan mengganti alamat email sesuai akun Anda:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (
  SELECT id
  FROM auth.users
  WHERE email = 'admin@contoh.com'
)
RETURNING id, role;
```

3. Verifikasi hasilnya mengembalikan 1 baris dengan `role = 'admin'`, lalu keluar dan masuk ulang di aplikasi agar role admin terbaca pada sesi aktif.

## 6. Checklist Verifikasi Keamanan RLS, View, & Smoke Test Live

Jalankan pemeriksaan berikut setelah migrasi selesai dan aplikasi terhubung ke Supabase cloud.

### A. Verifikasi RLS & View Publik (Anon vs Authenticated)

Gunakan `curl` atau PowerShell `Invoke-RestMethod` terhadap endpoint REST Supabase (`$SUPABASE_URL/rest/v1/...`) dengan header `apikey: <NEXT_PUBLIC_SUPABASE_ANON_KEY>` dan `Authorization: Bearer <NEXT_PUBLIC_SUPABASE_ANON_KEY>` (role `anon`):

- [ ] **Tabel mentah tertutup untuk `anon`**: `GET /rest/v1/profiles?select=*`, `GET /rest/v1/price_entries?select=*`, `GET /rest/v1/reviews?select=*`, `GET /rest/v1/crowd_reports?select=*`, dan `GET /rest/v1/moderation_reports?select=*` (serta `places` dan `menu_items`) harus ditolak (`401` atau `403` / permission denied).
- [ ] **View publik terbuka dan bebas PII untuk `anon`**:
  - `GET /rest/v1/public_places_view?select=*` mengembalikan 32 tempat aktif tanpa `created_by`.
  - `GET /rest/v1/public_menu_items_view?select=*` mengembalikan 103 menu dasar aktif tanpa `created_by`.
  - `GET /rest/v1/public_price_entries_view?select=*` tidak mengandung `user_id` maupun `email`.
  - `GET /rest/v1/public_reviews_view?select=*` tidak mengandung `user_id` maupun `email`.
  - `GET /rest/v1/public_crowd_reports_view?select=*` tidak mengandung `user_id` maupun `email`.
- [ ] **View publik hanya baca-saja untuk `anon`**:
  - `POST`, `PATCH`, atau `DELETE` ke `/rest/v1/public_places_view` dengan token `anon` harus gagal.
- [ ] **RPC admin & helper tertutup untuk `anon` dan user biasa**:
  - `POST /rest/v1/rpc/is_admin` atau `POST /rest/v1/rpc/rpc_admin_get_trial_metrics` dengan key `anon` harus gagal.
  - Memanggil `rpc_admin_*` menggunakan JWT akun `user` biasa (non-admin) juga harus ditolak dengan error `42501` (`Akses khusus admin`).

### B. Smoke Test Alur Aplikasi Live

- [ ] **Daftar instan + Turnstile**: buka `/login`, daftar akun baru dengan email dan kata sandi valid + selesaikan Turnstile. Akun langsung login tanpa konfirmasi email, dan banner/switcher demo mock tidak tampil.
- [ ] **Input harga & batas anomali `> 50%`**: kirim harga normal untuk sebuah menu lalu periksa tampil di detail tempat dan `/profil`. Untuk menguji deteksi anomali, setelah ada minimal 2 entri harga `active` pada menu yang sama, kirim harga yang menyimpang lebih dari `50%` dari median hingga 3 entri harga aktif terbaru; entri harus tersimpan dengan status `flagged` (tidak langsung mengubah harga tampilan publik) dan muncul di antrean moderasi admin.
- [ ] **Review unik per user per tempat**: kirim ulasan pada suatu tempat, lalu kirim ulang pada tempat yang sama; sistem memperbarui ulasan yang sama (upsert) bukan menggandakan baris review.
- [ ] **Cooldown laporan kepadatan 60 menit**: kirim laporan kepadatan (`1`, `2`, atau `3`) pada suatu tempat, lalu kirim ulang di tempat yang sama sebelum 60 menit; permintaan kedua harus ditolak dengan pesan cooldown 60 menit.
- [ ] **Panel admin (`/admin`) & metrik awal**: masuk dengan akun admin yang sudah dipromosikan, buka `/admin`, dan pastikan metrik dari `rpc_admin_get_trial_metrics` dimulai dari **32 tempat aktif** dan **0 data komunitas non-seed** sebelum aktivitas uji coba dilakukan (atau bertambah sesuai uji coba di atas).

## 7. Catatan Deployment Vercel

1. Hubungkan repositori ke proyek Vercel.
2. Pada **Project Settings -> Environment Variables**, isi keempat variabel berikut untuk environment **Production** (dan **Preview** jika ingin environment preview juga memakai Supabase):
   - `NEXT_PUBLIC_DATA_BACKEND=supabase`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
3. Pastikan perintah build menggunakan default Next.js:
   - Build Command: `npm run build`
   - Install Command: `npm install`
4. Setelah deploy selesai, tambahkan domain Vercel (`https://<app>.vercel.app` atau domain kustom) ke daftar **Allowed Hostnames** pada widget Cloudflare Turnstile dan ke **Authentication -> URL Configuration -> Site URL** di Supabase Dashboard agar perilaku autentikasi konsisten.

## 8. Catatan Jujur Ruang Lingkup Verifikasi

Pengujian otomatis lokal di repositori ini berjalan terhadap adapter mock dan test unit terisolasi dengan client Supabase yang dimock (`vitest`), serta pemeriksaan static typecheck, lint, dan build Next.js. Verifikasi otomatis lokal **belum** menjalankan instance Supabase/PostgreSQL live; oleh karena itu seluruh checklist RLS, view publik, Turnstile, dan smoke test end-to-end pada Bagian 6 wajib dijalankan secara langsung begitu proyek Supabase cloud tersedia.
