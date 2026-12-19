import {
  MENU_CATEGORIES,
  PLACE_CATEGORIES,
  TEMBALANG_ZONES,
} from "@/lib/domain/constants";
import type {
  Coordinates,
  MenuItem,
  MockDatabaseState,
  MockUserRecord,
  Place,
  Profile,
  PublicReview,
  Review,
} from "@/lib/domain/types";
import type { UpdatePlacePatch } from "@/lib/repositories/interfaces";
import {
  computePlaceBundleFromRows,
  toPublicReview as toSharedPublicReview,
  type ComputedPublicPlaceBundle,
  type PublicProjectionRows,
  type PublicReviewRow,
} from "@/lib/repositories/shared/projections";

export {
  buildPublicMenus,
  comparePlaceSummaries,
  computeCheapestMainPrice,
  matchesPlaceFilters,
  sortTimestampDesc,
} from "@/lib/repositories/shared/projections";

export type ComputedPlaceBundle = ComputedPublicPlaceBundle;

let idCounter = 0;

export function generateMockId(prefix: string): string {
  idCounter += 1;
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function toPublicProfile(user: MockUserRecord): Profile {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isBanned: user.isBanned,
    createdAt: user.createdAt,
  };
}

export function findCurrentUser(db: MockDatabaseState): MockUserRecord | null {
  if (!db.currentUserId) {
    return null;
  }
  return db.users.find((u) => u.id === db.currentUserId) ?? null;
}

export function requireActivePlace(db: MockDatabaseState, placeId: string): Place {
  const place = db.places.find((p) => p.id === placeId);
  if (!place || place.status !== "active") {
    throw new Error("Tempat makan tidak ditemukan atau belum aktif.");
  }
  return place;
}

export function findEntityOrThrow<T extends { id: string }>(
  items: T[],
  id: string,
  notFoundMessage: string
): T {
  const found = items.find((item) => item.id === id);
  if (!found) {
    throw new Error(notFoundMessage);
  }
  return found;
}

export function requireActiveContributor(db: MockDatabaseState): MockUserRecord {
  const user = findCurrentUser(db);
  if (!user) {
    throw new Error("Silakan masuk terlebih dahulu untuk mengirim kontribusi.");
  }
  if (user.isBanned) {
    throw new Error("Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.");
  }
  return user;
}

export function requireAdminUser(db: MockDatabaseState): MockUserRecord {
  const user = findCurrentUser(db);
  if (!user || user.role !== "admin" || user.isBanned) {
    throw new Error("Akses khusus admin. Masuk dengan akun admin terlebih dahulu.");
  }
  return user;
}

export function toPublicReviewRow(
  review: Review,
  currentUserId: string | null
): PublicReviewRow {
  return {
    id: review.id,
    placeId: review.placeId,
    authorLabel: "Mahasiswa Undip",
    portionRating: review.portionRating,
    tasteRating: review.tasteRating,
    cleanlinessRating: review.cleanlinessRating,
    comment: review.comment,
    tags: [...review.tags],
    status: review.status,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    isOwn: currentUserId !== null && review.userId === currentUserId,
  };
}

export function toPublicReview(review: Review, currentUserId: string | null): PublicReview {
  return toSharedPublicReview(toPublicReviewRow(review, currentUserId));
}

export function toMockPublicProjectionRows(db: MockDatabaseState): PublicProjectionRows {
  return {
    places: db.places.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      zone: p.zone,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      openingHours: p.openingHours,
      status: p.status,
      createdAt: p.createdAt,
    })),
    menuItems: db.menuItems.map((m) => ({
      id: m.id,
      placeId: m.placeId,
      name: m.name,
      category: m.category,
      status: m.status,
      createdAt: m.createdAt,
    })),
    priceEntries: db.priceEntries.map((pe) => ({
      id: pe.id,
      menuItemId: pe.menuItemId,
      placeId: pe.placeId,
      price: pe.price,
      status: pe.status,
      createdAt: pe.createdAt,
    })),
    reviews: db.reviews.map((r) => toPublicReviewRow(r, db.currentUserId)),
    crowdReports: db.crowdReports.map((c) => ({
      id: c.id,
      placeId: c.placeId,
      level: c.level,
      reportedAt: c.reportedAt,
    })),
  };
}

export function computePlaceBundle(
  place: Place,
  db: MockDatabaseState,
  userCoords: Coordinates | null | undefined,
  now: Date
): ComputedPlaceBundle {
  return computePlaceBundleFromRows(
    place,
    toMockPublicProjectionRows(db),
    userCoords,
    now
  );
}

export function validateCoordinates(lat: number, lng: number): void {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    throw new Error("Koordinat lokasi pada peta tidak valid.");
  }
}

export function validatePlacePatch(patch: UpdatePlacePatch): void {
  if (patch.name !== undefined && patch.name.trim().length === 0) {
    throw new Error("Nama tempat makan tidak boleh kosong.");
  }
  if (patch.address !== undefined && patch.address.trim().length === 0) {
    throw new Error("Alamat tempat makan tidak boleh kosong.");
  }
  if (patch.openingHours !== undefined && patch.openingHours.trim().length === 0) {
    throw new Error("Jam operasional tidak boleh kosong.");
  }
  if (patch.category !== undefined && !PLACE_CATEGORIES.includes(patch.category)) {
    throw new Error("Kategori tempat makan tidak valid.");
  }
  if (patch.zone !== undefined && !TEMBALANG_ZONES.includes(patch.zone)) {
    throw new Error("Kawasan Tembalang tidak valid.");
  }
  if (patch.lat !== undefined || patch.lng !== undefined) {
    if (patch.lat === undefined || patch.lng === undefined) {
      throw new Error("Koordinat lintang dan bujur harus diisi bersamaan.");
    }
    validateCoordinates(patch.lat, patch.lng);
  }
}

export function applyPlacePatch(place: Place, patch: UpdatePlacePatch): void {
  if (patch.name !== undefined) {
    place.name = patch.name.trim();
  }
  if (patch.category !== undefined) {
    place.category = patch.category;
  }
  if (patch.zone !== undefined) {
    place.zone = patch.zone;
  }
  if (patch.address !== undefined) {
    place.address = patch.address.trim();
  }
  if (patch.openingHours !== undefined) {
    place.openingHours = patch.openingHours.trim();
  }
  if (patch.lat !== undefined && patch.lng !== undefined) {
    place.lat = patch.lat;
    place.lng = patch.lng;
  }
}

export function assertValidMenuCategory(category: string): asserts category is MenuItem["category"] {
  if (!MENU_CATEGORIES.includes(category as MenuItem["category"])) {
    throw new Error("Kategori menu tidak valid.");
  }
}
