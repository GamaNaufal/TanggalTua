import type {
  AreaPriceStat,
  BudgetRecommendation,
  HeatmapCell,
  MockDatabaseState,
  TembalangZone,
} from "@/lib/domain/types";
import type {
  AnalyticsFilterInput,
  AnalyticsTimeRange,
  BestUnderBudgetFilter,
  PriceTrendsResult,
} from "@/lib/repositories/interfaces";
import {
  computeAreaPriceStatsFromRows,
  computeBestUnderBudgetFromRows,
  computeGlobalHeatmapFromRows,
  computePriceTrendsFromRows,
} from "@/lib/repositories/shared/analytics";
import { toMockPublicProjectionRows } from "./projections";

export function computeAreaPriceStats(
  db: MockDatabaseState,
  filter: AnalyticsFilterInput = {},
  now: Date = new Date()
): AreaPriceStat[] {
  return computeAreaPriceStatsFromRows(toMockPublicProjectionRows(db), filter, now);
}

export function computeGlobalHeatmap(
  db: MockDatabaseState,
  filter: AnalyticsFilterInput = {},
  now: Date = new Date()
): { cells: HeatmapCell[]; quietestHours: number[] } {
  return computeGlobalHeatmapFromRows(toMockPublicProjectionRows(db), filter, now);
}

export function computePriceTrends(
  db: MockDatabaseState,
  range: AnalyticsTimeRange = "90d",
  zone?: TembalangZone | null,
  now: Date = new Date()
): PriceTrendsResult {
  return computePriceTrendsFromRows(toMockPublicProjectionRows(db), range, zone, now);
}

export function computeBestUnderBudget(
  db: MockDatabaseState,
  maxBudget: number,
  filter: BestUnderBudgetFilter = {}
): BudgetRecommendation[] {
  return computeBestUnderBudgetFromRows(toMockPublicProjectionRows(db), maxBudget, filter);
}
