# Product Requirements Document (PRD): TanggalTua

- **Versi:** 1.1 (Final untuk Persetujuan)
- **Tanggal:** 4 Desember 2026
- **Target Stack:** Next.js (App Router, TypeScript) + Supabase (PostgreSQL, Auth, RLS)
- **Strategi Pengerjaan:** *Frontend-first* (Fase 1), dilanjutkan integrasi *Backend* Supabase (Fase 2)

---

## 1. Ringkasan Eksekutif & Latar Belakang (*Intent & Why*)

**TanggalTua** adalah aplikasi web *mobile-first* berbasis komunitas yang membantu mahasiswa Universitas Diponegoro (Undip) Tembalang menemukan tempat makan yang **murah**, **berporsi layak**, dan **tidak ramai**—terutama di akhir bulan saat anggaran mahasiswa menipis.

Mahasiswa berkontribusi melaporkan harga menu terbaru, menilai porsi/rasa/kebersihan, serta melaporkan kondisi kepadatan tempat makan. Data komunitas ini diolah secara otomatis menjadi **skor *Value for Money* (VfM)**, **peta harga per kawasan**, **pola jam paling sepi**, dan **tren kenaikan harga** pada dashboard publik.

### Masalah yang Diselesaikan
1. Harga menu di warung/tempat makan sekitar kampus tidak transparan dan sering berubah tanpa pembaruan informasi.
2. Rating di platform peta/ulasan umum tidak menilai kecocokan harga terhadap porsi untuk anggaran mahasiswa.
3. Tidak tersedia informasi jam ramai dan jam sepi untuk menghindari antrean panjang.
4. Mahasiswa (khususnya anak kos dan perantau) kesulitan menyaring opsi makan murah sekaligus mengenyangkan saat akhir bulan.
5. Belum ada dataset agregat yang memantau dinamika harga makanan di kawasan sekitar kampus Undip Tembalang.

### Tujuan Produk
1. Menyediakan platform pencarian tempat makan hemat berbasis data komunitas mahasiswa.
2. Membangun dataset terstruktur mengenai harga menu (beserta riwayatnya) dan tingkat keramaian di sekitar Undip Tembalang.
3. Menyajikan analitik dan dashboard publik yang langsung membantu keputusan makan sehari-hari mahasiswa.

---

## 2. Target Pengguna & Persona

| Persona | Deskripsi | Hak Akses | Kebutuhan Utama |
| :--- | :--- | :--- | :--- |
| **Mahasiswa Pencari Makan** *(Anak kos & perantau Undip)* | Pengunjung publik yang mencari makan sesuai budget dan waktu luang. | **Publik (tanpa login)** untuk membaca seluruh direktori, peta, detail, dan dashboard. | Filter cepat berdasarkan budget Rp X, jarak, dan status *"Sepi Sekarang"*; melihat skor VfM dan menu termurah. |
| **Kontributor Data** *(Mahasiswa terautentikasi)* | Pengguna terdaftar yang ikut memperbarui harga, memberi ulasan, dan melapor keramaian. | **Wajib login** untuk menulis data; identitas **anonim di publik**. | Alur input harga `< 30 detik`, riwayat kontribusi pribadi di halaman profil, kepastian ulasan tidak menampilkan identitas asli. |
| **Admin Moderator** | Pengelola platform selama masa uji dan operasional komunitas. | **Login dengan role `admin`**. | Memverifikasi usulan tempat makan baru, meninjau *flag* harga anomali/duplikat/spam, memoderasi ulasan bermasalah, memantau metrik uji coba. |

---

## 3. Ruang Lingkup, Non-Goals, & Anti-Goals

### Dalam Ruang Lingkup (*In-Scope*)
- Aplikasi web responsif *mobile-first* khusus wilayah sekitar kampus **Undip Tembalang, Semarang**.
- Klaster kawasan Tembalang awal untuk agregasi peta & dashboard *(usulan asisten)*: `Banjarsari`, `Gondang`, `Baskoro`, `Sirojudin`, `Bulusan`, `Timoho`, `Mulawarman / Ngesrep`, dan `Area Kampus / Jatisari`.
- Dapat diakses publik melalui *deployment* web online.

### Bukan Ruang Lingkup (*Non-Goals*)
- Tidak mencakup sistem pemesanan makanan (*ordering*), pembayaran digital/checkout (*payment*), ataupun layanan pesan-antar (*delivery*).
- Tidak mencakup pembuatan aplikasi *native* Android/iOS maupun integrasi perangkat kasir (POS) pemilik warung.
- Tidak mencakup login OAuth pihak ketiga atau kunci wajib email `@students.undip.ac.id` pada rilis awal.

### Anti-Goals (Kegagalan Produk Meskipun Berjalan Secara Teknis)
- Alur input harga membutuhkan `> 30 detik` atau terlalu banyak kolom wajib sehingga kontributor malas melapor.
- Skor *Value for Money* muncul hanya dari 1 ulasan tunggal atau rusak oleh entri harga spam (mis. Rp 100 atau Rp 5.000.000).
- Filter *"Sepi Sekarang"* kosong di hampir semua tempat pada masa uji 30 pengguna karena tidak menerapkan *fallback* pola historis.
- Identitas asli pengulas (nama, email, atau `user_id`) terekspos di halaman publik atau respons API publik.
- UI terikat erat langsung ke query mentah Supabase sehingga memaksa perombakan besar komponen saat transisi dari Fase 1 (*frontend-first*) ke Fase 2 (*backend*).

---

## 4. Pendekatan Arsitektur (*Approaches*)

Karena proyek memakai **Next.js + Supabase** dengan urutan pengerjaan **frontend dulu baru backend**, tiga pendekatan dipertimbangkan:

| Pendekatan | Cara Kerja | Trade-off | Status |
| :--- | :--- | :--- | :--- |
| **A. *Repository Layer* Terabstraksi + Modul Domain Murni** | Halaman Next.js hanya berkomunikasi dengan kontrak *repository* TypeScript dan fungsi domain murni (`lib/domain/`). Fase 1 memakai *mock repository* persisten browser (`localStorage` + *seed* Tembalang). Fase 2 menukar adapter *repository* ke Supabase tanpa merombak UI. | Sedikit *boilerplate* interface di Fase 1, tetapi seluruh alur (input `<30s`, skor VfM, kepadatan *hybrid*, moderasi) teruji nyata sejak Fase 1 dan migrasi Fase 2 minim *refactor*. | **Dipilih (Keputusan User)** |
| **B. Data Statis Langsung di Komponen lalu Tulis Ulang** | Fase 1 menempelkan JSON statis langsung ke komponen React; Fase 2 menulis ulang komponen memakai query Supabase langsung. | UI awal cepat selesai, namun alur tulis data, login wajib, dan skor dinamis tidak bisa diuji di Fase 1 dan memicu *refactor* besar di Fase 2. | Ditolak |
| **C. *Mock* via Next.js Route Handlers (`/api/*`)** | Fase 1 membuat seluruh endpoint `/api/*` dengan penyimpanan memori/JSON lalu `fetch` dari klien; Fase 2 isi handler diganti ke Supabase. | Menambah lapisan HTTP ekstra untuk operasi yang dapat dilayani langsung oleh Next.js + Supabase SDK, serta penyimpanan memori rawan hilang di lingkungan *serverless*. | Ditolak |

---

## 5. Kebutuhan Fungsional & Aturan Bisnis

### 5.1 Autentikasi, Akun Pengguna, & Anonimitas
- **Jelajah Terbuka:** Seluruh halaman pencarian, daftar, peta, detail tempat makan, dan dashboard analitik dapat diakses **tanpa login**.
- **Wajib Login untuk Kontribusi *(Keputusan User)*:** Tindakan menulis data—menambah/memperbarui harga, menulis ulasan, mengirim laporan kepadatan, mengusulkan tempat makan baru, dan melaporkan data bermasalah (*flag*)—mewajibkan pengguna login. Jika belum login, aksi tersebut mengarahkan ke modal/halaman login dengan pengembalian mulus ke halaman asal (*redirect back*).
- **Metode Akun *(Keputusan User: Opsi A + Usulan Domain Bebas)*:** Daftar dan masuk menggunakan **email + password standar** tanpa kunci domain `@students.undip.ac.id` dan **langsung aktif tanpa tautan konfirmasi email**, agar uji coba 30 pengguna awal tidak terhambat kuota SMTP bawaan Supabase (~2–4 email/jam). Untuk menahan akun buangan di Fase 2, pendaftaran dan aksi autentikasi dilengkapi **proteksi anti-bot (mis. Cloudflare Turnstile)**, *rate limit*, serta moderasi `is_banned`. Kata sandi di-hash oleh mekanisme autentikasi (Supabase Auth pada Fase 2).
- **Profil Pengguna:** Menampilkan informasi akun dasar dan **riwayat kontribusi pribadi** pengguna (daftar harga yang pernah dikirim, ulasan pribadi yang bisa disunting, dan status usulan tempat makan).
- **Ulasan Tanpa Identitas:** Pada tampilan publik (kartu ulasan, log pembaruan harga, detail tempat), kontributor hanya ditampilkan dengan label generik anonim (mis. `"Mahasiswa Undip"`). Sistem tetap menyimpan `user_id` secara privat di penyimpanan data untuk anti-spam, pembatasan duplikat, penghitungan metrik pengguna aktif, dan penindakan admin.

### 5.2 Daftar, Peta Interaktif, & Halaman Detail Tempat Makan
- **Peta Interaktif *(Keputusan User)*:** Menggunakan peta interaktif berbasis OpenStreetMap/Leaflet (tanpa API key berbayar) yang terpusat di kawasan Undip Tembalang (`~ -7.0504, 110.4384`).
  - Pin tempat makan diberi kode warna berdasarkan rentang harga rata-rata menu utama atau tingkat keterjangkauan VfM.
  - Mengetuk pin menampilkan kartu ringkas (nama, kategori, estimasi harga termurah/rata-rata, skor VfM, status kepadatan saat ini, dan tautan ke halaman detail).
- **Perhitungan Jarak *(Usulan Asisten)*:** Menggunakan rumus jarak Haversine antara koordinat tempat makan `(lat, lng)` dan posisi GPS pengguna jika izin lokasi diberikan, dengan *fallback* otomatis ke titik referensi **Bundaran / Gerbang Utama Undip Tembalang** (`-7.0504, 110.4384`).
- **Halaman Detail Tempat Makan:**
  - Informasi umum: nama, kategori, kawasan (*zone*), alamat singkat, jam operasional, jarak, serta tombol buka arah di Google Maps eksternal.
  - Ringkasan skor VfM (atau badge *"Baru (X/3 ulasan)"* jika ulasan `< 3`), rata-rata 3 dimensi rating (Porsi, Rasa, Kebersihan), dan status kepadatan *hybrid* saat ini.
  - **Daftar Menu & Harga:** Setiap item menu menampilkan harga terbaru tervalidasi, waktu pembaruan terakhir, serta akses ke **riwayat perubahan harga** item tersebut.
  - **Heatmap Jam Ramai:** Visualisasi kepadatan rata-rata per hari & jam untuk tempat tersebut beserta ringkasan **"Jam Paling Sepi"**.
  - **Daftar Ulasan Anonim:** Diurutkan dari terbaru, menampilkan 3 rating dimensi, tag cepat opsional, komentar singkat, dan tombol *"Laporkan"* untuk moderasi.
  - **Tombol Aksi Cepat:** `+ Update Harga` (utama), `+ Lapor Kepadatan`, `+ Tulis Ulasan`, dan `Tambah Menu` (membuka modal cepat yang sama dalam mode menu baru).
- **Usul Tempat Makan Baru (`suggestPlace`) *(Keputusan Asisten)*:** Kontributor wajib mengisi nama tempat, kategori, kawasan, mengetuk titik pin perkiraan pada mini-peta Tembalang *(terisi awal otomatis di GPS atau pusat kawasan)*, serta menyertakan **1 menu awal beserta harganya** dalam satu pengiriman atomik. Selama tempat berstatus `pending`, anak data ikut tersembunyi dari publik; saat admin menyetujui (`pending` -> `active`), tempat beserta menu dan harga awalnya tayang bersamaan.

### 5.3 Input & Pembaruan Harga Menu (`< 30 Detik`)
- **Alur Cepat (Maks 3 Langkah dalam 1 Bottom Sheet / Modal):**
  1. Pilih menu yang sudah terdaftar di tempat tersebut *(dibantu autocomplete untuk mencegah duplikasi nama menu)* **atau** ketik nama menu baru + pilih kategori singkat (`Makanan Utama`, `Lauk/Tambahan`, `Minuman`, `Paket Hemat`). Menu baru langsung tayang (*publish-first*) bersama harga awalnya agar target `< 30 detik` terpenuhi.
  2. Isi nominal harga (`Rp`, keyboard numerik mobile + tombol nominal cepat opsional seperti `+1.000`, `10rb`, `12rb`, `15rb`).
  3. *(Opsional 1-tap)* Pilih kondisi kepadatan saat ini (`Sepi` / `Sedang` / `Ramai`) untuk sekalian mengirim laporan kepadatan dalam satu kali simpan.
- **Riwayat Harga (*Append-Only*):** Setiap pembaruan harga disimpan sebagai entri baru berstempel waktu pada `price_entries` (tidak menimpa entri lama) sehingga tren kenaikan harga dapat dihitung akurat.

### 5.4 Validasi Kualitas Data & Anti-Spam
Seluruh aturan validasi dijalankan di domain layer (Fase 1) dan wajib ditegakkan pula di server/database (Fase 2):
1. **Batas Harga Wajar *(Usulan Asisten)*:** Nominal harga per item harus berada di rentang **`Rp 2.000` – `Rp 150.000`**. Nilai di luar rentang langsung ditolak (*hard reject*) dengan pesan kesalahan informatif.
2. **Deteksi Anomali Lonjakan Harga vs Laporan Komunitas *(Keputusan Asisten)*:**
   - **Auto-flag sistem:** Jika sebuah item menu sudah memiliki minimal `2` entri harga aktif sebelumnya, dan harga baru menyimpang **`> 50%`** (lebih mahal atau lebih murah) dari median 3 entri aktif terakhir, entri tersimpan dengan status **`flagged`** dan tidak menggantikan harga publik sebelum disetujui admin. Jika disetujui (`active`), harga terbaru berlaku; jika ditolak (`rejected`), entri disembunyikan.
   - **Laporan komunitas (`moderation_reports`):** Ketika pengguna menekan *"Laporkan"* pada harga, ulasan, menu, atau tempat yang sudah `active`, entri tersebut **tetap `active` (masih tampil publik)** sementara tiket laporan berstatus `open` sampai admin memutuskannya, guna mencegah penyalahgunaan 1-klik untuk menyembunyikan ulasan jujur.
3. **Deteksi Duplikat & *Rate Limit* *(Usulan Asisten)*:**
   - Pengguna yang sama tidak dapat mengirim harga identik untuk item menu yang sama dalam **24 jam** terakhir.
   - Maksimal **10 entri harga per jam** per pengguna.
   - Maksimal **1 ulasan per tempat makan per pengguna** (pengguna dapat menyunting ulasannya sendiri alih-alih membuat ulasan ganda).
   - Maksimal **1 laporan kepadatan per tempat makan setiap 60 menit** per pengguna.
4. **Minimal Review Sebelum Skor Tampil *(Usulan Asisten)*:** Skor *Value for Money* dan rating agregat baru ditampilkan apabila tempat makan memiliki **minimal `3` ulasan aktif**. Tempat makan dengan `< 3` ulasan menampilkan status `"Baru (X/3 ulasan)"` dan tidak masuk urutan rekomendasi skor VfM teratas.

### 5.5 Ulasan, Rating, & Skor *Value for Money* (VfM)
- **Dimensi Rating (Skala 1–5):**
  - `portion_rating`: Kesesuaian banyaknya porsi terhadap harga.
  - `taste_rating`: Kualitas rasa makanan.
  - `cleanliness_rating`: Kebersihan tempat dan penyajian.
  - Komentar opsional (maks 500 karakter) dan tag cepat opsional (mis. `"Porsi kenyang"`, `"Nasi bebas"`, `"Air gratis"`, `"Parkir sempit"`).
- **Rumus Skor *Value for Money* (Skala `0–100`) *(Usulan Asisten)*:**
  Ditentukan secara deterministik di modul domain agar identik antara Fase 1 dan Fase 2:
  1. **Syarat Kelayakan:** `active_review_count >= 3` **dan** terdapat minimal `1` harga menu aktif. Jika tidak terpenuhi, `vfm_score = null`.
  2. **Harga Representatif (`P_rep`):** Median dari harga aktif terbaru tiap menu berkategori `Makanan Utama` (atau `Paket Hemat`) di tempat tersebut; jika belum ada menu kategori tersebut, gunakan median seluruh menu aktif tempat tersebut.
  3. **Skor Kualitas Terbobot (`Q`, skala `0..1`):**
     $$\text{Q} = \frac{0.50 \times \bar{R}_{\text{porsi}} + 0.30 \times \bar{R}_{\text{rasa}} + 0.20 \times \bar{R}_{\text{kebersihan}}}{5}$$
     *(Porsi diberi bobot 50% sesuai fokus utama mahasiswa mencari porsi layak).*
  4. **Skor Keterjangkauan (`A`, skala `0..1`):**
     - `A = 1.0` jika `P_rep <= 10.000`
     - `A = 0.0` jika `P_rep >= 35.000`
     - `A = (35.000 - P_rep) / (35.000 - 10.000)` untuk `10.000 < P_rep < 35.000`
  5. **Skor VfM Final (`0–100`):**
     $$\text{VfM} = \text{round}\big((0.60 \times Q + 0.40 \times A) \times 100\big)$$

### 5.6 Laporan Kepadatan *Hybrid* & Filter "Sepi Sekarang"
- **Skala Input Kepadatan:** `1 = Sepi`, `2 = Sedang`, `3 = Ramai`.
- **Aturan Penentuan Status Kepadatan Saat Ini *(Keputusan User: Hybrid + Parameter Asisten)*:**
  1. **Lapisan 1 — *Live* (90 Menit Terakhir):** Hitung rata-rata seluruh laporan dalam 90 menit terakhir untuk tempat makan terkait. Jika terdapat minimal `1` laporan:
     - `< 1.67` -> `sepi`, `1.67–2.33` -> `sedang`, `> 2.33` -> `ramai`.
     - Sumber ditandai `live`, tampilkan waktu relatif (mis. `"Sepi · dilaporkan 20 mnt lalu"`).
  2. **Lapisan 2 — *Fallback* Pola Historis:** Jika tidak ada laporan dalam 90 menit terakhir, agregasikan seluruh laporan historis untuk tempat tersebut pada **rentang hari yang sama (`Senin–Jumat` vs `Sabtu–Minggu`)** dan **jam WIB yang sama**. Jika terdapat minimal `2` sampel historis:
     - Konversi rata-rata ke `sepi` / `sedang` / `ramai` dengan ambang yang sama.
     - Sumber ditandai `historical`, tampilkan label transparan (mis. `"Biasanya sepi di jam ini"`).
  3. **Lapisan 3 — Belum Cukup Data:** Jika keduanya tidak terpenuhi, status menjadi `unknown` (`"Belum cukup data"`).
- **Perilaku Filter `"Sepi Sekarang"`:** Mengembalikan tempat makan berstatus `sepi` (baik `live` maupun `historical`), dengan hasil bersumber `live` selalu diurutkan lebih dahulu sebelum `historical`.

### 5.7 Pencarian, Filter, & Pengurutan
- **Pencarian teks:** Nama tempat makan, nama menu, atau kawasan.
- **Filter yang tersedia:**
  - **Budget maksimal:** Preset cepat (`<= Rp 10rb`, `<= Rp 15rb`, `<= Rp 20rb`, `<= Rp 25rb`) atau input nominal kustom `Rp X` (mencocokkan tempat yang punya minimal `1` menu `Makanan Utama`/`Paket Hemat` aktif `<= Rp X`).
  - **Jarak:** `< 500 m`, `< 1 km`, `< 2 km`, `Semua`.
  - **Kawasan:** Klaster Tembalang.
  - **Kategori Tempat:** `Warteg`, `Ayam/Penyetan`, `Nasi Goreng/Mie`, `Soto/Bakso/Berkuah`, `Warmindo/Burjo`, `Kantin/Kafe Mahasiswa`, `Lainnya`.
  - **Rating Minimal:** Mis. Porsi `>= 4.0` atau Rata-rata `>= 4.0`.
  - **Toggle `"Sepi Sekarang"`**.
- **Pengurutan (*Sorting*):**
  1. *Skor Value for Money* Tertinggi *(default; tempat tanpa skor diletakkan di bawah)*
  2. Harga Menu Termurah
  3. Terdekat
  4. Rating Porsi Tertinggi

### 5.8 Dashboard Analitik Publik
Dapat diakses publik tanpa login, dengan filter rentang waktu (`30 hari`, `90 hari`, `Semua`) dan kawasan:
1. **Rata-Rata Harga per Kawasan (dan Visualisasi Peta Harga):** Grafik batang & peta ringkasan klaster Tembalang yang membandingkan rata-rata harga menu utama antar kawasan.
2. **Heatmap Jam Ramai Agregat:** Matriks 7 hari × jam operasional (06:00–23:00 WIB) yang menyoroti jam paling padat vs jam paling sepi di sekitar kampus.
3. **Tren Kenaikan Harga:** Grafik garis rata-rata harga menu utama mingguan/bulanan dari riwayat `price_entries`, beserta daftar item/warung yang mengalami kenaikan tertinggi.
4. **Rekomendasi *"Makan Terbaik di Bawah Rp X"*:** Pemilih nominal Rp X (default `Rp 15.000`) yang menampilkan 5–10 kombinasi menu & tempat makan dengan skor VfM tertinggi di bawah batas tersebut.

### 5.9 Panel Moderasi Admin
Halaman `/admin` khusus akun ber-role `admin` yang berisi:
1. **Antrean & Pengelolaan Tempat Makan *(Keputusan Asisten)*:** Menyetujui (`active`), menyunting koordinat/kawasan sebelum tayang, atau menolak (`rejected`) usulan tempat baru; serta kemampuan menyunting atau menonaktifkan (`closed`) tempat makan yang sudah `active` (mis. warung tutup permanen atau laporan salah titik).
2. **Antrean *Flag* Harga Anomali & Laporan Komunitas:** Meninjau harga yang menyimpang `> 50%` atau dilaporkan pengguna (`Approve` atau `Reject/Hide`).
3. **Moderasi Ulasan, Menu Duplikat, & Penindakan Akun *(Keputusan Asisten)*:**
   - Menyembunyikan ulasan spam/kasar (`rejected`).
   - Menggabungkan menu duplikat/typo (`mergeMenuItem`: memindahkan seluruh `price_entries` ke menu kanonik) atau menyembunyikan menu spam (`hideMenuItem`).
   - Menangguhkan akun (`is_banned`) penyalahguna berulang yang langsung memblokir penulisan baru, disertai opsi admin *(default aktif)* untuk otomatis menyembunyikan (`rejected`) seluruh kontribusi harga/ulasan aktif milik akun tersebut.
4. **Monitor Indikator Uji Coba *(Keputusan User)*:** Menampilkan progres aktual terhadap target (`>= 30` tempat makan aktif di direktori—dapat dipenuhi oleh *pre-seed* nyata maupun usulan baru, serta `>= 300` entri harga, `>= 100` ulasan, dan `>= 30` pengguna aktif yang dihitung murni dari kontribusi non-seed `is_seed = false`).

---

## 6. Kebutuhan Non-Fungsional

1. **Mobile-First & Ergonomi:** Desain memprioritaskan viewport ponsel (`360px–430px`) dengan navigasi bawah (*bottom navigation*) untuk akses cepat ke **Jelajah**, **Peta**, **Dashboard**, dan **Profil**, serta mendukung viewport desktop/tablet secara responsif.
2. **Kecepatan Input:** Alur tambah/perbarui harga dapat diselesaikan dalam `< 30 detik` dari halaman detail tempat makan.
3. **Integritas & Kualitas Data:** Seluruh aturan validasi rentang harga, duplikasi, dan ambang ulasan ditegakkan di domain layer dan diperkuat di tingkat database/RLS pada Fase 2.
4. **Privasi & Keamanan Dasar:**
   - Kata sandi di-hash oleh Supabase Auth.
   - Endpoint/query publik **dilarang** mengembalikan `email` atau `user_id` milik pengulas/pelapor harga; gunakan *database view* atau proyeksi terkurasi pada Fase 2.
   - Seluruh input teks (nama tempat, menu, komentar) disanitasi/di-escape untuk mencegah XSS.
5. **Ketersediaan Publik:** Dapat di-deploy online (Next.js App Router + Supabase Cloud) tanpa ketergantungan API peta berbayar.
6. **Arah Desain Visual, `design.md`, & Anti-AI-Slop *(Keputusan User)*:**
   - Sebelum komponen UI dibangun pada Fase 1, wajib dibuat file **`design.md`** sebagai sumber acuan tunggal untuk palet warna, tipografi, skala spasi, radius, elevasi, ikonografi, dan dial *liveliness* agar seluruh halaman konsisten.
   - Mengusung tema **hijau segar bergaya aplikasi layanan harian (inspirasi warna Gojek / Grab)** dengan identitas khas TanggalTua (tanpa meniru tata letak produk lain secara mentah).
   - Mematuhi prinsip **anti-AI-slop**: kontras warna memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3:1` teks besar), target sentuh minimal `44px`, aksesibilitas keyboard penuh, bebas gradien biru-ungu/glow dekoratif/angka fiktif, serta setiap tampilan data wajib menyediakan state *loading*, *empty*, dan *error* yang menjelaskan penyebab dan langkah berikutnya.

---

## 7. Model Data & Kontrak Fase 1 ke Fase 2

Agar transisi dari Fase 1 (*Frontend-first*) ke Fase 2 (*Backend Supabase*) berjalan mulus sesuai **Pendekatan A**, entitas data dan antarmuka *repository* diselaraskan sejak awal:

### 7.1 Entitas Utama (Selaras dengan Tabel PostgreSQL Supabase)
- **`profiles`**: `id (uuid, ref auth.users)`, `role ('user' | 'admin')`, `is_banned (boolean)`, `created_at`
- **`places`**: `id`, `name`, `category`, `zone`, `address`, `lat`, `lng`, `opening_hours`, `status ('pending' | 'active' | 'rejected' | 'closed')`, `is_seed (boolean default false)`, `created_by`, `created_at`
- **`menu_items`**: `id`, `place_id`, `name`, `category ('main' | 'side' | 'drink' | 'package')`, `status ('active' | 'merged' | 'rejected')`, `merged_into_id (nullable uuid)`, `is_seed (boolean default false)`, `created_by`, `created_at`
- **`price_entries`**: `id`, `menu_item_id`, `place_id`, `user_id`, `price (integer)`, `status ('active' | 'flagged' | 'rejected')`, `flag_reason`, `is_seed (boolean default false)`, `created_at`
- **`reviews`**: `id`, `place_id`, `user_id`, `portion_rating (1..5)`, `taste_rating (1..5)`, `cleanliness_rating (1..5)`, `comment`, `tags (text[])`, `status ('active' | 'flagged' | 'rejected')`, `is_seed (boolean default false)`, `created_at`, `updated_at` *(Constraint unik: 1 `place_id` + `user_id`)*
- **`crowd_reports`**: `id`, `place_id`, `user_id`, `level (1 | 2 | 3)`, `is_seed (boolean default false)`, `reported_at`
- **`moderation_reports`**: `id`, `target_type ('place' | 'menu_item' | 'price_entry' | 'review')`, `target_id`, `reporter_id`, `reason`, `status ('open' | 'resolved' | 'dismissed')`, `resolved_by`, `created_at`

### 7.2 Kontrak *Repository* (`lib/repositories/`)
Antarmuka yang diimplementasikan dua kali (*MockAdapter* pada Fase 1 dan *SupabaseAdapter* pada Fase 2):
- `AuthRepository`: `getSession()`, `signUp()`, `signIn()`, `signOut()`, `getMyContributions()`
- `PlaceRepository`: `listPlaces(filters)`, `getPlaceDetail(id)`, `suggestPlace(input)` *(termasuk `lat, lng`, `initialMenu`, dan `initialPrice` secara atomik)*
- `PriceRepository`: `submitPrice(input)`, `getPriceHistory(menuItemId)`
- `ReviewRepository`: `listPublicReviews(placeId)`, `upsertReview(input)`
- `CrowdRepository`: `submitCrowdReport(input)`, `getPlaceCrowdSummary(placeId)`
- `AnalyticsRepository`: `getAreaPriceStats()`, `getGlobalHeatmap()`, `getPriceTrends(range)`, `getBestUnderBudget(maxBudget)`
- `AdminRepository`: `getModerationQueue()`, `resolvePlace(id, decision, patch?)`, `updateActivePlace(id, patch)`, `resolvePriceFlag(id, decision)`, `resolveReview(id, decision)`, `mergeMenuItem(sourceId, targetId)`, `hideMenuItem(id, reason?)`, `setUserBan(userId, banned, hideExistingContent)`, `getTrialMetrics()`

---

## 8. Peta Jalan Pengerjaan (*Phased Execution*)

### Fase 1 — *Frontend-First* (Design System, UI, Domain Logic, & Mock Persisten)
1. Inisialisasi proyek Next.js (App Router, TypeScript, Tailwind CSS) dan pustaka peta Leaflet/OpenStreetMap.
2. Penyusunan **`design.md`** bertema hijau ala Gojek/Grab dengan prinsip *anti-AI-slop* sebagai panduan konsistensi komponen sebelum implementasi UI dimulai.
3. Implementasi & pengujian unit modul domain murni (`lib/domain/`): rumus skor VfM, jarak Haversine, validasi batas harga & duplikat, serta agregasi kepadatan *hybrid* & heatmap.
4. Penyediaan *seed data* realistis memakai **nama tempat & titik koordinat nyata kawasan Undip Tembalang** (`>= 30` tempat makan + menu dasar; di Fase 1 dilengkapi simulasi harga/ulasan/kepadatan bertanda `is_seed = true` agar UI langsung kaya, sedangkan daftar tempat & menu nyatanya dapat dipakai ulang di migrasi Fase 2) + *MockRepository* persisten di browser.
5. Pembangunan seluruh halaman & alur UI *mobile-first* mengikuti `design.md`:
   - Beranda / Direktori Tempat Makan + Filter & Sort
   - Peta Interaktif Tempat Makan & Klaster Kawasan
   - Halaman Detail Tempat Makan + Modal Input Harga `< 30 detik` (*autocomplete* menu) + Riwayat Harga + Heatmap + Ulasan Anonim
   - Dashboard Analitik Publik (Harga per Kawasan, Heatmap Agregat, Tren Harga, Rekomendasi `< Rp X`)
   - Halaman Login/Daftar + Profil Kontribusi + Form Usul Tempat Makan (pin peta + 1 menu & harga awal)
   - Panel Moderasi Admin (`/admin`) + switcher akun simulasi (User/Admin) khusus mode mock Fase 1.

### Fase 2 — Integrasi *Backend* Supabase
1. Penyiapan proyek Supabase dan migrasi skema tabel, indeks performa, serta *view*/RPC publik (agregasi skor VfM, kepadatan *hybrid*, heatmap, dan tren harga tanpa mengekspos `user_id`).
2. Konfigurasi Supabase Auth (email/password instan tanpa tautan verifikasi email) + **proteksi anti-bot (Cloudflare Turnstile)** + penerapan Row Level Security (RLS) dan batasan server-side (validasi rentang harga, keunikan ulasan per pengguna, pembatasan akses `admin`, serta pencegahan penulisan oleh akun berstatus `is_banned`).
3. Eksekusi skrip migrasi *pre-seed* `>= 30` tempat makan nyata Tembalang & menu dasarnya (`is_seed = true`) agar peserta uji coba langsung dapat memetakan dan mengisi harga tanpa menghadapi peta kosong.
4. Implementasi `SupabaseRepository` adapters menggantikan `MockRepository` di balik interface yang sama.
5. Pengujian *end-to-end* alur autentikasi nyata, input data, moderasi admin, serta *deployment* publik online untuk fase uji coba komunitas.

---

## 9. Indikator Keberhasilan & Kriteria Penerimaan

### Indikator Keberhasilan Uji Coba Komunitas
- **Tempat Makan Terdata:** Minimal `30` tempat makan aktif di sekitar Undip Tembalang *(dapat terpenuhi dari *pre-seed* lokasi nyata + tambahan komunitas)*.
- **Data Harga:** Minimal `300` entri harga menu valid hasil kontribusi uji coba (`is_seed = false`).
- **Ulasan Komunitas:** Minimal `100` ulasan aktif hasil kontribusi uji coba (`is_seed = false`).
- **Pengguna Aktif:** Minimal `30` pengguna unik terdaftar yang melakukan kontribusi selama masa uji.

### Kriteria Penerimaan Teknis & Kualitas
- Input pembaruan harga dapat diselesaikan dalam `< 30 detik` di perangkat mobile.
- Tempat makan dengan `< 3` ulasan tidak menampilkan skor VfM numerik dan menampilkan badge status ulasan awal.
- Status kepadatan *hybrid* menampilkan label *live* jika ada laporan `<= 90 menit`, otomatis beralih ke pola historis jika tersedia `>= 2` laporan pada slot waktu/hari sejenis, atau `"Belum cukup data"`.
- Tidak ada kebocoran identitas (`email`, `user_id`) kontributor pada seluruh tampilan publik dan payload jaringan endpoint publik.

---

## 10. Ringkasan Keputusan Default & Ruang Discretion Builder

### Keputusan Final User (Terkunci dari Diskusi)
- **Akses & Privasi:** Jelajah publik terbuka; kontribusi wajib login dengan identitas tersembunyi di publik.
- **Pendaftaran Uji Coba:** Email + password langsung aktif tanpa konfirmasi email + proteksi anti-bot (Turnstile) di Fase 2.
- **Kepadatan & Peta:** Status kepadatan *hybrid* (*live* + *fallback* historis) dan peta interaktif OpenStreetMap/Leaflet.
- **Arsitektur & Seed Produksi:** Pendekatan A (*Repository Layer* + modul domain murni); Fase 2 *pre-seed* ±30 tempat makan nyata & menu dasar Tembalang (`is_seed = true` terpisah dari KPI uji coba).
- **Arahan Desain UI:** Wajib menyusun `design.md` bertema warna hijau ala Gojek/Grab serta menerapkan prinsip *anti-AI-slop*.

### Daftar Keputusan Default *(Usulan Asisten untuk Dicek User)*
- **Registrasi email bebas:** Memakai email + password standar tanpa memaksa domain `@students.undip.ac.id` demi kelancaran uji coba awal.
- **8 klaster kawasan Tembalang:** `Banjarsari`, `Gondang`, `Baskoro`, `Sirojudin`, `Bulusan`, `Timoho`, `Mulawarman / Ngesrep`, `Area Kampus / Jatisari`.
- **Rentang harga wajar & anomali:** Batas keras `Rp 2.000` – `Rp 150.000`; deviasi `> 50%` dari median 3 entri terakhir ditandai `flagged` dan ditahan hingga disetujui admin; larangan harga identik per menu oleh pengguna yang sama dalam `24 jam`.
- **Ambang & bobot skor VfM:** Minimal `3` ulasan sebelum skor tampil; bobot kualitas `50%` Porsi, `30%` Rasa, `20%` Kebersihan; komposisi VfM `60%` Kualitas + `40%` Keterjangkauan (normalisasi linear `Rp 10.000 – Rp 35.000`).
- **Jendela kepadatan *hybrid*:** Batas laporan *live* `90 menit`; *fallback* historis memakai kelompok hari (`Senin–Jumat` vs `Sabtu–Minggu`) pada jam WIB yang sama dengan minimal `2` sampel.
- **Moderasi laporan komunitas, menu duplikat, & efek *ban*:** Laporan komunitas (`moderation_reports`) menjaga konten tetap `active` sampai ditinjau admin; *ban* memblokir tulis baru dengan opsi (*default aktif*) menyembunyikan kontribusi lama; admin bisa menyunting/menonaktifkan tempat yang sudah `active`; menu baru dari modal `<30s` bersifat *publish-first* dengan *autocomplete* serta alat admin `mergeMenuItem` / `hideMenuItem`.
- **Kelengkapan usulan tempat makan (`suggestPlace`):** Kontributor wajib mengetuk pin perkiraan di mini-peta serta mengisi 1 menu awal dan harganya; tempat baru tetap berstatus `pending` (*pre-moderation*) hingga disetujui admin.

### Hal yang Diserahkan kepada Builder
- Pemilihan pustaka UI komponen (mis. Tailwind CSS murni atau shadcn/ui), pustaka grafik (mis. Recharts atau Chart.js), serta pembungkus React untuk Leaflet (`react-leaflet`).
- Perincian token visual di dalam `design.md` (skala hijau spesifik, pasangan tipografi, spasi, komponen) selama selaras dengan tema hijau bergaya Gojek/Grab, WCAG AA, dan aturan *anti-AI-slop*.
- Struktur detail direktori `app/`, pemilihan *test runner* (Vitest/Jest/Playwright), dan detail penyimpanan lokal Fase 1.
