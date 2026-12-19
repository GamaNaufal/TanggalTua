import { TEMBALANG_ZONES } from "@/lib/domain/constants";
import { buildPlaceHeatmap } from "@/lib/domain/crowd";
import type {
  AreaPriceStat,
  BudgetRecommendation,
  HeatmapCell,
  PriceTrendPoint,
  TembalangZone,
} from "@/lib/domain/types";
import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";
import type {
  AnalyticsFilterInput,
  AnalyticsTimeRange,
  BestUnderBudgetFilter,
  PriceRiser,
  PriceTrendsResult,
} from "@/lib/repositories/interfaces";
import {
  buildPublicMenus,
  isActiveStatus,
  type PublicMenuItemRow,
  type PublicPlaceRow,
  type PublicPriceEntryRow,
  type PublicProjectionRows,
} from "./projections";

export type PublicAnalyticsRows = PublicProjectionRows;

const DAY_MS = 24 * 3600_000;
const WIB_OFFSET_MS = 7 * 3600_000;
const SHORT_ID_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function isWithinRange(
  isoTimestamp: string,
  range: AnalyticsTimeRange,
  nowMs: number,
): boolean {
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) {
    return false;
  }
  if (range === "all") {
    return true;
  }
  const days = range === "30d" ? 30 : 90;
  const elapsed = nowMs - ms;
  return elapsed >= 0 && elapsed <= days * DAY_MS;
}

function getLatestPriceEntry(
  entries: readonly PublicPriceEntryRow[],
): PublicPriceEntryRow | null {
  let latest: PublicPriceEntryRow | null = null;
  let latestMs = Number.NEGATIVE_INFINITY;

  for (const entry of entries) {
    const ms = Date.parse(entry.createdAt);
    const safeMs = Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
    if (latest === null || safeMs >= latestMs) {
      latest = entry;
      latestMs = safeMs;
    }
  }
  return latest;
}

function getActivePlaces(
  rows: PublicAnalyticsRows,
  zone?: TembalangZone | null,
): PublicPlaceRow[] {
  return rows.places.filter(
    (place) => place.status === "active" && (!zone || place.zone === zone),
  );
}

function selectAnalyticalMenus(
  placeMenus: readonly PublicMenuItemRow[],
): PublicMenuItemRow[] {
  const activeMenus = placeMenus.filter((menu) => isActiveStatus(menu.status));
  const mainOrPackage = activeMenus.filter(
    (menu) => menu.category === "main" || menu.category === "package",
  );
  return mainOrPackage.length > 0 ? mainOrPackage : activeMenus;
}

export function computeAreaPriceStatsFromRows(
  rows: PublicAnalyticsRows,
  filter: AnalyticsFilterInput = {},
  now: Date = new Date(),
): AreaPriceStat[] {
  const range = filter.range ?? "all";
  const nowMs = now.getTime();
  const zones = filter.zone ? [filter.zone] : TEMBALANG_ZONES;

  return zones.map((zone) => {
    const zonePlaces = rows.places.filter(
      (place) => place.status === "active" && place.zone === zone,
    );
    const sampledPrices: number[] = [];

    for (const place of zonePlaces) {
      const targetMenus = selectAnalyticalMenus(
        rows.menuItems.filter((menu) => menu.placeId === place.id),
      );
      for (const menu of targetMenus) {
        const activeInRange = rows.priceEntries.filter(
          (entry) =>
            entry.menuItemId === menu.id &&
            isActiveStatus(entry.status) &&
            isWithinRange(entry.createdAt, range, nowMs),
        );
        const latest = getLatestPriceEntry(activeInRange);
        if (latest) {
          sampledPrices.push(latest.price);
        }
      }
    }

    if (sampledPrices.length === 0) {
      return {
        zone,
        avgPrice: null,
        minPrice: null,
        maxPrice: null,
        placeCount: zonePlaces.length,
        sampleCount: 0,
      };
    }

    const total = sampledPrices.reduce((sum, price) => sum + price, 0);
    return {
      zone,
      avgPrice: Math.round(total / sampledPrices.length),
      minPrice: Math.min(...sampledPrices),
      maxPrice: Math.max(...sampledPrices),
      placeCount: zonePlaces.length,
      sampleCount: sampledPrices.length,
    };
  });
}

export function computeGlobalHeatmapFromRows(
  rows: PublicAnalyticsRows,
  filter: AnalyticsFilterInput = {},
  now: Date = new Date(),
): { cells: HeatmapCell[]; quietestHours: number[] } {
  const range = filter.range ?? "all";
  const nowMs = now.getTime();
  const activePlaceIds = new Set(
    getActivePlaces(rows, filter.zone).map((place) => place.id),
  );

  const reports = rows.crowdReports.filter(
    (report) =>
      activePlaceIds.has(report.placeId) &&
      isWithinRange(report.reportedAt, range, nowMs),
  );
  return buildPlaceHeatmap(reports);
}

function getWibWeekBucket(
  isoTimestamp: string,
): { period: string; label: string } | null {
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) {
    return null;
  }
  const wibDate = new Date(ms + WIB_OFFSET_MS);
  const day = wibDate.getUTCDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  const mondayMs = Date.UTC(
    wibDate.getUTCFullYear(),
    wibDate.getUTCMonth(),
    wibDate.getUTCDate() - diffToMonday,
  );
  const monday = new Date(mondayMs);
  const period = monday.toISOString().slice(0, 10);
  const monthLabel = SHORT_ID_MONTHS[monday.getUTCMonth()] ?? "";
  const label = `${monday.getUTCDate()} ${monthLabel}`;
  return { period, label };
}

export function computePriceTrendsFromRows(
  rows: PublicAnalyticsRows,
  range: AnalyticsTimeRange = "90d",
  zone?: TembalangZone | null,
  now: Date = new Date(),
): PriceTrendsResult {
  const nowMs = now.getTime();
  const activePlaces = getActivePlaces(rows, zone);
  const placeById = new Map(activePlaces.map((place) => [place.id, place]));

  const allowedMenuById = new Map<
    string,
    { menu: PublicMenuItemRow; place: PublicPlaceRow }
  >();
  for (const place of activePlaces) {
    const placeMenus = selectAnalyticalMenus(
      rows.menuItems.filter((menu) => menu.placeId === place.id),
    );
    for (const menu of placeMenus) {
      allowedMenuById.set(menu.id, { menu, place });
    }
  }

  const buckets = new Map<
    string,
    { label: string; sum: number; count: number }
  >();
  const entriesByMenu = new Map<string, PublicPriceEntryRow[]>();

  for (const entry of rows.priceEntries) {
    if (
      !isActiveStatus(entry.status) ||
      !isWithinRange(entry.createdAt, range, nowMs)
    ) {
      continue;
    }
    if (!placeById.has(entry.placeId) || !allowedMenuById.has(entry.menuItemId)) {
      continue;
    }

    const bucketInfo = getWibWeekBucket(entry.createdAt);
    if (bucketInfo) {
      const existing = buckets.get(bucketInfo.period);
      if (existing) {
        existing.sum += entry.price;
        existing.count += 1;
      } else {
        buckets.set(bucketInfo.period, {
          label: bucketInfo.label,
          sum: entry.price,
          count: 1,
        });
      }
    }

    const menuBucket = entriesByMenu.get(entry.menuItemId);
    if (menuBucket) {
      menuBucket.push(entry);
    } else {
      entriesByMenu.set(entry.menuItemId, [entry]);
    }
  }

  const points: PriceTrendPoint[] = Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, stats]) => ({
      period,
      label: stats.label,
      avgPrice: Math.round(stats.sum / stats.count),
      sampleCount: stats.count,
    }));

  const topRisers: PriceRiser[] = [];
  for (const [menuItemId, entries] of entriesByMenu) {
    if (entries.length < 2) {
      continue;
    }
    const sortedAsc = [...entries].sort(
      (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
    );
    const earliest = sortedAsc[0];
    const latest = sortedAsc[sortedAsc.length - 1];
    if (latest.price <= earliest.price) {
      continue;
    }
    const meta = allowedMenuById.get(menuItemId);
    if (!meta) {
      continue;
    }
    const changeAmount = latest.price - earliest.price;
    const changePercent =
      Math.round((changeAmount / earliest.price) * 1000) / 10;
    topRisers.push({
      placeId: meta.place.id,
      placeName: meta.place.name,
      zone: meta.place.zone,
      menuItemId,
      menuName: meta.menu.name,
      previousPrice: earliest.price,
      latestPrice: latest.price,
      changeAmount,
      changePercent,
    });
  }

  topRisers.sort(
    (a, b) =>
      b.changePercent - a.changePercent ||
      b.changeAmount - a.changeAmount ||
      a.placeName.localeCompare(b.placeName),
  );

  return {
    points,
    topRisers: topRisers.slice(0, 8),
  };
}

export function computeBestUnderBudgetFromRows(
  rows: PublicAnalyticsRows,
  maxBudget: number,
  filter: BestUnderBudgetFilter = {},
): BudgetRecommendation[] {
  if (!Number.isFinite(maxBudget) || maxBudget <= 0) {
    return [];
  }

  const limit = filter.limit ?? 10;
  const activePlaces = getActivePlaces(rows, filter.zone);
  const recommendations: BudgetRecommendation[] = [];

  for (const place of activePlaces) {
    const placeMenus = rows.menuItems.filter((menu) => menu.placeId === place.id);
    const placePrices = rows.priceEntries.filter(
      (entry) => entry.placeId === place.id,
    );
    const publicMenus = buildPublicMenus(placeMenus, placePrices);

    const qualifyingMenus = publicMenus
      .filter(
        (menu) =>
          (menu.category === "main" || menu.category === "package") &&
          menu.latestPrice <= maxBudget,
      )
      .sort((a, b) => a.latestPrice - b.latestPrice);

    if (qualifyingMenus.length === 0) {
      continue;
    }

    const bestMenu = qualifyingMenus[0];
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
    const activeReviews = rows.reviews.filter(
      (review) => review.placeId === place.id && isActiveStatus(review.status),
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

    recommendations.push({
      placeId: place.id,
      placeName: place.name,
      zone: place.zone,
      category: place.category,
      menuItemId: bestMenu.id,
      menuName: bestMenu.name,
      price: bestMenu.latestPrice,
      vfmScore: vfm.vfmScore,
      reviewCount: vfm.reviewCount,
    });
  }

  recommendations.sort((a, b) => {
    const aHasVfm = a.vfmScore !== null ? 0 : 1;
    const bHasVfm = b.vfmScore !== null ? 0 : 1;
    if (aHasVfm !== bHasVfm) {
      return aHasVfm - bHasVfm;
    }
    const vfmDiff = (b.vfmScore ?? -1) - (a.vfmScore ?? -1);
    if (vfmDiff !== 0) {
      return vfmDiff;
    }
    const priceDiff = a.price - b.price;
    if (priceDiff !== 0) {
      return priceDiff;
    }
    return b.reviewCount - a.reviewCount || a.placeName.localeCompare(b.placeName);
  });

  return recommendations.slice(0, limit);
}
