import type { EntryStatus, Review, TrialMetrics } from "@/lib/domain/types";
import type {
  AdminRepository,
  ModerationQueue,
  UpdateActivePlacePatch,
  UpdatePlacePatch,
} from "@/lib/repositories/interfaces";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  mapMenuItemRow,
  mapModerationReportRow,
  mapPlaceRow,
  mapPriceEntryRow,
  mapProfileRow,
  toIndonesianError,
  type RawMenuItemRow,
  type RawModerationReportRow,
  type RawPlaceRow,
  type RawPriceEntryRow,
  type RawProfileRow,
  type SupabaseClientProvider,
} from "./mappers";

interface RawReviewRow {
  id: string;
  place_id: string;
  user_id: string;
  portion_rating: number;
  taste_rating: number;
  cleanliness_rating: number;
  comment: string | null;
  tags: string[] | null;
  status: EntryStatus;
  is_seed: boolean;
  created_at: string;
  updated_at: string;
}

interface RawAdminUserRow extends RawProfileRow {
  email: string | null;
}

interface RawModerationQueue {
  pending_places?: RawPlaceRow[];
  active_places?: RawPlaceRow[];
  flagged_prices?: Array<{
    entry: RawPriceEntryRow;
    place_name: string;
    menu_name: string;
    user_email: string;
  }>;
  open_reports?: Array<{
    report: RawModerationReportRow;
    target_label: string;
    target_status: string;
    reporter_email: string;
  }>;
  active_reviews?: Array<{
    review: RawReviewRow;
    place_name: string;
    user_email: string;
  }>;
  active_menus?: Array<{
    menu: RawMenuItemRow;
    place_name: string;
    price_count: number;
    latest_price: number | null;
  }>;
  users?: RawAdminUserRow[];
}

interface RawTrialMetrics {
  active_places: number;
  non_seed_price_entries: number;
  non_seed_reviews: number;
  non_seed_active_users: number;
}

function mapReviewRow(row: RawReviewRow): Review {
  return {
    id: row.id,
    placeId: row.place_id,
    userId: row.user_id,
    portionRating: row.portion_rating,
    tasteRating: row.taste_rating,
    cleanlinessRating: row.cleanliness_rating,
    comment: row.comment ?? undefined,
    tags: Array.isArray(row.tags) ? [...row.tags] : [],
    status: row.status,
    isSeed: row.is_seed === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPlacePatchPayload(patch?: UpdatePlacePatch): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (!patch) {
    return payload;
  }
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.zone !== undefined) payload.zone = patch.zone;
  if (patch.address !== undefined) payload.address = patch.address;
  if (patch.lat !== undefined) payload.lat = patch.lat;
  if (patch.lng !== undefined) payload.lng = patch.lng;
  if (patch.openingHours !== undefined) payload.opening_hours = patch.openingHours;
  return payload;
}

function toActivePlacePatchPayload(
  patch: UpdateActivePlacePatch,
): Record<string, unknown> {
  const payload = toPlacePatchPayload(patch);
  if (patch.status !== undefined) payload.status = patch.status;
  return payload;
}

export function createSupabaseAdminRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): AdminRepository {
  return {
    async getModerationQueue(): Promise<ModerationQueue> {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_get_queue");
      if (error) {
        throw toIndonesianError(error, "Gagal memuat antrean moderasi admin.");
      }

      const raw = data as RawModerationQueue | null;
      if (!raw) {
        throw new Error("Respons antrean moderasi admin tidak lengkap.");
      }

      return {
        pendingPlaces: (raw.pending_places ?? []).map(mapPlaceRow),
        activePlaces: (raw.active_places ?? []).map(mapPlaceRow),
        flaggedPrices: (raw.flagged_prices ?? []).map((item) => ({
          entry: mapPriceEntryRow(item.entry),
          placeName: item.place_name,
          menuName: item.menu_name,
          userEmail: item.user_email,
        })),
        openReports: (raw.open_reports ?? []).map((item) => ({
          report: mapModerationReportRow(item.report),
          targetLabel: item.target_label,
          targetStatus: item.target_status,
          reporterEmail: item.reporter_email,
        })),
        activeReviews: (raw.active_reviews ?? []).map((item) => ({
          review: mapReviewRow(item.review),
          placeName: item.place_name,
          userEmail: item.user_email,
        })),
        activeMenus: (raw.active_menus ?? []).map((item) => ({
          menu: mapMenuItemRow(item.menu),
          placeName: item.place_name,
          priceCount: item.price_count,
          latestPrice: item.latest_price ?? null,
        })),
        users: (raw.users ?? []).map((user) =>
          mapProfileRow(user, user.email ?? ""),
        ),
      };
    },

    async resolvePlace(id, decision, patch) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_resolve_place", {
        p_place_id: id,
        p_decision: decision,
        p_patch: toPlacePatchPayload(patch),
      });
      if (error) {
        throw toIndonesianError(error, "Gagal memproses usulan tempat makan.");
      }
      if (!data) {
        throw new Error("Respons moderasi tempat makan tidak lengkap.");
      }
      return mapPlaceRow(data as RawPlaceRow);
    },

    async updateActivePlace(id, patch) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_update_active_place", {
        p_place_id: id,
        p_patch: toActivePlacePatchPayload(patch),
      });
      if (error) {
        throw toIndonesianError(error, "Gagal memperbarui tempat makan aktif.");
      }
      if (!data) {
        throw new Error("Respons pembaruan tempat makan tidak lengkap.");
      }
      return mapPlaceRow(data as RawPlaceRow);
    },

    async resolvePriceFlag(id, decision) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_resolve_price_flag", {
        p_price_id: id,
        p_decision: decision,
      });
      if (error) {
        throw toIndonesianError(error, "Gagal memproses moderasi harga.");
      }
      if (!data) {
        throw new Error("Respons moderasi harga tidak lengkap.");
      }
      return mapPriceEntryRow(data as RawPriceEntryRow);
    },

    async resolveReview(id, decision) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_resolve_review", {
        p_review_id: id,
        p_decision: decision,
      });
      if (error) {
        throw toIndonesianError(error, "Gagal memproses moderasi ulasan.");
      }
      if (!data) {
        throw new Error("Respons moderasi ulasan tidak lengkap.");
      }
      return mapReviewRow(data as RawReviewRow);
    },

    async mergeMenuItem(sourceId, targetId) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_merge_menu_item", {
        p_source_id: sourceId,
        p_target_id: targetId,
      });
      if (error) {
        throw toIndonesianError(error, "Gagal menggabungkan menu.");
      }
      if (!data) {
        throw new Error("Respons penggabungan menu tidak lengkap.");
      }
      return mapMenuItemRow(data as RawMenuItemRow);
    },

    async hideMenuItem(id, reason) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_hide_menu_item", {
        p_menu_id: id,
        p_reason: reason ?? null,
      });
      if (error) {
        throw toIndonesianError(error, "Gagal menyembunyikan menu.");
      }
      if (!data) {
        throw new Error("Respons penyembunyian menu tidak lengkap.");
      }
      return mapMenuItemRow(data as RawMenuItemRow);
    },

    async setUserBan(userId, banned, hideExistingContent) {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_set_user_ban", {
        p_user_id: userId,
        p_banned: banned,
        p_hide_existing: hideExistingContent,
      });
      if (error) {
        throw toIndonesianError(error, "Gagal memperbarui status pengguna.");
      }
      const raw = data as RawAdminUserRow | null;
      if (!raw) {
        throw new Error("Respons pembaruan status pengguna tidak lengkap.");
      }
      return mapProfileRow(raw, raw.email ?? "");
    },

    async getTrialMetrics(): Promise<TrialMetrics> {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_admin_get_trial_metrics");
      if (error) {
        throw toIndonesianError(error, "Gagal memuat metrik uji coba.");
      }
      const raw = data as RawTrialMetrics | null;
      if (!raw) {
        throw new Error("Respons metrik uji coba tidak lengkap.");
      }
      return {
        activePlaces: raw.active_places,
        nonSeedPriceEntries: raw.non_seed_price_entries,
        nonSeedReviews: raw.non_seed_reviews,
        nonSeedActiveUsers: raw.non_seed_active_users,
      };
    },
  };
}
