import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import { buildPlaceHeatmap, resolveCurrentCrowd } from "@/lib/domain/crowd";
import { calculateHaversineMeters } from "@/lib/domain/geo";
import type {
  Coordinates,
  CrowdLevel,
  EntryStatus,
  MenuCategory,
  MenuStatus,
  PlaceCategory,
  PlaceFilterInput,
  PlaceSortBy,
  PlaceStatus,
  PublicMenuItem,
  PublicPlaceDetail,
  PublicPlaceSummary,
  PublicPricePoint,
  PublicReview,
  TembalangZone,
} from "@/lib/domain/types";
import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";

export interface PublicPlaceRow {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  openingHours: string;
  status: PlaceStatus;
  createdAt?: string;
}

export interface PublicMenuItemRow {
  id: string;
  placeId: string;
  name: string;
  category: MenuCategory;
  status?: MenuStatus;
  createdAt?: string;
}

export interface PublicPriceEntryRow {
  id: string;
  menuItemId: string;
  placeId: string;
  price: number;
  status?: EntryStatus;
  createdAt: string;
}

export interface PublicReviewRow {
  id: string;
  placeId: string;
  authorLabel?: string;
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string | null;
  tags: readonly string[];
  status?: EntryStatus;
  createdAt: string;
  updatedAt: string;
  isOwn?: boolean | null;
}

export interface PublicCrowdReportRow {
  id: string;
  placeId: string;
  level: CrowdLevel;
  reportedAt: string;
}

export interface PublicProjectionRows {
  places: readonly PublicPlaceRow[];
  menuItems: readonly PublicMenuItemRow[];
  priceEntries: readonly PublicPriceEntryRow[];
  reviews: readonly PublicReviewRow[];
  crowdReports: readonly PublicCrowdReportRow[];
}

export interface ComputedPublicPlaceBundle {
  summary: PublicPlaceSummary;
  publicMenus: PublicMenuItem[];
  activeReviews: PublicReviewRow[];
  crowdReports: PublicCrowdReportRow[];
}

export function isActiveStatus(status: string | undefined): boolean {
  return status === undefined || status === "active";
}

export function sortTimestampDesc<T>(
  items: readonly T[],
  getTimestamp: (item: T) => string,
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

export function toPublicReview(review: PublicReviewRow): PublicReview {
  return {
    id: review.id,
    placeId: review.placeId,
    authorLabel: "Mahasiswa Undip",
    portionRating: review.portionRating,
    tasteRating: review.tasteRating,
    cleanlinessRating: review.cleanlinessRating,
    comment: review.comment ?? undefined,
    tags: [...review.tags],
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    isOwn: review.isOwn === true,
  };
}

export function buildPublicMenus(
  placeMenus: readonly PublicMenuItemRow[],
  placePrices: readonly PublicPriceEntryRow[],
): PublicMenuItem[] {
  const activePricesByMenu = new Map<string, PublicPriceEntryRow[]>();
  for (const entry of placePrices) {
    if (!isActiveStatus(entry.status) || !Number.isFinite(entry.price)) {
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
    if (!isActiveStatus(menu.status)) {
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

export function computeCheapestMainPrice(
  menus: readonly PublicMenuItem[],
): number | null {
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

export function computePlaceBundleFromRows(
  place: PublicPlaceRow,
  rows: Omit<PublicProjectionRows, "places">,
  userCoords: Coordinates | null | undefined,
  now: Date = new Date(),
): ComputedPublicPlaceBundle {
  const placeMenus = rows.menuItems.filter((m) => m.placeId === place.id);
  const placePrices = rows.priceEntries.filter((pe) => pe.placeId === place.id);
  const activeReviews = rows.reviews.filter(
    (r) => r.placeId === place.id && isActiveStatus(r.status),
  );
  const crowdReports = rows.crowdReports.filter((c) => c.placeId === place.id);

  const publicMenus = buildPublicMenus(placeMenus, placePrices);
  const cheapestMainPrice = computeCheapestMainPrice(publicMenus);
  const representativePrice = computeRepresentativePrice(
    placeMenus.map((m) => ({
      id: m.id,
      category: m.category,
      status: m.status ?? "active",
    })),
    placePrices.map((pe) => ({
      menuItemId: pe.menuItemId,
      price: pe.price,
      status: pe.status ?? "active",
      createdAt: pe.createdAt,
    })),
  );
  const vfm = computeVfmScore(
    activeReviews.map((r) => ({
      portionRating: r.portionRating,
      tasteRating: r.tasteRating,
      cleanlinessRating: r.cleanlinessRating,
      status: r.status ?? "active",
    })),
    representativePrice,
  );
  const currentCrowd = resolveCurrentCrowd(crowdReports, now);
  const distanceMeters = calculateHaversineMeters(
    { lat: place.lat, lng: place.lng },
    userCoords ?? UNDIP_GATE_COORDS,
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
  bundle: ComputedPublicPlaceBundle,
  filters: PlaceFilterInput,
): boolean {
  const { summary, publicMenus } = bundle;

  if (filters.search && filters.search.trim().length > 0) {
    const query = filters.search.trim().toLowerCase();
    const matchesPlace =
      summary.name.toLowerCase().includes(query) ||
      summary.zone.toLowerCase().includes(query) ||
      summary.category.toLowerCase().includes(query) ||
      summary.address.toLowerCase().includes(query);
    const matchesMenu = publicMenus.some((menu) =>
      menu.name.toLowerCase().includes(query),
    );
    if (!matchesPlace && !matchesMenu) {
      return false;
    }
  }

  if (filters.maxBudget != null && Number.isFinite(filters.maxBudget)) {
    if (
      summary.cheapestMainPrice === null ||
      summary.cheapestMainPrice > filters.maxBudget
    ) {
      return false;
    }
  }

  if (
    filters.maxDistanceMeters != null &&
    Number.isFinite(filters.maxDistanceMeters)
  ) {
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

  if (
    filters.minPortionRating != null &&
    Number.isFinite(filters.minPortionRating)
  ) {
    if (
      summary.avgPortion === null ||
      summary.avgPortion < filters.minPortionRating
    ) {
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
    const overall =
      (summary.avgPortion + summary.avgTaste + summary.avgCleanliness) / 3;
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
  return (
    summary.cheapestMainPrice ??
    summary.representativePrice ??
    Number.POSITIVE_INFINITY
  );
}

function compareBySortMode(
  a: PublicPlaceSummary,
  b: PublicPlaceSummary,
  sortBy: PlaceSortBy,
): number {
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
  filters: PlaceFilterInput,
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

export function listPublicPlacesFromRows(
  rows: PublicProjectionRows,
  filters: PlaceFilterInput = {},
  now: Date = new Date(),
): PublicPlaceSummary[] {
  const bundles = rows.places
    .filter((place) => place.status === "active")
    .map((place) =>
      computePlaceBundleFromRows(place, rows, filters.userCoords, now),
    )
    .filter((bundle) => matchesPlaceFilters(bundle, filters));

  return bundles
    .map((bundle) => bundle.summary)
    .sort((a, b) => comparePlaceSummaries(a, b, filters));
}

export function buildPublicPlaceDetailFromRows(
  rows: PublicProjectionRows,
  placeId: string,
  userCoords?: Coordinates | null,
  now: Date = new Date(),
): PublicPlaceDetail | null {
  const place = rows.places.find((p) => p.id === placeId);
  if (!place || place.status !== "active") {
    return null;
  }

  const bundle = computePlaceBundleFromRows(place, rows, userCoords, now);
  const sortedReviews = sortTimestampDesc(
    bundle.activeReviews,
    (r) => r.updatedAt,
  ).map(toPublicReview);
  const heatmap = buildPlaceHeatmap(bundle.crowdReports);

  return {
    ...bundle.summary,
    menus: bundle.publicMenus,
    reviews: sortedReviews,
    heatmap,
  };
}
