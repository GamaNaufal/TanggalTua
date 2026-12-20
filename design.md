# Design System: TanggalTua

> **Design Read:** Aplikasi web direktori kuliner kampus, peta interaktif, dan analitik harga untuk mahasiswa Undip Tembalang saat akhir bulan ("TanggalTua"), bergaya utilitas harian modern dan editorial ala Tomorro dengan palet Forest Depths + Electric Sprout, dial `ENERGY 2 / RHYTHM 2 / MOTION 2`.

**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`

Dokumen ini menjadi sumber acuan tunggal untuk seluruh halaman dan komponen UI **TanggalTua** (`/` Jelajah, `/peta`, `/tempat/[id]`, `/dashboard`, `/usul-tempat`, `/login`, `/profil`, `/admin`). Setiap keputusan visual di bawah ini memuat alasan eksplisit sesuai aturan `antislop` (R-31) dan wajib diikuti tanpa pengecualian.

---

## 1. Identitas Produk & Karakter Visual

- **Karakter Merek:** Utilitas harian yang modern, ringkas, cepat dipindai di layar ponsel saat berjalan atau di atas motor di sekitar Undip Tembalang, dan jujur menampilkan harga serta kepadatan tanpa gimmick pemasaran.
- **Tema Utama (Light-First Utility dengan Aksen Header Gelap Terarah):** Permukaan konten terang (`#f2f5eb` Bone White dan `#ffffff` Pure White) dipilih secara sadar (R-21, R-34) untuk keterbacaan di luar ruangan pada siang hari dan integrasi bersih dengan tile peta OpenStreetMap/Leaflet. Warna gelap `#122314` (`forest-depths`) dipakai terarah pada blok pencarian utama halaman Jelajah, logo, dan tombol/chip aktif agar memiliki kontras tajam tanpa mengubah aplikasi menjadi dark mode parsial.
- **Motif Identitas ("Papan Harga Segar & Struk Hemat Kampus"):** Kartu putih bersih bersudut `16px` (`rounded-2xl`) di atas kanvas `bone-white`, bilah pencarian bulat (`rounded-full`) di atas header `forest-depths`, angka harga dan skor VfM berjarak rata (`JetBrains Mono` dengan `tabular-nums`), serta status kepadatan berpasangan ikon dan teks (`Sepi`, `Sedang`, `Ramai`).

---

## 2. Liveliness Dials & Levers

| Dial | Nilai | Arti Implementasi di TanggalTua |
| :--- | :--- | :--- |
| **ENERGY** | `2` (Seimbang & Tegas) | Kontras tajam antara `forest-depths` (`#122314`), `electric-sprout` (`#68ef3f`), dan `bone-white` (`#f2f5eb`) memberi energi aplikasi harian yang segar dan modern. |
| **RHYTHM** | `2` (Terstruktur dengan Variasi Terkendali) | Halaman utama dimulai dengan strip pencarian ringkas gelap, diikuti chip filter horizontal satu baris dan daftar kartu tempat makan yang lega; filter lanjutan disimpan dalam drawer terlipat agar daftar langsung terlihat tanpa menggulir panjang. |
| **MOTION** | `2` (Halus & Bertujuan) | Transisi masuk halaman (`tt-page-enter`), reveal seksi sekali jalan saat scroll (`RevealOnScroll`), pembukaan panel Filter halus (`tt-panel-enter`), progress bar perpindahan rute (`NavigationProgressBar`), skeleton rute (`src/app/loading.tsx`), dan splash screen pembuka 1x per sesi (`PageSplash` ~1 detik, non-blocking). Seluruh gerak berhenti seketika di bawah `prefers-reduced-motion: reduce`. Dilarang animasi melayang/bounce tanpa henti pada konten utama. |

### Lima Pengungkit (*Liveliness Levers*)

1. **Satu Titik Fokus per Layar:**
   - `/` (Jelajah): Bilah pencarian cepat + chip budget/`"Sepi Sekarang"` satu baris dengan filter lanjutan dalam panel lipat `"Filter"`, sehingga kartu warung bernilai VfM tertinggi langsung muncul di atas lipatan layar ponsel.
   - `/peta`: Kanvas peta Tembalang dengan pin harga kawasan dan kartu pratinjau bawah saat pin diketuk.
   - `/tempat/[id]`: Ringkasan skor VfM, harga termurah, dan tombol utama `+ Update Harga` (`< 30 detik`).
   - `/dashboard`: Satu pertanyaan analitik per blok visualisasi dengan filter waktu/kawasan di bagian atas.
2. **Kontras Hierarki:** Nama tempat memakai sans geometris tegas (`#122314`), harga dan skor memakai `JetBrains Mono` Bold `tabular-nums`, dan metadata kawasan/jarak memakai tinta sekunder `#525849`.
3. **Whitespace sebagai Struktur:** Skala spasi terukur (`8px` hingga `64px`) memisahkan strip pencarian, baris chip, daftar kartu, dan ruang aman di atas bilah navigasi bawah ponsel.
4. **Satu Aksen Terarah:** `electric-sprout` (`#68ef3f`) dipasangkan ketat dengan teks gelap `#122314` (`10.98:1`) untuk CTA utama, tombol masuk, skor VfM tinggi, dan sorotan chip aktif. Aksen hangat (`#c25e00` / `#fff3e6`) dikhususkan untuk peringatan budget, flag lonjakan harga anomali (`> 50%`), dan perhatian moderasi.
5. **Pengulangan Motif Identitas:** Setiap kartu tempat makan dan baris menu menonjolkan harga representatif `Rp` monospace di sisi kanan dan badge VfM berkontras tinggi agar pembandingan lintas warung terjadi dalam satu lirikan.

---

## 3. Palet Warna (`@theme`) & Verifikasi Kontras WCAG AA

Palet inti berasal langsung dari `@theme` yang ditetapkan pemilik produk (R-29, R-25), ditambah **2 varian tinta hijau/sage yang dipergelap tipis** (`#1e7e00` dan `#525849`) khusus agar teks kecil dan tombol berteks putih memenuhi WCAG AA (`>= 4.5:1`). Seluruh permukaan memakai warna solid rata; **dilarang keras** menggunakan gradien dekoratif (termasuk gradien biru-ungu, biru-cyan, ungu-pink, ataupun latar orb/mesh gradien) sesuai aturan `antislop` R-01.

### Token Palet Utama

| Token `@theme` | Hex | Peran & Alasan Desain (R-31) |
| :--- | :--- | :--- |
| `--color-forest-depths` | `#122314` | Tinta utama, latar blok pencarian `/`, logo tile, dan teks di atas `electric-sprout`. |
| `--color-moss-shadow` | `#273f2b` | Lapis gelap sekunder dan keadaan hover permukaan `forest-depths`. |
| `--color-electric-sprout` | `#68ef3f` | Hijau aksen utama (`--color-brand`) khusus dengan teks gelap `#122314` (`10.98:1`). |
| `--color-deep-verdant` | `#26a200` | Hijau merek untuk ikon besar, garis aksen non-teks, dan tombol berteks gelap (`4.90:1`). |
| `--color-sprout-wash` | `#e7f9dd` | Tint lembut (`--color-brand-soft`) untuk navigasi aktif, chip aktif lembut, dan latar status `Sepi`. |
| `--color-mist-green` | `#d9deca` | Garis pemisah struktural halus (`--color-border`) antar kartu dan baris daftar. |
| `--color-pale-fern` | `#b7bda5` | Garis batas kartu saat `:hover` dan pemisah aksen sekunder. |
| `--color-lichen-sage` | `#7e8371` | Garis tepi kontrol interaktif (`--color-border-strong`, WCAG 1.4.11 `>= 3:1` di atas putih dan `bone-white`). |
| `--color-onyx-olive` | `#30322a` | Tinta gelap alternatif untuk teks pendukung bernuansa zaitun. |
| `--color-pure-white` | `#ffffff` | Permukaan kartu, modal, input, dan bilah navigasi (`--color-surface`). |
| `--color-bone-white` | `#f2f5eb` | Kanvas latar aplikasi bernuansa hijau-hangat halus (`--color-surface-muted`). |
| `--color-soft-mist` | `#dcdfe3` | Netral abu lembut untuk pemisah utilitas non-kritis. |
| `--color-cool-stone` | `#d6d6d6` | Netral batas kontrol nonaktif (`disabled`). |
| `--color-carbon` | `#222222` | Netral teks gelap cadangan. |

### Token Semantik Terverifikasi WCAG AA

| Token Semantik | Hex | Peran & Alasan Desain (R-31) |
| :--- | :--- | :--- |
| `--color-brand` | `#68ef3f` | Alias `electric-sprout` untuk CTA utama berteks gelap `#122314`. |
| `--color-brand-hover` | `#55c72e` | Keadaan `:hover` / `:active` tombol `--color-brand` sambil menjaga teks `#122314` tetap `7.52:1`. |
| `--color-brand-ink` | `#1e7e00` | Varian `deep-verdant` lebih gelap khusus teks tautan hijau, garis grafik, pin murah, focus ring, dan tombol berteks putih (`>= 4.70:1`). |
| `--color-brand-ink-hover` | `#1b7600` | Keadaan `:hover` tombol `--color-brand-ink` dan teks status `Sepi` di atas `#e7f9dd`. |
| `--color-brand-soft` | `#e7f9dd` | Alias `sprout-wash`. |
| `--color-ink-muted` | `#525849` | Varian `lichen-sage` lebih gelap khusus teks sekunder/caption ukuran kecil (`>= 6.68:1`). |
| `--color-status-sepi` | `#1b7600` | Tinta status `Sepi` di atas `--color-status-sepi-bg` (`#e7f9dd`). |
| `--color-status-sedang` | `#9a5b00` | Tinta status `Sedang` di atas `--color-status-sedang-bg` (`#fff4e0`). |
| `--color-status-ramai` | `#b42318` | Tinta status `Ramai` di atas `--color-status-ramai-bg` (`#feeceb`). |
| `--color-accent-warm` | `#c25e00` | Aksen hangat ikon peringatan, border atas flag anomali, dan pin harga menengah (`>= 3:1`). |
| `--color-accent-warm-ink` | `#9e4a00` | Tinta hangat gelap khusus teks ukuran normal di atas `#fff3e6`. |
| `--color-accent-warm-bg` | `#fff3e6` | Latar banner peringatan budget dan flag harga anomali (`> 50%`). |

### Matriks Kontras Terhitung (WCAG 2.x)

| Pasangan (Depan di atas Latar) | Rasio | Teks Normal (`>= 4.5:1`) | Teks Besar / Non-Teks (`>= 3.0:1`) | Aturan Pemakaian Wajib |
| :--- | :--- | :--- | :--- | :--- |
| `#122314` di atas `#ffffff` | `16.45:1` | PASS (AAA) | PASS | Teks utama kartu, modal, dan form. |
| `#122314` di atas `#f2f5eb` | `14.92:1` | PASS (AAA) | PASS | Teks utama di atas kanvas `bone-white`. |
| `#122314` di atas `#e7f9dd` | `14.88:1` | PASS (AAA) | PASS | Teks utama pada chip/navigasi aktif lembut. |
| `#122314` di atas `#68ef3f` | `10.98:1` | PASS (AAA) | PASS | CTA utama, badge VfM tinggi, dan chip aktif gelap-terang. |
| `#122314` di atas `#55c72e` | `7.52:1` | PASS (AAA) | PASS | Keadaan hover tombol `--color-brand`. |
| `#ffffff` di atas `#122314` | `16.45:1` | PASS (AAA) | PASS | Judul di atas strip header `forest-depths`. |
| `#68ef3f` di atas `#122314` | `10.98:1` | PASS (AAA) | PASS | Ikon logo, indikator aktif, dan teks aksen di atas `forest-depths`. |
| `#e7f9dd` di atas `#122314` | `14.88:1` | PASS (AAA) | PASS | Teks sekunder di atas strip header `forest-depths`. |
| `#525849` di atas `#ffffff` | `7.37:1` | PASS (AAA) | PASS | Label metadata, alamat, dan caption kecil. |
| `#525849` di atas `#f2f5eb` | `6.68:1` | PASS (AA) | PASS | Teks penjelas di luar kartu. |
| `#1e7e00` di atas `#ffffff` | `5.20:1` | PASS (AA) | PASS | Tautan teks, garis grafik, pin murah, dan focus ring. |
| `#1e7e00` di atas `#f2f5eb` | `4.71:1` | PASS (AA) | PASS | Tautan teks di atas kanvas `bone-white`. |
| `#1b7600` di atas `#e7f9dd` | `5.22:1` | PASS (AA) | PASS | Label status `Sepi` dan sorotan aktif di atas `sprout-wash`. |
| `#ffffff` di atas `#1e7e00` | `5.20:1` | PASS (AA) | PASS | Tombol aksi sekunder hijau gelap berteks putih. |
| `#26a200` di atas `#ffffff` | `3.36:1` | **FAIL** | PASS | Hanya untuk ikon/border/grafis besar; teks normal wajib `#1e7e00`. |
| `#7e8371` di atas `#ffffff` | `3.91:1` | **FAIL** | PASS | Khusus garis batas input/kontrol (WCAG 1.4.11); teks kecil wajib `#525849`. |
| `#7e8371` di atas `#f2f5eb` | `3.54:1` | **FAIL** | PASS | Khusus garis batas kontrol di atas kanvas `bone-white`. |
| `#9a5b00` di atas `#fff4e0` | `4.98:1` | PASS (AA) | PASS | Label badge status `Sedang`. |
| `#b42318` di atas `#feeceb` | `5.76:1` | PASS (AA) | PASS | Label badge status `Ramai` dan pesan error input. |
| `#9e4a00` di atas `#fff3e6` | `5.60:1` | PASS (AA) | PASS | Teks normal peringatan budget/anomali. |

---

## 4. Tipografi & Aturan Angka

### Pasangan Huruf (*Typeface Rationale*, R-06 & R-31)

1. **`Plus Jakarta Sans` (`--font-sans`, bobot 400, 500, 600, 700):**
   - **Alasan:** Dimuat langsung via Google Fonts tanpa lisensi berbayar; proporsi geometris hangatnya sangat tajam untuk nama warung, harga, dan filter di layar Android `360px`.
   - **Alias Tema (`@theme`):** Variabel `--font-ozik` dan `--font-aeonik` tetap didefinisikan sebagai fallback siap pakai apabila pemilik proyek menambahkan file `.woff2` lokal `Ozik` / `Aeonik` di masa depan.
2. **`Instrument Serif` (`--font-serif`, bobot 400 normal & italic):**
   - **Alasan:** Dimuat langsung via Google Fonts untuk aksen editorial singkat pada judul utama (`h1`) berpasangan dengan sans geometris tegas, mengikuti gaya editorial SaaS referensi `tomorro.com`.
3. **`JetBrains Mono` (`--font-mono`, bobot 500, 600, 700):**
   - **Alasan:** Dipakai **secara ketat hanya untuk data numerik** (`Rp 12.000`, `88/100`, `420 m`, angka jam heatmap, dan metrik tabel) dengan `font-variant-numeric: tabular-nums`.
   - **Larangan (R-06):** Dilarang memakai monospace untuk judul halaman (`h1`, `h2`) atau estetika terminal.

### Skala Tipe Responsif (Mendukung Zoom 200% per WCAG 1.4.4)

- **Display / Page `h1`:** `clamp(1.375rem, 1.15rem + 0.9vw, 1.875rem)`, `font-weight: 700`, `line-height: 1.2`, `letter-spacing: -0.02em`.
- **Section Heading `h2`:** `clamp(1.125rem, 1.05rem + 0.35vw, 1.375rem)`, `font-weight: 700`, `line-height: 1.3`.
- **Card Title `h3`:** `1rem` (`16px`), `font-weight: 600`, `line-height: 1.35`.
- **Body / Ulasan:** `0.9375rem` (`15px`) atau `0.875rem` (`14px`) untuk baris padat, `line-height: 1.5`.
- **Caption / Metadata:** `0.75rem` (`12px`), `font-weight: 500`, `line-height: 1.5`, tinta minimal `#525849`.

---

## 5. Skala Spasi, Radius, Breakpoint, & Elevasi

### Skala Spasi & Breakpoint

- **Skala Tema (`@theme`):** `8px`, `16px`, `24px`, `32px`, `40px`, `48px`, `56px`, `64px`, `80px`, `128px`, `168px`, `240px`.
- **Tiga Keadaan Layout (R-03):**
  1. **Mobile (`360px - 639px`):** Satu kolom penuh dengan padding sisi `16px`, bottom navigation bar tetap (`64px + env(safe-area-inset-bottom)`), dan `padding-bottom` halaman minimal `96px`.
  2. **Tablet (`640px - 1023px`):** Grid 2 kolom untuk kartu tempat makan dan ringkasan metrik.
  3. **Desktop (`>= 1024px`):** Wadah maksimal `1120px` terpusat (`max-w-6xl`), navigasi atas rapi menggantikan bottom bar, serta susunan 2 kolom pada `/peta` dan `/tempat/[id]`.

### Skala Radius (R-11)

Mengikuti skala `@theme` pemilik produk dengan hierarki visual tegas agar tidak semua elemen menjadi pil seragam:

- `8px` (`--radius-lg`): Badge status kecil dan penanda indikator.
- `12px` (`--radius-xl`): Tombol aksi standar, input form, dan select.
- `16px` (`--radius-2xl`): Kartu tempat makan, kartu analitik, dan panel filter lanjutan.
- `24px` (`--radius-3xl`): Strip pencarian utama `forest-depths`, bottom sheet mobile, dan modal dialog.
- `100px` (`--radius-full-4` / `full`): Khusus bilah pencarian utama, chip filter cepat horizontal, dan pin indikator peta.

### Aturan Elevasi & Shadow (R-12)

- **Tingkat 0 (Kanvas):** `#f2f5eb` (`bone-white`), tanpa bayangan.
- **Tingkat 1 (Kartu & Baris):** `#ffffff` dengan `border: 1px solid #d9deca`, tanpa bayangan default. Hover menambahkan `--shadow-card-hover: 0 4px 14px rgba(18, 35, 20, 0.08)` dan warna tepi `#b7bda5`.
- **Tingkat 2 (Overlay Fungsional):** Bottom navigation bar, pratinjau peta Leaflet, dan modal `< 30 detik` memakai `--shadow-sheet: 0 10px 28px rgba(18, 35, 20, 0.14)`.
- **Larangan (R-01, R-07, R-10, R-12, R-13):** Dilarang gradien dekoratif (khususnya biru-ungu, biru-cyan, maupun pelangi), pola latar grid/titik dekoratif, bayangan besar pada semua kartu, `backdrop-filter: blur` berlebihan, dan efek glow berwarna.

---

## 6. Target Sentuh, Aksesibilitas Keyboard, & Affordance Interaksi

1. **Target Sentuh Minimum (R-03):** Setiap kontrol interaktif (`button`, `a`, tab navigasi, chip filter, kontrol peta) minimal `44px x 44px` (`min-h-11 min-w-11`) dengan jarak minimal `8px`.
2. **Aturan Pointer Dasar CSS (R-39):** Ditetapkan sekali di `@layer base` `globals.css` dengan `:where(...)` ber-spesifisitas `0` serta pengecualian `:not(:disabled)` dan `:not([aria-disabled="true"])`.
3. **Semantik Native & Label (R-39):** Aksi memakai `<button type="button">`, navigasi memakai `<a href>` / `<Link>`, semua input punya `<label>` terlihat atau `aria-label` eksplisit, tombol ikon saja memiliki `aria-label`.
4. **Navigasi Keyboard & Focus Ring (R-32):** Seluruh elemen terfokus menampilkan `outline: 2px solid #1e7e00; outline-offset: 2px;` melalui `:focus-visible`. Modal dan panel lipat mendukung `Escape`.
5. **Motion Guard (R-19, R-39):** Transisi UI menggunakan kurva `cubic-bezier(0.22, 1, 0.36, 1)` berbasis `transform` dan `opacity` (tanpa layout thrashing) serta dihentikan penuh melalui `@media (prefers-reduced-motion: reduce)`. Splash screen berjalan maksimal 1x per sesi browser (`sessionStorage`) dan selalu `pointer-events-none`.

---

## 7. Kebijakan Ikon Custom Inline SVG

- Seluruh ikon berasal dari `src/components/ui/Icons.tsx` (`viewBox="0 0 24 24"`, `strokeWidth="1.75"`, `strokeLinecap="round"`, `strokeLinejoin="round"`, `currentColor`, `aria-hidden="true"` bila mendampingi teks).
- Dilarang ikon generik AI (sparkle, petir, robot, orb), emoji dekoratif, maupun panah hiasan (`→` / `↗`) di setiap tombol CTA.

---

## 8. Aturan Anti-AI-Slop, Copywriting, & State Data

1. **Bahasa UI Natural Tanpa Em-Dash (R-02, R-15, R-16):** Dilarang menggunakan em-dash (`U+2014`) ataupun `--` sebagai pemisah kalimat; dilarang emoji dekoratif dan buzzword AI. Gunakan CTA spesifik konteks (`"Simpan Harga"`, `"Lihat Detail"`, `"Usulkan Tempat Makan"`, `"Filter"`).
2. **Kejujuran Data (R-17, R-18, R-36, R-38):** Ulasan aktif `< 3` menampilkan `"Baru (X/3 ulasan)"`; ulasan `>= 3` tanpa harga aktif menampilkan `"Belum ada harga aktif"`. Identitas kontributor publik selalu `"Mahasiswa Undip"`.
3. **Kelengkapan State Data (R-27, C-4):** Setiap layar data wajib menyediakan loading state berdimensi tetap, empty state dengan penyebab dan aksi pemulihan, serta error state dengan tombol `"Coba Lagi"`.
4. **Visualisasi Data (R-25):** Setiap grafik pada `/dashboard` menjawab pertanyaan nyata di judulnya dengan kontras garis/bar `>= 3:1` dan label angka.
5. **Integritas Navigasi (R-24, R-26):** Seluruh tautan navigasi (`Jelajah /`, `Peta /peta`, `Dashboard /dashboard`, `Profil /profil`, `Usul Tempat /usul-tempat`, dan `Admin /admin` khusus admin) mengarah ke rute aktif nyata.
