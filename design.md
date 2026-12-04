# Design System: TanggalTua

> **Design Read:** Reading this as a mobile-first campus food directory, interactive map, and price analytics web app for Undip Tembalang students at month-end ("TanggalTua"), in a Gojek/Grab-inspired fresh green utility style, dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.

**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

Dokumen ini menjadi sumber acuan tunggal untuk seluruh halaman dan komponen UI **TanggalTua** (`/` Jelajah, `/peta`, `/tempat/[id]`, `/dashboard`, `/usul-tempat`, `/login`, `/profil`, `/admin`). Setiap keputusan visual di bawah ini memuat alasan eksplisit sesuai aturan `antislop` (R-31) dan wajib diikuti tanpa pengecualian.

---

## 1. Identitas Produk & Karakter Visual

- **Karakter Merek:** Utilitas harian yang lugas, cepat dipindai di layar ponsel saat berjalan atau di atas motor di sekitar Undip Tembalang, dan jujur menampilkan harga serta kepadatan tanpa gimmick pemasaran.
- **Tema Utama (Light-First Utility):** Permukaan terang (`#F7F9F8` dan `#FFFFFF`) dipilih secara sadar (R-21, R-34) untuk keterbacaan di luar ruangan pada siang hari dan integrasi bersih dengan tile peta OpenStreetMap/Leaflet. Aplikasi tidak mengirimkan mode gelap parsial atau override `prefers-color-scheme: dark` agar tidak terjadi benturan kontras di perangkat pengguna.
- **Motif Identitas ("Papan Harga & Struk Hemat Kampus"):** Garis batas `1px` yang tegas (`#DCE3DE`), angka harga dan skor VfM berjarak rata (`JetBrains Mono` dengan `tabular-nums`), serta status kepadatan berpasangan ikon dan teks (`Sepi`, `Sedang`, `Ramai`).

---

## 2. Liveliness Dials & Levers

| Dial | Nilai | Arti Implementasi di TanggalTua |
| :--- | :--- | :--- |
| **ENERGY** | `2` (Seimbang & Tegas) | Hijau segar berenergi layanan harian untuk aksi utama dan seleksi aktif, tanpa neon atau efek mengilap berlebihan. |
| **RHYTHM** | `2` (Terstruktur dengan Variasi Terkendali) | Daftar tempat makan dan menu yang seragam dipecah oleh blok fungsional bernilai tinggi: bilah filter cepat, kanvas peta interaktif Tembalang, modal input harga `< 30 detik`, dan kartu analitik berbasis pertanyaan. |
| **MOTION** | `1` (Fungsional & Tenang) | Hanya umpan balik `:hover`, `:active`, `:focus-visible`, dan transisi ringkas (`<= 150ms`) pada pembukaan modal/drawer. Dinonaktifkan penuh di bawah `prefers-reduced-motion: reduce`. Dilarang animasi berulang tanpa henti (pulse/bounce/float). |

### Lima Pengungkit (*Liveliness Levers*)

1. **Satu Titik Fokus per Layar:**
   - `/` (Jelajah): Filter cepat budget + toggle `"Sepi Sekarang"` dan daftar tempat makan bernilai VfM tertinggi.
   - `/peta`: Kanvas peta Tembalang yang langsung menampilkan pin harga kawasan dan kartu pratinjau bawah saat pin diketuk.
   - `/tempat/[id]`: Ringkasan skor VfM, harga termurah, dan tombol utama `+ Update Harga` (`< 30 detik`).
   - `/dashboard`: Satu pertanyaan analitik per blok visualisasi dengan filter waktu/kawasan di bagian atas.
2. **Kontras Hierarki:** Nama tempat memakai `Plus Jakarta Sans` Semibold (`#121916`), harga dan skor memakai `JetBrains Mono` Bold `tabular-nums`, dan metadata kawasan/jarak memakai tinta sekunder `#4B5852`.
3. **Whitespace sebagai Struktur:** Skala spasi terukur (`4px` hingga `48px`) memisahkan grup filter, daftar kartu, dan menyisakan ruang aman di atas bilah navigasi bawah ponsel.
4. **Satu Aksen Terarah:** Aksen hangat (`#C25E00` / `#FFF3E6`) digunakan khusus untuk peringatan budget, flag lonjakan harga anomali (`> 50%`), dan perhatian moderasi, bukan sebagai hiasan umum.
5. **Pengulangan Motif Identitas:** Setiap kartu tempat makan dan baris menu menonjolkan harga representatif dalam format `Rp` monospace di sisi kanan agar pembandingan harga lintas warung terjadi dalam satu pandangan mata.

---

## 3. Palet Warna & Verifikasi Kontras WCAG AA

Palet dibatasi pada **2 peran hijau inti** (`#00AA13` dan `#00830F` beserta tint `#E8F7EA`), **1 aksen hangat fungsional** (`#C25E00` / `#FFF3E6`), **skala netral terang**, dan **status semantik kepadatan** (R-29, R-25). Seluruh permukaan, tombol, dan kartu menggunakan warna solid yang rata dan terukur; **dilarang keras** menggunakan gradien dekoratif (termasuk gradien biru-ungu, biru-cyan, ungu-pink, ataupun latar orb/mesh gradien) sesuai aturan `antislop` R-01.

| Token CSS | Hex | Peran & Alasan Desain (R-31) |
| :--- | :--- | :--- |
| `--color-brand` | `#00AA13` | Hijau layanan harian Gojek/Grab-inspired untuk permukaan CTA berteks gelap (`#121916`) dan penanda utama peta harga hemat. |
| `--color-brand-hover` | `#009611` | Keadaan `:hover` / `:active` tombol `--color-brand` sambil menjaga kontras teks `#121916` tetap di atas `4.5:1`. |
| `--color-brand-ink` | `#00830F` | Hijau lebih dalam untuk tombol berteks putih (`#FFFFFF`), tautan teks aktif, dan cincin fokus keyboard agar lolos WCAG AA (`>= 4.5:1`). |
| `--color-brand-ink-hover` | `#006E0A` | Keadaan `:hover` / `:active` pada tombol `--color-brand-ink` dan tautan hijau. |
| `--color-brand-soft` | `#E8F7EA` | Latar lembut untuk chip filter aktif, item navigasi terpilih, dan sorotan pilihan. |
| `--color-surface-muted` | `#F7F9F8` | Kanvas latar aplikasi bernuansa hijau-abu sangat tipis untuk memisahkan kartu putih tanpa garis tebal. |
| `--color-surface` | `#FFFFFF` | Permukaan kartu tempat makan, baris menu, modal, dan bilah navigasi untuk keterbacaan optimal. |
| `--color-border` | `#DCE3DE` | Garis pemisah struktural antar kartu, baris tabel, dan pembatas halus. |
| `--color-border-strong` | `#7F8E86` | Garis tepi kontrol interaktif (`input`, `select`, checkbox, chip tidak aktif) agar memenuhi WCAG 1.4.11 (`>= 3:1`). |
| `--color-ink` | `#121916` | Tinta utama untuk judul, nama tempat makan, harga, dan isi ulasan. |
| `--color-ink-muted` | `#4B5852` | Tinta sekunder untuk alamat, kawasan, jarak, dan waktu relatif (`>= 7:1` di atas putih dan kanvas). |
| `--color-status-sepi` | `#0F7B3F` | Tinta status `Sepi` (lancar, nyaman dikunjungi) di atas `--color-status-sepi-bg` (`#E8F7EA`). |
| `--color-status-sedang` | `#9A5B00` | Tinta status `Sedang` (mulai terisi) di atas `--color-status-sedang-bg` (`#FFF4E0`). |
| `--color-status-ramai` | `#B42318` | Tinta status `Ramai` (antre padat) di atas `--color-status-ramai-bg` (`#FEECEB`). |
| `--color-accent-warm` | `#C25E00` | Aksen hangat untuk ikon peringatan, batas atas kartu flag anomali, dan elemen grafis non-teks (`>= 3:1`). |
| `--color-accent-warm-ink` | `#9E4A00` | Varian tinta hangat gelap khusus teks ukuran normal (`< 18px`) di atas `#FFF3E6` atau `#FFFFFF` agar lolos `>= 4.5:1`. |
| `--color-accent-warm-bg` | `#FFF3E6` | Latar blok peringatan budget atau tiket flag harga anomali (`> 50%`). |

### Matriks Kontras Terhitung (WCAG 2.x)

Seluruh pasangan dihitung menggunakan rumus luminansi relatif WCAG 2.x:

| Pasangan (Depan di atas Latar) | Rasio | Teks Normal (`>= 4.5:1`) | Teks Besar / Non-Teks (`>= 3.0:1`) | Aturan Pemakaian Wajib |
| :--- | :--- | :--- | :--- | :--- |
| `#121916` di atas `#FFFFFF` | `17.85:1` | PASS (AAA) | PASS | Teks utama kartu, modal, dan form. |
| `#121916` di atas `#F7F9F8` | `16.88:1` | PASS (AAA) | PASS | Teks di atas kanvas halaman. |
| `#4B5852` di atas `#FFFFFF` | `7.46:1` | PASS (AAA) | PASS | Label metadata, subjudul, dan deskripsi singkat. |
| `#4B5852` di atas `#F7F9F8` | `7.05:1` | PASS (AAA) | PASS | Teks penjelas di luar kartu. |
| `#121916` di atas `#E8F7EA` | `16.09:1` | PASS (AAA) | PASS | Teks utama di dalam chip/baris aktif hijau lembut. |
| `#121916` di atas `#00AA13` | `5.75:1` | PASS (AA) | PASS | Wajib memakai tinta gelap `#121916` bila tombol memakai latar `#00AA13`. |
| `#121916` di atas `#009611` | `4.57:1` | PASS (AA) | PASS | Keadaan hover tombol `--color-brand`. |
| `#FFFFFF` di atas `#00AA13` | `3.11:1` | **FAIL** | PASS | Dilarang untuk teks normal; gunakan `#00830F` untuk tombol berteks putih. |
| `#FFFFFF` di atas `#00830F` | `4.94:1` | PASS (AA) | PASS | Tombol aksi utama berteks putih dan badge skor tinggi. |
| `#FFFFFF` di atas `#006E0A` | `6.49:1` | PASS (AA) | PASS | Keadaan hover tombol `--color-brand-ink`. |
| `#00830F` di atas `#FFFFFF` | `4.94:1` | PASS (AA) | PASS | Tautan teks dan aksi sekunder di atas kartu putih. |
| `#00830F` di atas `#F7F9F8` | `4.67:1` | PASS (AA) | PASS | Tautan teks di atas kanvas. |
| `#00830F` di atas `#E8F7EA` | `4.45:1` | **FAIL** | PASS | Hanya untuk focus ring/ikon non-teks di atas `#E8F7EA`; teks kecil wajib `#0F7B3F` (`4.82:1`) atau `#121916` (`16.09:1`). |
| `#0F7B3F` di atas `#E8F7EA` | `4.82:1` | PASS (AA) | PASS | Label badge status `Sepi` dan teks status aktif di atas tint hijau. |
| `#9A5B00` di atas `#FFF4E0` | `4.98:1` | PASS (AA) | PASS | Label badge status `Sedang`. |
| `#B42318` di atas `#FEECEB` | `5.76:1` | PASS (AA) | PASS | Label badge status `Ramai` dan pesan error input. |
| `#C25E00` di atas `#FFF3E6` | `3.93:1` | **FAIL** | PASS | Hanya untuk ikon peringatan, border aksen, atau angka besar `>= 18px`. |
| `#9E4A00` di atas `#FFF3E6` | `5.60:1` | PASS (AA) | PASS | Teks normal peringatan budget/anomali di atas `#FFF3E6`. |
| `#121916` di atas `#FFF3E6` | `16.33:1` | PASS (AA) | PASS | Teks paragraf utama di dalam banner peringatan hangat. |
| `#7F8E86` di atas `#FFFFFF` | `3.43:1` | N/A (Non-teks) | PASS | Garis batas kontrol input dan tombol sekunder pada kartu putih. |
| `#7F8E86` di atas `#F7F9F8` | `3.25:1` | N/A (Non-teks) | PASS | Garis batas kontrol input pada kanvas halaman. |

---

## 4. Tipografi & Aturan Angka

### Pasangan Huruf (*Typeface Rationale*, R-06 & R-31)

1. **`Plus Jakarta Sans` (`--font-sans`, bobot 400, 500, 600, 700):**
   - **Alasan:** Dirancang dengan proporsi geometris yang hangat dan ruang terbuka (*open counters*) agar nama warung, nama menu, dan filter tetap tajam di layar Android murah berukuran `360px`, sekaligus membawa karakter produk digital Indonesia.
2. **`JetBrains Mono` (`--font-mono`, bobot 500, 600, 700):**
   - **Alasan:** Dipakai **secara ketat hanya untuk data numerik** (`Rp 12.000`, `88/100`, `420 m`, angka jam heatmap, dan metrik tabel) dengan `font-variant-numeric: tabular-nums` agar kolom harga dan skor sejajar lurus saat dibandingkan.
   - **Larangan (R-06):** Dilarang memakai font monospace untuk judul halaman (`h1`, `h2`), subjudul pemasaran, atau dekorasi bergaya terminal.

### Skala Tipe Responsif (Mendukung Zoom 200% per WCAG 1.4.4)

Gunakan satuan `rem` atau `clamp()` (bukan `px` kaku yang melampaui wadah saat zoom):

- **Display / Page `h1`:** `clamp(1.375rem, 1.2rem + 0.8vw, 1.75rem)` (`22px` ponsel ke `28px` desktop), `font-weight: 700`, `line-height: 1.25`, `letter-spacing: -0.015em`.
- **Section Heading `h2`:** `clamp(1.125rem, 1.05rem + 0.35vw, 1.375rem)` (`18px` ke `22px`), `font-weight: 700`, `line-height: 1.3`.
- **Card Title `h3`:** `1rem` (`16px`), `font-weight: 600`, `line-height: 1.35`.
- **Body / Ulasan:** `0.9375rem` (`15px`) atau `0.875rem` (`14px`) untuk baris padat, `line-height: 1.5`.
- **Caption / Metadata:** `0.75rem` (`12px`), `font-weight: 500`, `line-height: 1.4`, minimal tinta `#4B5852`.
- **Harga & Skor VfM:** `font-family: var(--font-mono)`, `font-variant-numeric: tabular-nums`, `font-weight: 600` (`0.9375rem` di daftar, `1.25rem` di kartu detail).

---

## 5. Skala Spasi, Breakpoint, Radius, & Elevasi

### Skala Spasi & Ritme Seluler

- **Unit Dasar (`4px`):** `4px` (`1`), `8px` (`2`), `12px` (`3`), `16px` (`4`), `20px` (`5`), `24px` (`6`), `32px` (`8`), `48px` (`12`).
- **Tiga Keadaan Layout (R-03, antislop-layoutmobile):**
  1. **Mobile (`360px - 639px`):** Satu kolom penuh dengan padding sisi `16px`, celah antar kartu `12px`, dan navigasi bawah tetap (`64px + env(safe-area-inset-bottom)`). Kontainer halaman wajib menyisakan `padding-bottom` minimal `88px` agar item terakhir tidak tertutup bilah navigasi bawah.
  2. **Tablet (`640px - 1023px`):** Grid 2 kolom untuk kartu tempat makan dan ringkasan metrik, agar kartu tidak melebar berlebihan.
  3. **Desktop (`>= 1024px`):** Wadah maksimal `1120px` terpusat (`max-w-6xl`), navigasi atas/samping rapi menggantikan bottom bar, serta panel 2 kolom pada `/peta` dan `/tempat/[id]` (sidebar aksi/ringkasan berdampingan dengan daftar menu & heatmap).

### Skala Radius (R-11)

- `6px` (`--radius-sm`): Input form, select, tombol chip kecil.
- `8px` (`--radius-md`): Tombol aksi standar, badge/status pill terukur.
- `12px` (`--radius-lg`): Kartu tempat makan, kartu analitik, kotak informasi.
- `16px` (`--radius-xl`): Bottom sheet mobile dan modal dialog.
- `9999px` (`full`): Khusus tag filter cepat atau pin indikator peta, **tidak** diterapkan seragam ke kartu maupun kolom input.

### Aturan Elevasi & Shadow (R-12)

Permukaan default duduk rata (*grounded*) di atas kanvas menggunakan `border: 1px solid var(--color-border)` (`#DCE3DE`):

- **Tingkat 0 (Kanvas):** `#F7F9F8`, tanpa bayangan.
- **Tingkat 1 (Kartu & Baris):** `#FFFFFF` dengan `border: 1px solid #DCE3DE`, tanpa bayangan default. Bayangan halus (`--shadow-card-hover: 0 2px 8px rgba(18, 25, 22, 0.06)`) hanya muncul saat `:hover` pada elemen kartu yang dapat diklik.
- **Tingkat 2 (Overlay Fungsional):** Bilah navigasi bawah, kartu pratinjau peta Leaflet, dan modal `< 30 detik` memakai `--shadow-sheet: 0 8px 24px rgba(18, 25, 22, 0.12)` dengan `border: 1px solid #DCE3DE` untuk memisahkan lapis interaktif dari peta/daftar di bawahnya.
- **Larangan (R-01, R-07, R-10, R-12, R-13):** Dilarang menggunakan gradien dekoratif (khususnya gradien biru-ungu, biru-cyan, maupun pelangi, R-01), dilarang pola latar grid atau titik-titik dekoratif (R-07), dilarang memberi bayangan besar ke semua kartu (R-12), dilarang menumpuk `backdrop-filter: blur` di lebih dari 1-2 elemen (R-10), dan dilarang efek glow berwarna (R-13).

---

## 6. Target Sentuh, Aksesibilitas Keyboard, & Affordance Interaksi

1. **Target Sentuh Minimum (R-03):** Setiap kontrol interaktif (`button`, `a`, tab navigasi, chip filter, kontrol peta, tombol lapor) memiliki ukuran minimum `44px x 44px` (`min-h-11 min-w-11`) dengan jarak minimal `8px` antar target berdekatan agar ibu jari tidak salah ketuk.
2. **Aturan Pointer Dasar CSS (R-39):** Ditetapkan satu kali di `@layer base` `globals.css` menggunakan pembungkus `:where(...)` ber-spesifisitas `0` serta pengecualian `:not(:disabled)` dan `:not([aria-disabled="true"])`:
   - Seluruh elemen interaktif aktif (`a[href]:not([aria-disabled="true"])`, `button:not(:disabled):not([aria-disabled="true"])`, `summary`, `select`, `label[for]`, label pembungkus checkbox/radio yang tidak dinonaktifkan, `[role="button"]`, `[role="tab"]`, `[role="switch"]`, input non-teks aktif) wajib menampilkan `cursor: pointer`.
   - Elemen `:disabled`, `[aria-disabled="true"]`, dan label pembungkus checkbox/radio `:disabled` menampilkan `cursor: not-allowed` dengan perubahan visual yang jelas (bukan warna pudar yang tetap tampak bisa diklik).
3. **Semantik Native & Label (R-39):**
   - Aksi state menggunakan `<button type="button">` (atau `type="submit"` di form); navigasi rute nyata menggunakan `<a href>` / Next `<Link>`. Dilarang `<div onClick>` atau `<span onClick>`.
   - Semua input memiliki `<label for>` yang terlihat (bukan placeholder semata).
   - Tombol ikon saja wajib memiliki `aria-label` yang jelas dan `<svg aria-hidden="true">`.
4. **Navigasi Keyboard & Focus Ring (R-32):**
   - Dilarang `outline: none` tanpa pengganti. Seluruh elemen terfokus menampilkan `outline: 2px solid #00830F; outline-offset: 2px;` melalui `:focus-visible`.
   - Modal/bottom sheet wajib menjebak/mengarahkan fokus dengan rapi dan dapat ditutup dengan tombol `Escape`.
   - Tidak ada interaksi yang hanya muncul pada `:hover` di layar sentuh.
5. **Motion Guard (R-19, R-39):** Seluruh transisi dibatasi di bawah `150ms` dan dipaksa berhenti melalui `@media (prefers-reduced-motion: reduce)`.

---

## 7. Kebijakan Ikon Custom Inline SVG

- **Sumber Ikon (R-04, R-23):** TanggalTua menggunakan **ikon SVG inline buatan khusus** (berpusat di `src/components/ui/Icons.tsx`), bukan paket ikon generik seperti Lucide dan bukan emoji dekoratif.
- **Spesifikasi Teknis:**
  - `viewBox="0 0 24 24"`, ukuran tampil `20px` atau `24px`, ketebalan goresan konsisten `1.75` (`strokeLinecap="round"`, `strokeLinejoin="round"`, `fill="none"`), dan `currentColor` agar otomatis mengikuti token tinta WCAG AA.
  - Selalu menyertakan `aria-hidden="true"` bila berpasangan dengan label teks.
- **Daftar Motif yang Diizinkan (Relevan Domain Makanan Kampus):**
  - `BowlIcon` (daftar tempat makan / menu utama)
  - `MapPinIcon` & `MapFoldIcon` (navigasi Peta dan koordinat Tembalang)
  - `PriceTagIcon` (aksi `+ Update Harga` dan riwayat harga `Rp`)
  - `CrowdIcon` (indikator status `Sepi` / `Sedang` / `Ramai`, selalu berdampingan dengan teks status)
  - `ChartBarIcon` (navigasi Dashboard analitik)
  - `ClockIcon` (jam paling sepi dan waktu relatif laporan)
  - `SearchIcon` & `SlidersIcon` (pencarian dan panel filter)
  - `AlertTriangleIcon` (flag lonjakan harga anomali `> 50%` dan laporan moderasi)
  - `UserIcon` & `ShieldIcon` (akun anonim profil dan panel moderasi admin)
- **Larangan (R-04, R-08):** Dilarang ikon generik AI (kilau/sparkle, bintang ajaib, petir hiasan, robot, orb) dan dilarang menambahkan panah dekoratif (`→` / `↗`) di setiap tombol CTA.

---

## 8. Aturan Anti-AI-Slop, Copywriting, & State Data

1. **Bahasa UI Natural Tanpa Em-Dash (R-02, R-15, R-16):**
   - **DILARANG keras** menggunakan karakter `em-dash` (`U+2014`) ataupun tanda hubung ganda (`--`) sebagai pemisah kalimat di seluruh copy UI, label status, placeholder, dan metadata. Gunakan koma (`,`), titik (`.`), titik dua (`:`), tanda kurung `()`, titik tengah (`·` hanya jika memisahkan dua data singkat seperti `"Sepi · 20 mnt lalu"`), atau tanda hubung pendek (`-`) untuk rentang angka/hari (`Rp 10.000 - Rp 15.000`, `Senin-Jumat`).
   - Dilarang emoji dekoratif di judul, tombol, badge, maupun poin daftar.
   - Dilarang kata buzzword AI ("Revolusioner", "Cerdas", "Tanpa Batas", "Seamless") dan CTA generik ("Mulai Sekarang", "Pelajari Lebih Lanjut", "Jelajahi"). Gunakan kata kerja langsung spesifik konteks: `"Simpan Harga"`, `"Lihat Detail"`, `"Usulkan Tempat Makan"`, `"Laporkan Keramaian"`.
2. **Kejujuran Data & Bukti Nyata (R-17, R-18, R-36, R-38):**
   - Dilarang menampilkan skor VfM numerik jika ulasan aktif `< 3`; tampilkan status jujur `"Baru (X/3 ulasan)"`.
   - Status kepadatan wajib menyebut sumber secara transparan (`"Sepi · dilaporkan 20 mnt lalu"` untuk live `<= 90 menit`, `"Biasanya sepi di jam ini"` untuk pola historis `>= 2` sampel, atau `"Belum cukup data"`).
   - Identitas pengulas dan pelapor harga di seluruh tampilan publik wajib anonim (`"Mahasiswa Undip"`), tanpa pernah menampilkan nama asli, email, atau `user_id`.
3. **Kelengkapan State Data di Setiap Layar (R-27, C-4):**
   - **Loading State:** Menjelaskan apa yang sedang dimuat (contoh: `"Memuat daftar warung di sekitar Tembalang..."`) dengan placeholder berdimensi tetap (`min-height` agar layout tidak melompat, R-40) termasuk kanvas peta Leaflet (`h-[65vh] min-h-[360px]`).
   - **Empty State:** Menjelaskan penyebab kekosongan dan menyediakan satu aksi pemulihan nyata (contoh: `"Belum ada tempat makan yang sesuai dengan budget dan filter ini. Naikkan batas budget atau matikan filter Sepi Sekarang."` + tombol `"Reset Filter"`).
   - **Error State:** Menyebut apa yang gagal dan langkah berikutnya (contoh: `"Gagal memuat data harga dari penyimpanan lokal. Muat ulang halaman atau reset data contoh."` + tombol `"Coba Lagi"`).
4. **Visualisasi Data & Peta (R-25, antislop-ui):**
   - Setiap grafik pada `/dashboard` wajib ber-judul pertanyaan nyata yang dijawabnya (contoh: `"Kawasan mana dengan rata-rata harga menu utama termurah?"` atau `"Jam berapa warung sekitar Undip paling sepi dan paling ramai?"`).
   - Warna antar kategori/bar grafik atau heatmap memiliki kontras minimal `3:1` terhadap latar dan selalu disertai label angka/teks agar tidak bergantung pada warna saja.
5. **Integritas Navigasi & Kontrol (R-24, R-26):**
   - Setiap tautan di navigasi (`Jelajah /`, `Peta /peta`, `Dashboard /dashboard`, `Profil /profil`, dan `Admin /admin` khusus role admin) mengarah ke rute aktif yang nyata. Tidak ada tombol atau tautan mati tanpa perilaku.
