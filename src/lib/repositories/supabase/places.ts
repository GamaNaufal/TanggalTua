import type {
  PlaceRepository,
  SuggestPlaceResult,
} from "@/lib/repositories/interfaces";
import {
  buildPublicPlaceDetailFromRows,
  listPublicPlacesFromRows,
} from "@/lib/repositories/shared/projections";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  PUBLIC_VIEW_COLUMNS,
  PUBLIC_VIEWS,
  fetchAllViewRows,
  loadPublicProjectionRows,
  mapMenuItemRow,
  mapPlaceRow,
  mapPriceEntryRow,
  mapPublicCrowdReportRow,
  mapPublicMenuItemRow,
  mapPublicPlaceRow,
  mapPublicPriceEntryRow,
  mapPublicReviewRow,
  toIndonesianError,
  type RawMenuItemRow,
  type RawPlaceRow,
  type RawPriceEntryRow,
  type RawPublicCrowdReportRow,
  type RawPublicMenuItemRow,
  type RawPublicPlaceRow,
  type RawPublicPriceEntryRow,
  type RawPublicReviewRow,
  type SupabaseClientProvider,
} from "./mappers";

interface RawSuggestPlaceResult {
  place: RawPlaceRow;
  menu_item: RawMenuItemRow;
  price_entry: RawPriceEntryRow;
}

export function createSupabasePlaceRepository(
  getClient: SupabaseClientProvider = getSupabaseClient,
): PlaceRepository {
  return {
    async listPlaces(filters = {}) {
      const client = getClient();
      const rows = await loadPublicProjectionRows(client);
      return listPublicPlacesFromRows(rows, filters, new Date());
    },

    async getPlaceDetail(id, userCoords) {
      const client = getClient();
      const { data: placeData, error: placeError } = await client
        .from(PUBLIC_VIEWS.places)
        .select(PUBLIC_VIEW_COLUMNS.places)
        .eq("id", id)
        .maybeSingle();

      if (placeError) {
        if ((placeError as { code?: string }).code === "22P02") {
          return null;
        }
        throw toIndonesianError(
          placeError,
          "Gagal memuat detail tempat makan.",
        );
      }

      if (!placeData) {
        return null;
      }

      const [menuItems, priceEntries, reviews, crowdReports] =
        await Promise.all([
          fetchAllViewRows<RawPublicMenuItemRow>(
            () =>
              client
                .from(PUBLIC_VIEWS.menuItems)
                .select(PUBLIC_VIEW_COLUMNS.menuItems)
                .eq("place_id", id),
            "Gagal memuat daftar menu.",
          ),
          fetchAllViewRows<RawPublicPriceEntryRow>(
            () =>
              client
                .from(PUBLIC_VIEWS.priceEntries)
                .select(PUBLIC_VIEW_COLUMNS.priceEntries)
                .eq("place_id", id),
            "Gagal memuat data harga.",
          ),
          fetchAllViewRows<RawPublicReviewRow>(
            () =>
              client
                .from(PUBLIC_VIEWS.reviews)
                .select(PUBLIC_VIEW_COLUMNS.reviews)
                .eq("place_id", id),
            "Gagal memuat ulasan.",
          ),
          fetchAllViewRows<RawPublicCrowdReportRow>(
            () =>
              client
                .from(PUBLIC_VIEWS.crowdReports)
                .select(PUBLIC_VIEW_COLUMNS.crowdReports)
                .eq("place_id", id),
            "Gagal memuat laporan keramaian.",
          ),
        ]);

      return buildPublicPlaceDetailFromRows(
        {
          places: [mapPublicPlaceRow(placeData as RawPublicPlaceRow)],
          menuItems: menuItems.map(mapPublicMenuItemRow),
          priceEntries: priceEntries.map(mapPublicPriceEntryRow),
          reviews: reviews.map(mapPublicReviewRow),
          crowdReports: crowdReports.map(mapPublicCrowdReportRow),
        },
        id,
        userCoords,
        new Date(),
      );
    },

    async suggestPlace(input): Promise<SuggestPlaceResult> {
      const client = getClient();
      const { data, error } = await client.rpc("rpc_suggest_place", {
        p_name: input.name,
        p_category: input.category,
        p_zone: input.zone,
        p_address: input.address,
        p_lat: input.lat,
        p_lng: input.lng,
        p_opening_hours: input.openingHours,
        p_initial_menu_name: input.initialMenuName,
        p_initial_menu_category: input.initialMenuCategory,
        p_initial_price: input.initialPrice,
      });

      if (error) {
        throw toIndonesianError(error, "Gagal mengirim usulan tempat makan.");
      }

      const raw = data as RawSuggestPlaceResult | null;
      if (!raw || !raw.place || !raw.menu_item || !raw.price_entry) {
        throw new Error("Respons usulan tempat makan tidak lengkap.");
      }

      return {
        place: mapPlaceRow(raw.place),
        menuItem: mapMenuItemRow(raw.menu_item),
        priceEntry: mapPriceEntryRow(raw.price_entry),
      };
    },
  };
}
