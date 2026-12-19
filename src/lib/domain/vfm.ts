import { VFM_CONFIG } from "./constants";
import type { MenuItem, PriceEntry, Review } from "./types";

function computeMedian(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function parseTimestampOrMin(isoTimestamp: string): number {
  const ms = Date.parse(isoTimestamp);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

export type VfmMenuInput = Pick<MenuItem, "id" | "category" | "status">;
export type VfmPriceInput = Pick<PriceEntry, "menuItemId" | "price" | "status" | "createdAt">;
export type VfmReviewInput = Pick<
  Review,
  "portionRating" | "tasteRating" | "cleanlinessRating" | "status"
>;

/**
 * Computes representative price (`P_rep`) for a place from active menu items and active price entries.
 * Uses the median of newest active prices for `"main"` / `"package"` menus, falling back to all active menus.
 */
export function computeRepresentativePrice(
  menuItems: readonly VfmMenuInput[],
  activePrices: readonly VfmPriceInput[]
): number | null {
  const activeMenusById = new Map<string, VfmMenuInput>();
  for (const menu of menuItems) {
    if (menu.status === "active") {
      activeMenusById.set(menu.id, menu);
    }
  }

  if (activeMenusById.size === 0 || activePrices.length === 0) {
    return null;
  }

  const latestPriceByMenuId = new Map<string, { price: number; timestamp: number }>();
  for (const entry of activePrices) {
    if (entry.status !== "active" || !Number.isFinite(entry.price)) {
      continue;
    }
    if (!activeMenusById.has(entry.menuItemId)) {
      continue;
    }

    const timestamp = parseTimestampOrMin(entry.createdAt);
    const current = latestPriceByMenuId.get(entry.menuItemId);
    if (!current || timestamp >= current.timestamp) {
      latestPriceByMenuId.set(entry.menuItemId, { price: entry.price, timestamp });
    }
  }

  if (latestPriceByMenuId.size === 0) {
    return null;
  }

  const priorityPrices: number[] = [];
  const allLatestPrices: number[] = [];

  for (const [menuId, latest] of latestPriceByMenuId) {
    const menu = activeMenusById.get(menuId);
    if (!menu) {
      continue;
    }
    allLatestPrices.push(latest.price);
    if (menu.category === "main" || menu.category === "package") {
      priorityPrices.push(latest.price);
    }
  }

  return computeMedian(priorityPrices.length > 0 ? priorityPrices : allLatestPrices);
}

function computeAffordabilityScore(representativePrice: number): number {
  const { minPrice, maxPrice } = VFM_CONFIG.affordabilityRange;
  if (representativePrice <= minPrice) {
    return 1;
  }
  if (representativePrice >= maxPrice) {
    return 0;
  }
  return (maxPrice - representativePrice) / (maxPrice - minPrice);
}

/**
 * Computes aggregate rating averages and Value-for-Money (VfM) score (0-100) from active reviews.
 * Returns `vfmScore: null` when active reviews < 3 or when `representativePrice` is missing/non-finite.
 */
export function computeVfmScore(
  activeReviews: readonly VfmReviewInput[],
  representativePrice: number | null
): {
  vfmScore: number | null;
  avgPortion: number | null;
  avgTaste: number | null;
  avgCleanliness: number | null;
  reviewCount: number;
} {
  const validReviews = activeReviews.filter((review) => review.status === "active");
  const reviewCount = validReviews.length;

  if (reviewCount === 0) {
    return {
      vfmScore: null,
      avgPortion: null,
      avgTaste: null,
      avgCleanliness: null,
      reviewCount: 0,
    };
  }

  let sumPortion = 0;
  let sumTaste = 0;
  let sumCleanliness = 0;

  for (const review of validReviews) {
    sumPortion += review.portionRating;
    sumTaste += review.tasteRating;
    sumCleanliness += review.cleanlinessRating;
  }

  const avgPortion = sumPortion / reviewCount;
  const avgTaste = sumTaste / reviewCount;
  const avgCleanliness = sumCleanliness / reviewCount;

  if (
    reviewCount < VFM_CONFIG.minReviews ||
    representativePrice === null ||
    !Number.isFinite(representativePrice)
  ) {
    return {
      vfmScore: null,
      avgPortion,
      avgTaste,
      avgCleanliness,
      reviewCount,
    };
  }

  const { portion, taste, cleanliness } = VFM_CONFIG.qualityWeights;
  const qualityScore = (portion * avgPortion + taste * avgTaste + cleanliness * avgCleanliness) / 5;
  const affordabilityScore = computeAffordabilityScore(representativePrice);
  const rawScore =
    (VFM_CONFIG.scoreWeights.quality * qualityScore +
      VFM_CONFIG.scoreWeights.affordability * affordabilityScore) *
    100;

  return {
    vfmScore: Number.isFinite(rawScore) ? Math.round(rawScore) : null,
    avgPortion,
    avgTaste,
    avgCleanliness,
    reviewCount,
  };
}
