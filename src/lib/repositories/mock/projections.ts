import {
  MENU_CATEGORIES,
  PLACE_CATEGORIES,
  TEMBALANG_ZONES,
  UNDIP_GATE_COORDS,
} from "@/lib/domain/constants";
import { resolveCurrentCrowd } from "@/lib/domain/crowd";
import { calculateHaversineMeters } from "@/lib/domain/geo";
import type {
  Coordinates,
  CrowdReport,
  MenuItem,
  MockDatabaseState,
  MockUserRecord,
  Place,
  PlaceFilterInput,
  PlaceSortBy,
  PriceEntry,
  Profile,
  PublicMenuItem,
  PublicPlaceSummary,
  PublicPricePoint,
  PublicReview,
  Review,
} from "@/lib/domain/types";
import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";
import type { UpdatePlacePatch } from "@/lib/repositories/interfaces";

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

export function sortTimestampDesc<T>(
  items: T[],
  getTimestamp: (item: T) => string
): T[] {
  return items
    .map((item, index) => ({
      item,
      index,
      ms: Date.parse(getTimestamp(item)),
    }))
    .sort((a, b) => {
      const aMs = Number.isFinite(a.ms) ? a.ms : Number.NEGATIVE_INFINITY;
      const bMs = Number.isFinite(b.ms) ? b.ms : Number.NEGATIVE_INFINITY;
      if (bMs !== aMs) {
        return bMs - aMs;
      }
      return b.index - a.index;
    })
    .map((entry) => entry.item);
}

export function toPublicReview(review: Review, currentUserId: string | null): PublicReview {
  return {
    id: review.id,
    placeId: review.placeId,
    authorLabel: "Mahasiswa Undip",
    portionRating: review.portionRating,
    tasteRating: review.tasteRating,
    cleanlinessRating: review.cleanlinessRating,
    comment: review.comment,
    tags: [...review.tags],
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    isOwn: currentUserId !== null && review.userId === currentUserId,
  };
}

export function buildPublicMenus(
  placeMenus: MenuItem[],
  placePrices: PriceEntry[]
): PublicMenuItem[] {
  const activePricesByMenu = new Map<string, PriceEntry[]>();
  for (const entry of placePrices) {
    if (entry.status !== "active" || !Number.isFinite(entry.price)) {
      continue;
    }
    const bucket = activePricesByMenu.get(entry.menuItemId);
    if (bucket) {
      bucket.push(entry);
    } else {
      activePricesByMenu.set(entry.menuItemId, [entry]);
    }
  }

  const menus: PublicMenuItem[] = [];
  for (const menu of placeMenus) {
    if (menu.status !== "active") {
      continue;
    }
    const rawEntries = activePricesByMenu.get(menu.id);
    if (!rawEntries || rawEntries.length === 0) {
      continue;
    }

    const sortedNewest = sortTimestampDesc(rawEntries, (pe) => pe.createdAt);
    const history: PublicPricePoint[] = sortedNewest.map((pe) => ({
      id: pe.id,
      price: pe.price,
      createdAt: pe.createdAt,
    }));

    menus.push({
      id: menu.id,
      placeId: menu.placeId,
      name: menu.name,
      category: menu.category,
      latestPrice: history[0].price,
      latestUpdatedAt: history[0].createdAt,
      history,
    });
  }

  return menus;
}

export function computeCheapestMainPrice(menus: PublicMenuItem[]): number | null {
  let cheapest: number | null = null;
  for (const menu of menus) {
    if (menu.category !== "main" && menu.category !== "package") {
      continue;
    }
    if (cheapest === null || menu.latestPrice < cheapest) {
      cheapest = menu.latestPrice;
    }
  }
  return cheapest;
}

export interface ComputedPlaceBundle {
  summary: PublicPlaceSummary;
  publicMenus: PublicMenuItem[];
  activeReviews: Review[];
  crowdReports: CrowdReport[];
}

export function computePlaceBundle(
  place: Place,
  db: MockDatabaseState,
  userCoords: Coordinates | null | undefined,
  now: Date
): ComputedPlaceBundle {
  const placeMenus = db.menuItems.filter((m) => m.placeId === place.id);
  const placePrices = db.priceEntries.filter((pe) => pe.placeId === place.id);
  const activeReviews = db.reviews.filter(
    (r) => r.placeId === place.id && r.status === "active"
  );
  const crowdReports = db.crowdReports.filter((c) => c.placeId === place.id);

  const publicMenus = buildPublicMenus(placeMenus, placePrices);
  const cheapestMainPrice = computeCheapestMainPrice(publicMenus);
  const representativePrice = computeRepresentativePrice(placeMenus, placePrices);
  const vfm = computeVfmScore(activeReviews, representativePrice);
  const currentCrowd = resolveCurrentCrowd(crowdReports, now);
  const distanceMeters = calculateHaversineMeters(
    { lat: place.lat, lng: place.lng },
    userCoords ?? UNDIP_GATE_COORDS
  );

  return {
    summary: {
      id: place.id,
      name: place.name,
      category: place.category,
      zone: place.zone,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      openingHours: place.openingHours,
      status: place.status,
      distanceMeters,
      vfmScore: vfm.vfmScore,
      reviewCount: vfm.reviewCount,
      avgPortion: vfm.avgPortion,
      avgTaste: vfm.avgTaste,
      avgCleanliness: vfm.avgCleanliness,
      cheapestMainPrice,
      representativePrice,
      currentCrowd,
    },
    publicMenus,
    activeReviews,
    crowdReports,
  };
}

export function matchesPlaceFilters(
  bundle: ComputedPlaceBundle,
  filters: PlaceFilterInput
): boolean {
  const { summary, publicMenus } = bundle;

  if (filters.search && filters.search.trim().length > 0) {
    const query = filters.search.trim().toLowerCase();
    const matchesPlace =
      summary.name.toLowerCase().includes(query) ||
      summary.zone.toLowerCase().includes(query) ||
      summary.category.toLowerCase().includes(query) ||
      summary.address.toLowerCase().includes(query);
    const matchesMenu = publicMenus.some((menu) => menu.name.toLowerCase().includes(query));
    if (!matchesPlace && !matchesMenu) {
      return false;
    }
  }

  if (filters.maxBudget != null && Number.isFinite(filters.maxBudget)) {
    if (summary.cheapestMainPrice === null || summary.cheapestMainPrice > filters.maxBudget) {
      return false;
    }
  }

  if (filters.maxDistanceMeters != null && Number.isFinite(filters.maxDistanceMeters)) {
    if (summary.distanceMeters > filters.maxDistanceMeters) {
      return false;
    }
  }

  if (filters.zone != null && summary.zone !== filters.zone) {
    return false;
  }

  if (filters.category != null && summary.category !== filters.category) {
    return false;
  }

  if (filters.minPortionRating != null && Number.isFinite(filters.minPortionRating)) {
    if (summary.avgPortion === null || summary.avgPortion < filters.minPortionRating) {
      return false;
    }
  }

  if (filters.minRating != null && Number.isFinite(filters.minRating)) {
    if (
      summary.avgPortion === null ||
      summary.avgTaste === null ||
      summary.avgCleanliness === null
    ) {
      return false;
    }
    const overall = (summary.avgPortion + summary.avgTaste + summary.avgCleanliness) / 3;
    if (overall < filters.minRating) {
      return false;
    }
  }

  if (filters.quietNow === true && summary.currentCrowd.level !== "sepi") {
    return false;
  }

  return true;
}

function getEffectivePrice(summary: PublicPlaceSummary): number {
  return summary.cheapestMainPrice ?? summary.representativePrice ?? Number.POSITIVE_INFINITY;
}

function compareBySortMode(a: PublicPlaceSummary, b: PublicPlaceSummary, sortBy: PlaceSortBy): number {
  if (sortBy === "cheapest") {
    const priceDiff = getEffectivePrice(a) - getEffectivePrice(b);
    if (priceDiff !== 0) {
      return priceDiff;
    }
    const vfmDiff = (b.vfmScore ?? -1) - (a.vfmScore ?? -1);
    if (vfmDiff !== 0) {
      return vfmDiff;
    }
    return a.distanceMeters - b.distanceMeters || a.name.localeCompare(b.name);
  }

  if (sortBy === "nearest") {
    const distDiff = a.distanceMeters - b.distanceMeters;
    if (distDiff !== 0) {
      return distDiff;
    }
    const vfmDiff = (b.vfmScore ?? -1) - (a.vfmScore ?? -1);
    return vfmDiff !== 0 ? vfmDiff : a.name.localeCompare(b.name);
  }

  if (sortBy === "portion") {
    const aPortion = a.avgPortion ?? -1;
    const bPortion = b.avgPortion ?? -1;
    if (bPortion !== aPortion) {
      return bPortion - aPortion;
    }
    const vfmDiff = (b.vfmScore ?? -1) - (a.vfmScore ?? -1);
    if (vfmDiff !== 0) {
      return vfmDiff;
    }
    return a.distanceMeters - b.distanceMeters || a.name.localeCompare(b.name);
  }

  // Default "vfm": scored places descending first, null scores last
  const aHasVfm = a.vfmScore !== null ? 0 : 1;
  const bHasVfm = b.vfmScore !== null ? 0 : 1;
  if (aHasVfm !== bHasVfm) {
    return aHasVfm - bHasVfm;
  }
  const vfmDiff = (b.vfmScore ?? -1) - (a.vfmScore ?? -1);
  if (vfmDiff !== 0) {
    return vfmDiff;
  }
  const priceDiff = getEffectivePrice(a) - getEffectivePrice(b);
  if (priceDiff !== 0) {
    return priceDiff;
  }
  return a.distanceMeters - b.distanceMeters || a.name.localeCompare(b.name);
}

export function comparePlaceSummaries(
  a: PublicPlaceSummary,
  b: PublicPlaceSummary,
  filters: PlaceFilterInput
): number {
  if (filters.quietNow === true) {
    const aLive = a.currentCrowd.source === "live" ? 0 : 1;
    const bLive = b.currentCrowd.source === "live" ? 0 : 1;
    if (aLive !== bLive) {
      return aLive - bLive;
    }
  }
  return compareBySortMode(a, b, filters.sortBy ?? "vfm");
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
