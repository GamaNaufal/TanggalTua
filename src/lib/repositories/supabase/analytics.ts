import type { AnalyticsRepository } from "@/lib/repositories/interfaces";
import {
  computeAreaPriceStatsFromRows,
  computeBestUnderBudgetFromRows,
  computeGlobalHeatmapFromRows,
  computePriceTrendsFromRows,
} from "@/lib/repositories/shared/analytics";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  loadPublicProjectionRows,
  type SupabaseClientProvider,
} from "./mappers";

export function createSupabaseAnalyticsRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): AnalyticsRepository {
  return {
    async getAreaPriceStats(filter) {
      const client = getClient();
      const rows = await loadPublicProjectionRows(client);
      return computeAreaPriceStatsFromRows(rows, filter, new Date());
    },

    async getGlobalHeatmap(filter) {
      const client = getClient();
      const rows = await loadPublicProjectionRows(client);
      return computeGlobalHeatmapFromRows(rows, filter, new Date());
    },

    async getPriceTrends(range = "90d", zone) {
      const client = getClient();
      const rows = await loadPublicProjectionRows(client);
      return computePriceTrendsFromRows(rows, range, zone, new Date());
    },

    async getBestUnderBudget(maxBudget, filter) {
      const client = getClient();
      const rows = await loadPublicProjectionRows(client);
      return computeBestUnderBudgetFromRows(rows, maxBudget, filter);
    },
  };
}
