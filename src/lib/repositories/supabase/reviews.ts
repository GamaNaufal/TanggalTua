import type { ReviewRepository } from "@/lib/repositories/interfaces";
import {
  sortTimestampDesc,
  toPublicReview,
} from "@/lib/repositories/shared/projections";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  PUBLIC_VIEW_COLUMNS,
  PUBLIC_VIEWS,
  fetchAllViewRows,
  mapModerationReportRow,
  mapPublicReviewRow,
  toIndonesianError,
  type RawModerationReportRow,
  type RawPublicReviewRow,
  type SupabaseClientProvider,
} from "./mappers";

export function createSupabaseReviewRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): ReviewRepository {
  return {
    async listPublicReviews(placeId) {
      const client = getClient();
      const rows = await fetchAllViewRows<RawPublicReviewRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.reviews)
            .select(PUBLIC_VIEW_COLUMNS.reviews)
            .eq("place_id", placeId),
        "Gagal memuat ulasan tempat makan.",
      );

      return sortTimestampDesc(
        rows.map(mapPublicReviewRow),
        (row) => row.updatedAt,
      ).map(toPublicReview);
    },

    async upsertReview(input) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_upsert_review", {
        p_place_id: input.placeId,
        p_portion_rating: input.portionRating,
        p_taste_rating: input.tasteRating,
        p_cleanliness_rating: input.cleanlinessRating,
        p_comment: input.comment ?? null,
        p_tags: input.tags ?? [],
      });

      if (error) {
        throw toIndonesianError(error, "Gagal menyimpan ulasan.");
      }

      if (!data) {
        throw new Error("Respons penyimpanan ulasan tidak lengkap.");
      }

      return toPublicReview(mapPublicReviewRow(data as RawPublicReviewRow));
    },

    async reportContent(input) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_report_content", {
        p_target_type: input.targetType,
        p_target_id: input.targetId,
        p_reason: input.reason,
      });

      if (error) {
        throw toIndonesianError(error, "Gagal mengirim laporan konten.");
      }

      if (!data) {
        throw new Error("Respons laporan konten tidak lengkap.");
      }

      return mapModerationReportRow(data as RawModerationReportRow);
    },
  };
}
