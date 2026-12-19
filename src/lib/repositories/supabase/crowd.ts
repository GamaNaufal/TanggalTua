import { resolveCurrentCrowd } from "@/lib/domain/crowd";
import type { CrowdRepository } from "@/lib/repositories/interfaces";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  PUBLIC_VIEW_COLUMNS,
  PUBLIC_VIEWS,
  fetchAllViewRows,
  mapCrowdSummaryRow,
  mapPublicCrowdReportRow,
  toIndonesianError,
  type RawCrowdSummaryRow,
  type RawPublicCrowdReportRow,
  type SupabaseClientProvider,
} from "./mappers";

export function createSupabaseCrowdRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): CrowdRepository {
  return {
    async submitCrowdReport(input) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_submit_crowd_report", {
        p_place_id: input.placeId,
        p_level: input.level,
      });

      if (error) {
        throw toIndonesianError(error, "Gagal mengirim laporan keramaian.");
      }

      if (!data) {
        throw new Error("Respons laporan keramaian tidak lengkap.");
      }

      return mapCrowdSummaryRow(data as RawCrowdSummaryRow);
    },

    async getPlaceCrowdSummary(placeId) {
      const client = getClient();
      const rows = await fetchAllViewRows<RawPublicCrowdReportRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.crowdReports)
            .select(PUBLIC_VIEW_COLUMNS.crowdReports)
            .eq("place_id", placeId),
        "Gagal memuat ringkasan keramaian.",
      );

      return resolveCurrentCrowd(rows.map(mapPublicCrowdReportRow), new Date());
    },
  };
}
