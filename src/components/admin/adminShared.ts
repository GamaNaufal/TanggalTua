import { PLACE_CATEGORIES, TEMBALANG_ZONES } from "@/lib/domain/constants";
import type { Place, PlaceCategory, TembalangZone } from "@/lib/domain/types";
import type { UpdatePlacePatch } from "@/lib/repositories";

export type AdminTabKey = "places" | "flags" | "community" | "metrics";

export interface PlaceDraftFields {
  name: string;
  zone: TembalangZone;
  category: PlaceCategory;
  address: string;
  openingHours: string;
  latText: string;
  lngText: string;
}

export function placeToDraftFields(place: Place): PlaceDraftFields {
  return {
    name: place.name,
    zone: place.zone,
    category: place.category,
    address: place.address,
    openingHours: place.openingHours,
    latText: String(place.lat),
    lngText: String(place.lng),
  };
}

export function formatAdminDate(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    return "-";
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function validatePlaceDraft(
  fields: PlaceDraftFields
): { ok: true; patch: UpdatePlacePatch } | { ok: false; message: string } {
  const name = fields.name.trim();
  const address = fields.address.trim();
  const openingHours = fields.openingHours.trim();
  const latText = fields.latText.trim();
  const lngText = fields.lngText.trim();

  if (!name) {
    return { ok: false, message: "Nama tempat makan wajib diisi." };
  }
  if (!address) {
    return { ok: false, message: "Alamat tempat makan wajib diisi." };
  }
  if (!openingHours) {
    return { ok: false, message: "Jam operasional wajib diisi." };
  }
  if (!TEMBALANG_ZONES.includes(fields.zone)) {
    return { ok: false, message: "Kawasan Tembalang tidak valid." };
  }
  if (!PLACE_CATEGORIES.includes(fields.category)) {
    return { ok: false, message: "Kategori tempat makan tidak valid." };
  }
  if (!latText || !lngText) {
    return {
      ok: false,
      message: "Koordinat lintang dan bujur harus berupa angka geografis yang valid.",
    };
  }

  const lat = Number(latText);
  const lng = Number(lngText);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return {
      ok: false,
      message: "Koordinat lintang dan bujur harus berupa angka geografis yang valid.",
    };
  }

  return {
    ok: true,
    patch: {
      name,
      zone: fields.zone,
      category: fields.category,
      address,
      openingHours,
      lat,
      lng,
    },
  };
}
