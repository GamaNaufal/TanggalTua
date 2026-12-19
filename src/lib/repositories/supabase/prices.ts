import type {
  PriceRepository,
  SubmitPriceResult,
} from "@/lib/repositories/interfaces";
import { sortTimestampDesc } from "@/lib/repositories/shared/projections";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  PUBLIC_VIEW_COLUMNS,
  PUBLIC_VIEWS,
  fetchAllViewRows,
  mapMenuItemRow,
  mapPriceEntryRow,
  toIndonesianError,
  type RawMenuItemRow,
  type RawPriceEntryRow,
  type RawPublicPriceEntryRow,
  type SupabaseClientProvider,
} from "./mappers";

interface RawSubmitPriceResult {
  menu_item: RawMenuItemRow;
  price_entry: RawPriceEntryRow;
}

export function createSupabasePriceRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): PriceRepository {
  return {
    async submitPrice(input): Promise<SubmitPriceResult> {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_submit_price", {
        p_place_id: input.placeId,
        p_menu_item_id: input.menuItemId?.trim() || null,
        p_menu_name: input.menuName ?? null,
        p_menu_category: input.menuCategory ?? "main",
        p_price: input.price,
      });

      if (error) {
        throw toIndonesianError(error, "Gagal mengirim pembaruan harga.");
      }

      const raw = data as RawSubmitPriceResult | null;
      if (!raw || !raw.menu_item || !raw.price_entry) {
        throw new Error("Respons pembaruan harga tidak lengkap.");
      }

      return {
        menuItem: mapMenuItemRow(raw.menu_item),
        priceEntry: mapPriceEntryRow(raw.price_entry),
      };
    },

    async getPriceHistory(menuItemId) {
      const client = getClient();
      const rows = await fetchAllViewRows<RawPublicPriceEntryRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.priceEntries)
            .select(PUBLIC_VIEW_COLUMNS.priceEntries)
            .eq("menu_item_id", menuItemId),
        "Gagal memuat riwayat harga menu.",
      );

      return sortTimestampDesc(rows, (row) => row.created_at).map((row) => ({
        id: row.id,
        price: row.price,
        createdAt: row.created_at,
      }));
    },
  };
}
