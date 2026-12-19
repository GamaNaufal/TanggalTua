import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CrowdLabel,
  CrowdLevel,
  CrowdSource,
  CrowdSummary,
  EntryStatus,
  MenuCategory,
  MenuItem,
  MenuStatus,
  ModerationReport,
  Place,
  PlaceCategory,
  PlaceStatus,
  PriceEntry,
  Profile,
  ReportTargetType,
  TembalangZone,
} from "@/lib/domain/types";
import type { MyContributions } from "@/lib/repositories/interfaces";
import type {
  PublicCrowdReportRow,
  PublicMenuItemRow,
  PublicPlaceRow,
  PublicPriceEntryRow,
  PublicProjectionRows,
  PublicReviewRow,
} from "@/lib/repositories/shared/projections";

export type SupabaseClientProvider = () => SupabaseClient;

export const PUBLIC_VIEWS = {
  places: "public_places_view",
  menuItems: "public_menu_items_view",
  priceEntries: "public_price_entries_view",
  reviews: "public_reviews_view",
  crowdReports: "public_crowd_reports_view",
} as const;

export const PUBLIC_VIEW_COLUMNS = {
  places:
    "id, name, category, zone, address, lat, lng, opening_hours, status, created_at",
  menuItems: "id, place_id, name, category, status, created_at",
  priceEntries: "id, menu_item_id, place_id, price, created_at",
  reviews:
    "id, place_id, author_label, portion_rating, taste_rating, cleanliness_rating, comment, tags, created_at, updated_at, is_own",
  crowdReports: "id, place_id, level, reported_at",
} as const;

const POSTGREST_PAGE_SIZE = 1000;

interface ErrorLike {
  code?: string;
  message?: string;
  name?: string;
  status?: number;
}

interface QueryResult<T> {
  data: T[] | null;
  error: unknown;
}

interface Queryable<T> extends PromiseLike<QueryResult<T>> {
  order?: (
    column: string,
    options?: { ascending?: boolean },
  ) => Queryable<T>;
  range?: (from: number, to: number) => PromiseLike<QueryResult<T>>;
}

export interface RawPublicPlaceRow {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  opening_hours: string;
  status: PlaceStatus;
  created_at: string;
}

export interface RawPublicMenuItemRow {
  id: string;
  place_id: string;
  name: string;
  category: MenuCategory;
  status: MenuStatus;
  created_at: string;
}

export interface RawPublicPriceEntryRow {
  id: string;
  menu_item_id: string;
  place_id: string;
  price: number;
  created_at: string;
}

export interface RawPublicReviewRow {
  id: string;
  place_id: string;
  author_label?: string;
  portion_rating: number;
  taste_rating: number;
  cleanliness_rating: number;
  comment: string | null;
  tags: string[] | null;
  created_at: string;
  updated_at: string;
  is_own: boolean | null;
}

export interface RawPublicCrowdReportRow {
  id: string;
  place_id: string;
  level: number;
  reported_at: string;
}

export interface RawProfileRow {
  id: string;
  role: string;
  is_banned: boolean;
  created_at: string;
}

export interface RawPlaceRow extends RawPublicPlaceRow {
  is_seed: boolean;
  created_by: string | null;
}

export interface RawMenuItemRow extends RawPublicMenuItemRow {
  merged_into_id: string | null;
  is_seed: boolean;
  created_by: string | null;
}

export interface RawPriceEntryRow {
  id: string;
  menu_item_id: string;
  place_id: string;
  user_id: string;
  price: number;
  status: EntryStatus;
  flag_reason: string | null;
  is_seed: boolean;
  created_at: string;
}

export interface RawModerationReportRow {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reporter_id: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  resolved_by: string | null;
  created_at: string;
}

export interface RawCrowdSummaryRow {
  level: CrowdLabel;
  source: CrowdSource;
  last_reported_at: string | null;
  sample_count: number;
}

export interface RawMyContributionsRow {
  prices?: Array<{
    id: string;
    place_id: string;
    place_name: string;
    menu_item_id: string;
    menu_name: string;
    price: number;
    status: EntryStatus;
    flag_reason: string | null;
    created_at: string;
  }>;
  reviews?: Array<{
    id: string;
    place_id: string;
    place_name: string;
    portion_rating: number;
    taste_rating: number;
    cleanliness_rating: number;
    comment: string | null;
    tags: string[] | null;
    status: EntryStatus;
    created_at: string;
    updated_at: string;
  }>;
  suggested_places?: Array<{
    id: string;
    name: string;
    category: PlaceCategory;
    zone: TembalangZone;
    status: PlaceStatus;
    created_at: string;
  }>;
}

export function isAuthSessionMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const err = error as ErrorLike;
  if (err.name === "AuthSessionMissingError") {
    return true;
  }
  return (
    typeof err.message === "string" &&
    err.message.toLowerCase().includes("auth session missing")
  );
}

export function toIndonesianError(error: unknown, fallback: string): Error {
  if (!error || typeof error !== "object") {
    return new Error(fallback);
  }

  const err = error as ErrorLike;
  const rawMessage = typeof err.message === "string" ? err.message.trim() : "";
  const lower = rawMessage.toLowerCase();
  const isEnglishRls =
    lower.includes("permission denied") ||
    lower.includes("row-level security");

  if (err.code === "42501") {
    if (rawMessage && !isEnglishRls) {
      return new Error(rawMessage);
    }
    return new Error(
      "Akses ditolak. Pastikan Anda sudah masuk dengan akun yang sesuai.",
    );
  }

  if (err.code === "23505") {
    return new Error(
      "Data yang sama sudah tercatat sebelumnya. Silakan periksa kembali.",
    );
  }

  if (err.code === "23503") {
    return new Error(
      "Data referensi tidak ditemukan atau sudah tidak tersedia.",
    );
  }

  if (err.code === "22P02") {
    return new Error("Format data atau ID yang dikirim tidak valid.");
  }

  if (
    err.code === "22023" ||
    err.code === "P0001" ||
    err.code === "23514"
  ) {
    return new Error(rawMessage || fallback);
  }

  if (isEnglishRls) {
    return new Error(
      "Akses ditolak. Pastikan Anda sudah masuk dengan akun yang sesuai.",
    );
  }

  if (lower.includes("invalid login credentials")) {
    return new Error("Email atau kata sandi tidak sesuai.");
  }

  if (lower.includes("email not confirmed")) {
    return new Error(
      'Email akun belum dikonfirmasi. Nonaktifkan opsi "Confirm email" di pengaturan Supabase Auth.',
    );
  }

  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered")
  ) {
    return new Error(
      "Email sudah terdaftar. Silakan masuk dengan akun tersebut.",
    );
  }

  if (lower.includes("password should be at least")) {
    return new Error("Kata sandi minimal 6 karakter.");
  }

  if (lower.includes("captcha")) {
    return new Error(
      "Verifikasi keamanan (captcha) gagal atau kedaluwarsa. Silakan coba lagi.",
    );
  }

  if (
    err.status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return new Error(
      "Terlalu banyak percobaan dalam waktu singkat. Coba lagi beberapa saat lagi.",
    );
  }

  if (
    lower.includes("unable to validate email") ||
    lower.includes("invalid format")
  ) {
    return new Error("Format email tidak valid.");
  }

  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return new Error(
      "Gagal terhubung ke server Supabase. Periksa koneksi internet Anda lalu coba lagi.",
    );
  }

  return new Error(rawMessage || fallback);
}

/**
 * Fetches all rows from a PostgREST view query, paging in 1000-row batches with
 * deterministic `id` ordering when the query builder supports `.range()`.
 */
export async function fetchAllViewRows<T>(
  buildQuery: () => unknown,
  errorFallback: string,
): Promise<T[]> {
  const results: T[] = [];

  for (let offset = 0; ; offset += POSTGREST_PAGE_SIZE) {
    let query = buildQuery() as Queryable<T>;
    const supportsPagination = typeof query.range === "function";

    if (supportsPagination && typeof query.order === "function") {
      query = query.order("id", { ascending: true });
    }

    const response = supportsPagination
      ? await query.range!(offset, offset + POSTGREST_PAGE_SIZE - 1)
      : await query;

    if (response.error) {
      throw toIndonesianError(response.error, errorFallback);
    }

    const page = response.data ?? [];
    results.push(...page);

    if (!supportsPagination || page.length < POSTGREST_PAGE_SIZE) {
      break;
    }
  }

  return results;
}

export function mapPublicPlaceRow(row: RawPublicPlaceRow): PublicPlaceRow {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    zone: row.zone,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    openingHours: row.opening_hours,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapPublicMenuItemRow(
  row: RawPublicMenuItemRow,
): PublicMenuItemRow {
  return {
    id: row.id,
    placeId: row.place_id,
    name: row.name,
    category: row.category,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapPublicPriceEntryRow(
  row: RawPublicPriceEntryRow,
): PublicPriceEntryRow {
  return {
    id: row.id,
    menuItemId: row.menu_item_id,
    placeId: row.place_id,
    price: row.price,
    createdAt: row.created_at,
  };
}

export function mapPublicReviewRow(row: RawPublicReviewRow): PublicReviewRow {
  return {
    id: row.id,
    placeId: row.place_id,
    authorLabel: row.author_label ?? "Mahasiswa Undip",
    portionRating: row.portion_rating,
    tasteRating: row.taste_rating,
    cleanlinessRating: row.cleanliness_rating,
    comment: row.comment,
    tags: Array.isArray(row.tags) ? [...row.tags] : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // public_reviews_view yields SQL NULL for anon callers; normalize strictly to boolean.
    isOwn: row.is_own === true,
  };
}

export function mapPublicCrowdReportRow(
  row: RawPublicCrowdReportRow,
): PublicCrowdReportRow {
  return {
    id: row.id,
    placeId: row.place_id,
    level: row.level as CrowdLevel,
    reportedAt: row.reported_at,
  };
}

export async function loadPublicProjectionRows(
  client: SupabaseClient,
): Promise<PublicProjectionRows> {
  const [places, menuItems, priceEntries, reviews, crowdReports] =
    await Promise.all([
      fetchAllViewRows<RawPublicPlaceRow>(
        () =>
          client.from(PUBLIC_VIEWS.places).select(PUBLIC_VIEW_COLUMNS.places),
        "Gagal memuat daftar tempat makan.",
      ),
      fetchAllViewRows<RawPublicMenuItemRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.menuItems)
            .select(PUBLIC_VIEW_COLUMNS.menuItems),
        "Gagal memuat daftar menu.",
      ),
      fetchAllViewRows<RawPublicPriceEntryRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.priceEntries)
            .select(PUBLIC_VIEW_COLUMNS.priceEntries),
        "Gagal memuat data harga.",
      ),
      fetchAllViewRows<RawPublicReviewRow>(
        () =>
          client.from(PUBLIC_VIEWS.reviews).select(PUBLIC_VIEW_COLUMNS.reviews),
        "Gagal memuat ulasan.",
      ),
      fetchAllViewRows<RawPublicCrowdReportRow>(
        () =>
          client
            .from(PUBLIC_VIEWS.crowdReports)
            .select(PUBLIC_VIEW_COLUMNS.crowdReports),
        "Gagal memuat laporan keramaian.",
      ),
    ]);

  return {
    places: places.map(mapPublicPlaceRow),
    menuItems: menuItems.map(mapPublicMenuItemRow),
    priceEntries: priceEntries.map(mapPublicPriceEntryRow),
    reviews: reviews.map(mapPublicReviewRow),
    crowdReports: crowdReports.map(mapPublicCrowdReportRow),
  };
}

export function mapProfileRow(row: RawProfileRow, email: string): Profile {
  return {
    id: row.id,
    email,
    role: row.role === "admin" ? "admin" : "user",
    isBanned: row.is_banned === true,
    createdAt: row.created_at,
  };
}

export function mapPlaceRow(row: RawPlaceRow): Place {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    zone: row.zone,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    openingHours: row.opening_hours,
    status: row.status,
    isSeed: row.is_seed === true,
    createdBy: row.created_by ?? "",
    createdAt: row.created_at,
  };
}

export function mapMenuItemRow(row: RawMenuItemRow): MenuItem {
  return {
    id: row.id,
    placeId: row.place_id,
    name: row.name,
    category: row.category,
    status: row.status,
    mergedIntoId: row.merged_into_id ?? null,
    isSeed: row.is_seed === true,
    createdBy: row.created_by ?? "",
    createdAt: row.created_at,
  };
}

export function mapPriceEntryRow(row: RawPriceEntryRow): PriceEntry {
  return {
    id: row.id,
    menuItemId: row.menu_item_id,
    placeId: row.place_id,
    userId: row.user_id,
    price: row.price,
    status: row.status,
    flagReason: row.flag_reason ?? undefined,
    isSeed: row.is_seed === true,
    createdAt: row.created_at,
  };
}

export function mapModerationReportRow(
  row: RawModerationReportRow,
): ModerationReport {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reporterId: row.reporter_id,
    reason: row.reason,
    status: row.status,
    resolvedBy: row.resolved_by ?? undefined,
    createdAt: row.created_at,
  };
}

export function mapCrowdSummaryRow(row: RawCrowdSummaryRow): CrowdSummary {
  return {
    level: row.level,
    source: row.source,
    lastReportedAt: row.last_reported_at ?? undefined,
    sampleCount: row.sample_count,
  };
}

export function mapMyContributions(
  raw: RawMyContributionsRow | null,
): MyContributions {
  if (!raw) {
    return { prices: [], reviews: [], suggestedPlaces: [] };
  }

  return {
    prices: (raw.prices ?? []).map((pe) => ({
      id: pe.id,
      placeId: pe.place_id,
      placeName: pe.place_name,
      menuItemId: pe.menu_item_id,
      menuName: pe.menu_name,
      price: pe.price,
      status: pe.status,
      flagReason: pe.flag_reason ?? undefined,
      createdAt: pe.created_at,
    })),
    reviews: (raw.reviews ?? []).map((rev) => ({
      id: rev.id,
      placeId: rev.place_id,
      placeName: rev.place_name,
      portionRating: rev.portion_rating,
      tasteRating: rev.taste_rating,
      cleanlinessRating: rev.cleanliness_rating,
      comment: rev.comment ?? undefined,
      tags: Array.isArray(rev.tags) ? [...rev.tags] : [],
      status: rev.status,
      createdAt: rev.created_at,
      updatedAt: rev.updated_at,
    })),
    suggestedPlaces: (raw.suggested_places ?? []).map((place) => ({
      id: place.id,
      name: place.name,
      category: place.category,
      zone: place.zone,
      status: place.status,
      createdAt: place.created_at,
    })),
  };
}
