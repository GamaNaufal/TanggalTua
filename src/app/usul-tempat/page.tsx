"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { PinPickerMap } from "@/components/map/PinPickerMap";
import { formatRupiah } from "@/components/places/placePresentation";
import { AppShell } from "@/components/shell/AppShell";
import {
  AlertIcon,
  CheckIcon,
  MapPinIcon,
  PriceTagIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { LoadingState } from "@/components/ui/StateFeedback";
import {
  MENU_CATEGORIES,
  MENU_CATEGORY_LABELS,
  PLACE_CATEGORIES,
  PRICE_BOUNDS,
  TEMBALANG_ZONES,
  UNDIP_GATE_COORDS,
} from "@/lib/domain/constants";
import type {
  Coordinates,
  MenuCategory,
  PlaceCategory,
  TembalangZone,
} from "@/lib/domain/types";
import { repositories, type SuggestPlaceResult } from "@/lib/repositories";

const TEMBALANG_ZONE_COORDS: Record<TembalangZone, Coordinates> = {
  Banjarsari: { lat: -7.0562, lng: 110.4391 },
  Gondang: { lat: -7.0558, lng: 110.4335 },
  Baskoro: { lat: -7.0539, lng: 110.4442 },
  Sirojudin: { lat: -7.0602, lng: 110.4395 },
  Bulusan: { lat: -7.0588, lng: 110.4492 },
  Timoho: { lat: -7.0542, lng: 110.4278 },
  "Mulawarman / Ngesrep": { lat: -7.0468, lng: 110.4254 },
  "Area Kampus / Jatisari": UNDIP_GATE_COORDS,
};

interface FieldErrors {
  name?: string;
  address?: string;
  openingHours?: string;
  coords?: string;
  initialMenuName?: string;
  initialPrice?: string;
}

function parseIntegerPrice(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return Number.NaN;
  }
  return Number(trimmed);
}

export default function SuggestPlacePage() {
  const { user, loading: authLoading } = useAuth();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<PlaceCategory>(PLACE_CATEGORIES[0]);
  const [zone, setZone] = useState<TembalangZone>(TEMBALANG_ZONES[0]);
  const [address, setAddress] = useState("");
  const [openingHours, setOpeningHours] = useState("");
  const [coords, setCoords] = useState<Coordinates>(UNDIP_GATE_COORDS);
  const [coordsInputValid, setCoordsInputValid] = useState(true);
  const [hasCustomPin, setHasCustomPin] = useState(false);

  const [initialMenuName, setInitialMenuName] = useState("");
  const [initialMenuCategory, setInitialMenuCategory] =
    useState<MenuCategory>("main");
  const [initialPriceText, setInitialPriceText] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] =
    useState<SuggestPlaceResult | null>(null);

  function handleZoneChange(nextZone: TembalangZone) {
    setZone(nextZone);
    if (!hasCustomPin) {
      setCoords(TEMBALANG_ZONE_COORDS[nextZone] ?? UNDIP_GATE_COORDS);
      setCoordsInputValid(true);
    }
  }

  function handleCoordsChange(nextCoords: Coordinates) {
    setCoords(nextCoords);
    setCoordsInputValid(true);
    setHasCustomPin(true);
    if (fieldErrors.coords) {
      setFieldErrors((prev) => ({ ...prev, coords: undefined }));
    }
  }

  function validateForm(): { valid: boolean; parsedPrice: number } {
    const errors: FieldErrors = {};

    if (name.trim().length === 0) {
      errors.name = "Nama tempat makan wajib diisi.";
    }
    if (address.trim().length === 0) {
      errors.address = "Alamat singkat wajib diisi.";
    }
    if (openingHours.trim().length === 0) {
      errors.openingHours = "Jam operasional wajib diisi.";
    }
    if (
      !coordsInputValid ||
      !Number.isFinite(coords.lat) ||
      !Number.isFinite(coords.lng) ||
      coords.lat < -90 ||
      coords.lat > 90 ||
      coords.lng < -180 ||
      coords.lng > 180 ||
      (coords.lat === 0 && coords.lng === 0)
    ) {
      errors.coords = "Koordinat lokasi pada peta tidak valid.";
    }
    if (initialMenuName.trim().length === 0) {
      errors.initialMenuName = "Nama menu awal wajib diisi.";
    }

    const parsedPrice = parseIntegerPrice(initialPriceText);
    if (
      !Number.isFinite(parsedPrice) ||
      !Number.isInteger(parsedPrice) ||
      parsedPrice < PRICE_BOUNDS.min ||
      parsedPrice > PRICE_BOUNDS.max
    ) {
      errors.initialPrice =
        "Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.";
    }

    setFieldErrors(errors);
    return { valid: Object.keys(errors).length === 0, parsedPrice };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const { valid, parsedPrice } = validateForm();
    if (!valid) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await repositories.place.suggestPlace({
        name: name.trim(),
        category,
        zone,
        address: address.trim(),
        lat: coords.lat,
        lng: coords.lng,
        openingHours: openingHours.trim(),
        initialMenuName: initialMenuName.trim(),
        initialMenuCategory,
        initialPrice: parsedPrice,
      });
      setSubmittedResult(result);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Gagal mengirim usulan tempat makan. Silakan coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForAnother() {
    setName("");
    setCategory(PLACE_CATEGORIES[0]);
    setZone(TEMBALANG_ZONES[0]);
    setAddress("");
    setOpeningHours("");
    setCoords(UNDIP_GATE_COORDS);
    setCoordsInputValid(true);
    setHasCustomPin(false);
    setInitialMenuName("");
    setInitialMenuCategory("main");
    setInitialPriceText("");
    setFieldErrors({});
    setSubmitError(null);
    setSubmittedResult(null);
  }

  const zoneDefaultCoords = TEMBALANG_ZONE_COORDS[zone] ?? UNDIP_GATE_COORDS;

  return (
    <AppShell maxWidth="narrow">
      <div className="space-y-5">
        <header className="space-y-1.5">
          <h1 className="text-[clamp(1.375rem,1.2rem+0.8vw,1.75rem)] font-bold tracking-tight text-ink">
            Usulkan Tempat Makan Baru
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            Tambahkan warung hemat sekitar Undip Tembalang yang belum terdaftar,
            lengkap dengan titik pin peta dan satu menu awal beserta harganya.
          </p>
        </header>

        {authLoading ? (
          <LoadingState
            message="Memeriksa status akun..."
            description="Memastikan sesi kontributor aktif sebelum menampilkan formulir."
          />
        ) : !user ? (
          <section
            aria-label="Autentikasi diperlukan untuk mengusulkan tempat makan"
            className="bg-surface border border-border rounded-xl p-6 space-y-4"
          >
            <div className="w-12 h-12 rounded-lg bg-surface-muted border border-border text-ink-muted flex items-center justify-center">
              <UserIcon size={22} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-ink">
                Masuk Terlebih Dahulu untuk Mengusulkan Tempat Makan
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                Akun dibutuhkan agar usulan tempat makan dan menu awal dapat
                ditinjau admin serta tampil di riwayat kontribusi Anda. Nama
                dan email tetap dirahasiakan dari tampilan publik.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                href="/login?redirect=/usul-tempat"
                className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
              >
                Masuk untuk Mengusulkan
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg border border-border-strong bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors"
              >
                Kembali ke Jelajah
              </Link>
            </div>
          </section>
        ) : user.isBanned ? (
          <section
            role="alert"
            className="bg-surface border border-status-ramai/30 rounded-xl p-6 space-y-3"
          >
            <div className="flex items-start gap-2.5 text-status-ramai">
              <AlertIcon size={20} className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                <h2 className="text-base font-bold">Akun Ditangguhkan</h2>
                <p className="text-sm text-ink leading-relaxed">
                  Akun Anda sedang dibatasi oleh admin sehingga belum dapat
                  mengirim usulan tempat makan baru.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/profil"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
              >
                Buka Profil
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
              >
                Kembali ke Jelajah
              </Link>
            </div>
          </section>
        ) : submittedResult ? (
          <section
            role="status"
            aria-live="polite"
            className="bg-surface border border-brand-ink/40 rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-lg bg-brand-soft text-status-sepi flex items-center justify-center shrink-0">
                <CheckIcon size={22} />
              </div>
              <div className="space-y-1 min-w-0">
                <span className="inline-flex items-center rounded-md bg-status-sedang-bg px-2.5 py-0.5 text-xs font-semibold text-status-sedang">
                  Menunggu verifikasi admin
                </span>
                <h2 className="text-lg font-bold text-ink">
                  Usulan Tempat Makan Berhasil Dikirim
                </h2>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Tempat makan, titik lokasi peta, dan menu awal telah disimpan.
                  Tim admin akan meninjau data ini sebelum tayang di direktori
                  publik.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-muted p-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-ink">{submittedResult.place.name}</p>
                <span className="text-xs text-ink-muted">
                  {submittedResult.place.category} · {submittedResult.place.zone}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                {submittedResult.place.address} ·{" "}
                {submittedResult.place.openingHours}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                <span className="text-xs font-medium text-ink">
                  Menu awal: {submittedResult.menuItem.name} (
                  {MENU_CATEGORY_LABELS[submittedResult.menuItem.category]})
                </span>
                <span className="font-mono tabular-nums font-bold text-ink">
                  {formatRupiah(submittedResult.priceEntry.price)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/profil"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover transition-colors"
              >
                Lihat di Profil
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
              >
                Kembali ke Jelajah
              </Link>
              <button
                type="button"
                onClick={handleResetForAnother}
                className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
              >
                Usulkan Tempat Lain
              </button>
            </div>
          </section>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className="space-y-5"
          >
            {submitError ? (
              <div
                role="alert"
                className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-4 py-3 flex items-start gap-2.5 text-sm font-medium text-status-ramai"
              >
                <AlertIcon size={18} className="mt-0.5 shrink-0" />
                <span>{submitError}</span>
              </div>
            ) : null}

            <section
              aria-label="Identitas tempat makan"
              className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
            >
              <h2 className="text-base font-bold text-ink">
                1. Informasi Tempat Makan
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor="suggest-place-name"
                  className="block text-sm font-semibold text-ink"
                >
                  Nama Tempat Makan
                </label>
                <input
                  id="suggest-place-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder="Contoh: Warung Makan Bu Rini"
                  aria-invalid={fieldErrors.name ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.name ? "suggest-place-name-error" : undefined
                  }
                  className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                />
                {fieldErrors.name ? (
                  <p
                    id="suggest-place-name-error"
                    role="alert"
                    className="text-xs font-medium text-status-ramai"
                  >
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="suggest-place-category"
                    className="block text-sm font-semibold text-ink"
                  >
                    Kategori Tempat
                  </label>
                  <select
                    id="suggest-place-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
                  >
                    {PLACE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="suggest-place-zone"
                    className="block text-sm font-semibold text-ink"
                  >
                    Kawasan Tembalang
                  </label>
                  <select
                    id="suggest-place-zone"
                    value={zone}
                    onChange={(e) =>
                      handleZoneChange(e.target.value as TembalangZone)
                    }
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
                  >
                    {TEMBALANG_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="suggest-place-address"
                  className="block text-sm font-semibold text-ink"
                >
                  Alamat Singkat
                </label>
                <input
                  id="suggest-place-address"
                  type="text"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (fieldErrors.address) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        address: undefined,
                      }));
                    }
                  }}
                  placeholder="Contoh: Jl. Banjarsari Selatan No. 18"
                  aria-invalid={fieldErrors.address ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.address
                      ? "suggest-place-address-error"
                      : undefined
                  }
                  className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                />
                {fieldErrors.address ? (
                  <p
                    id="suggest-place-address-error"
                    role="alert"
                    className="text-xs font-medium text-status-ramai"
                  >
                    {fieldErrors.address}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="suggest-place-opening-hours"
                  className="block text-sm font-semibold text-ink"
                >
                  Jam Operasional
                </label>
                <input
                  id="suggest-place-opening-hours"
                  type="text"
                  value={openingHours}
                  onChange={(e) => {
                    setOpeningHours(e.target.value);
                    if (fieldErrors.openingHours) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        openingHours: undefined,
                      }));
                    }
                  }}
                  placeholder="Contoh: 07:00 - 21:00"
                  aria-invalid={fieldErrors.openingHours ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.openingHours
                      ? "suggest-place-opening-hours-error"
                      : undefined
                  }
                  className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                />
                {fieldErrors.openingHours ? (
                  <p
                    id="suggest-place-opening-hours-error"
                    role="alert"
                    className="text-xs font-medium text-status-ramai"
                  >
                    {fieldErrors.openingHours}
                  </p>
                ) : null}
              </div>
            </section>

            <section
              aria-label="Pilih titik lokasi di peta"
              className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <MapPinIcon size={18} className="text-brand-ink" />
                  <span>2. Titik Lokasi pada Peta Tembalang</span>
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Ketuk lokasi warung di peta, gunakan GPS, atau masukkan
                  koordinat secara manual.
                </p>
              </div>

              <PinPickerMap
                lat={coords.lat}
                lng={coords.lng}
                onChange={handleCoordsChange}
                onValidationChange={setCoordsInputValid}
                defaultCoords={zoneDefaultCoords}
                defaultLabel={zone}
              />

              {fieldErrors.coords ? (
                <p role="alert" className="text-xs font-medium text-status-ramai">
                  {fieldErrors.coords}
                </p>
              ) : null}
            </section>

            <section
              aria-label="Menu awal dan harga"
              className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <PriceTagIcon size={18} className="text-brand-ink" />
                  <span>3. Menu Awal &amp; Harga</span>
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Sertakan minimal satu menu agar harga langsung muncul saat
                  usulan disetujui admin.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="suggest-initial-menu-name"
                  className="block text-sm font-semibold text-ink"
                >
                  Nama Menu Awal
                </label>
                <input
                  id="suggest-initial-menu-name"
                  type="text"
                  value={initialMenuName}
                  onChange={(e) => {
                    setInitialMenuName(e.target.value);
                    if (fieldErrors.initialMenuName) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        initialMenuName: undefined,
                      }));
                    }
                  }}
                  placeholder="Contoh: Nasi Ayam Goreng Lalapan"
                  aria-invalid={fieldErrors.initialMenuName ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.initialMenuName
                      ? "suggest-initial-menu-name-error"
                      : undefined
                  }
                  className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                />
                {fieldErrors.initialMenuName ? (
                  <p
                    id="suggest-initial-menu-name-error"
                    role="alert"
                    className="text-xs font-medium text-status-ramai"
                  >
                    {fieldErrors.initialMenuName}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="suggest-initial-menu-category"
                    className="block text-sm font-semibold text-ink"
                  >
                    Kategori Menu Awal
                  </label>
                  <select
                    id="suggest-initial-menu-category"
                    value={initialMenuCategory}
                    onChange={(e) =>
                      setInitialMenuCategory(e.target.value as MenuCategory)
                    }
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
                  >
                    {MENU_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {MENU_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="suggest-initial-price"
                    className="block text-sm font-semibold text-ink"
                  >
                    Harga Menu Awal (Rp)
                  </label>
                  <input
                    id="suggest-initial-price"
                    type="text"
                    inputMode="numeric"
                    value={initialPriceText}
                    onChange={(e) => {
                      setInitialPriceText(e.target.value);
                      if (fieldErrors.initialPrice) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          initialPrice: undefined,
                        }));
                      }
                    }}
                    placeholder="Contoh: 12000"
                    aria-invalid={fieldErrors.initialPrice ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.initialPrice
                        ? "suggest-initial-price-error"
                        : undefined
                    }
                    className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm font-mono tabular-nums font-semibold text-ink placeholder:text-ink-muted placeholder:font-sans"
                  />
                  {fieldErrors.initialPrice ? (
                    <p
                      id="suggest-initial-price-error"
                      role="alert"
                      className="text-xs font-medium text-status-ramai"
                    >
                      {fieldErrors.initialPrice}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">
                Usulan baru berstatus menunggu verifikasi admin sebelum tampil
                publik.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 px-6 py-2.5 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
              >
                {submitting ? "Mengirim Usulan..." : "Kirim Usulan Tempat"}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
