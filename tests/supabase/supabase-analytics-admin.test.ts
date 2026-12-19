import { afterEach, describe, expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminRepository } from "@/lib/repositories/supabase/admin";
import { createSupabaseAnalyticsRepository } from "@/lib/repositories/supabase/analytics";
import { createSupabaseRepositories } from "@/lib/repositories/supabase";

interface FakeQueryResult {
  data: unknown;
  error: unknown;
}

interface QueryLogEntry {
  table: string;
  selectColumns?: string;
  orderCalls: Array<[string, { ascending?: boolean } | undefined]>;
  rangeCalls: Array<[number, number]>;
}

function createPublicReadClient(
  tableData: Record<string, unknown[]>,
  log: QueryLogEntry[],
): SupabaseClient {
  return {
    from: vi.fn((table: string) => {
      const entry: QueryLogEntry = {
        table,
        orderCalls: [],
        rangeCalls: [],
      };
      log.push(entry);

      const builder = {
        select(columns: string) {
          entry.selectColumns = columns;
          return builder;
        },
        eq() {
          return builder;
        },
        gte() {
          return builder;
        },
        order(column: string, options?: { ascending?: boolean }) {
          entry.orderCalls.push([column, options]);
          return builder;
        },
        range(from: number, to: number) {
          entry.rangeCalls.push([from, to]);
          return builder;
        },
        then<TResult1 = FakeQueryResult, TResult2 = never>(
          onfulfilled?: ((value: FakeQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          const rows = tableData[table] ?? [];
          const result: FakeQueryResult =
            entry.rangeCalls.length > 0
              ? {
                  data: rows.slice(
                    entry.rangeCalls[entry.rangeCalls.length - 1][0],
                    entry.rangeCalls[entry.rangeCalls.length - 1][1] + 1,
                  ),
                  error: null,
                }
              : { data: rows, error: null };
          return Promise.resolve(result).then(onfulfilled, onrejected);
        },
      };
      return builder;
    }),
  } as unknown as SupabaseClient;
}

const RAW_PLACE_PENDING = {
  id: "place-pending-1",
  name: "Warung Usulan Mahasiswa",
  category: "Warteg",
  zone: "Banjarsari",
  address: "Jl. Banjarsari No. 12",
  lat: -7.051,
  lng: 110.439,
  opening_hours: "08:00 - 21:00",
  status: "pending",
  is_seed: false,
  created_by: "user-1",
  created_at: "2026-12-10T03:00:00.000Z",
};

const RAW_PLACE_ACTIVE = {
  ...RAW_PLACE_PENDING,
  id: "place-active-1",
  name: "Warteg Mba Yanti",
  status: "active",
  is_seed: true,
};

const RAW_MENU = {
  id: "menu-1",
  place_id: "place-active-1",
  name: "Nasi Ayam Bali",
  category: "main",
  status: "active",
  merged_into_id: null,
  is_seed: true,
  created_by: "user-1",
  created_at: "2026-12-01T00:00:00.000Z",
};

const RAW_PRICE_FLAGGED = {
  id: "price-flag-1",
  menu_item_id: "menu-1",
  place_id: "place-active-1",
  user_id: "user-2",
  price: 45000,
  status: "flagged",
  flag_reason: "Harga menyimpang lebih dari 50% dari median riwayat harga aktif terbaru.",
  is_seed: false,
  created_at: "2026-12-12T04:00:00.000Z",
};

const RAW_REPORT = {
  id: "report-1",
  target_type: "price_entry",
  target_id: "price-flag-1",
  reporter_id: "user-3",
  reason: "Harga tidak sesuai di lokasi",
  status: "open",
  resolved_by: null,
  created_at: "2026-12-12T05:00:00.000Z",
};

const RAW_REVIEW = {
  id: "rev-1",
  place_id: "place-active-1",
  user_id: "user-2",
  portion_rating: 5,
  taste_rating: 4,
  cleanliness_rating: 4,
  comment: null,
  tags: ["porsi-kenyang", "hemat"],
  status: "active",
  is_seed: false,
  created_at: "2026-12-10T01:00:00.000Z",
  updated_at: "2026-12-11T02:00:00.000Z",
};

const RAW_USER = {
  id: "user-2",
  email: "mahasiswa@undip.ac.id",
  role: "user",
  is_banned: false,
  created_at: "2026-12-02T00:00:00.000Z",
};

describe("Supabase analytics adapter", () => {
  test("never calls getClient eagerly during factory creation", () => {
    const getClient = vi.fn(() => {
      throw new Error("Should not call getClient eagerly");
    });

    createSupabaseAnalyticsRepository(getClient);
    expect(getClient).not.toHaveBeenCalled();
  });

  test("queries ONLY public_*_view tables and computes zone stats, heatmap, trends, and budget recommendations", async () => {
    const log: QueryLogEntry[] = [];
    const now = new Date();
    const middayUtcMs = (daysAgo: number) =>
      new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate() - daysAgo,
          5,
          0,
          0,
        ),
      ).toISOString();
    // 05:00 UTC is 12:00 WIB, guaranteed inside buildPlaceHeatmap's 06:00-23:00 WIB window.
    const recent14d = middayUtcMs(14);
    const recent7d = middayUtcMs(7);
    const recent2d = middayUtcMs(2);

    const client = createPublicReadClient(
      {
        public_places_view: [
          {
            id: "p1",
            name: "Warteg Hemat",
            category: "Warteg",
            zone: "Banjarsari",
            address: "Jl. Banjarsari 1",
            lat: -7.051,
            lng: 110.439,
            opening_hours: "07:00 - 21:00",
            status: "active",
            created_at: "2026-11-01T00:00:00.000Z",
          },
          {
            id: "p2",
            name: "Penyetan Gondang",
            category: "Ayam/Penyetan",
            zone: "Gondang",
            address: "Jl. Gondang 2",
            lat: -7.055,
            lng: 110.442,
            opening_hours: "10:00 - 22:00",
            status: "active",
            created_at: "2026-11-01T00:00:00.000Z",
          },
        ],
        public_menu_items_view: [
          {
            id: "m1",
            place_id: "p1",
            name: "Nasi Telur",
            category: "main",
            status: "active",
            created_at: "2026-11-01T00:00:00.000Z",
          },
          {
            id: "m2",
            place_id: "p2",
            name: "Paket Ayam Geprek",
            category: "package",
            status: "active",
            created_at: "2026-11-01T00:00:00.000Z",
          },
        ],
        public_price_entries_view: [
          { id: "pe1", menu_item_id: "m1", place_id: "p1", price: 10000, created_at: recent14d },
          { id: "pe2", menu_item_id: "m1", place_id: "p1", price: 12000, created_at: recent7d },
          { id: "pe3", menu_item_id: "m2", place_id: "p2", price: 20000, created_at: recent2d },
        ],
        public_reviews_view: [
          {
            id: "r1",
            place_id: "p1",
            author_label: "Mahasiswa Undip",
            portion_rating: 5,
            taste_rating: 4,
            cleanliness_rating: 4,
            comment: "Mantap",
            tags: ["hemat"],
            created_at: recent7d,
            updated_at: recent7d,
            is_own: null,
          },
          {
            id: "r1b",
            place_id: "p1",
            author_label: "Mahasiswa Undip",
            portion_rating: 4,
            taste_rating: 5,
            cleanliness_rating: 4,
            comment: "Porsi pas",
            tags: ["porsi-kenyang"],
            created_at: recent7d,
            updated_at: recent7d,
            is_own: null,
          },
          {
            id: "r1c",
            place_id: "p1",
            author_label: "Mahasiswa Undip",
            portion_rating: 5,
            taste_rating: 4,
            cleanliness_rating: 5,
            comment: "Bersih",
            tags: [],
            created_at: recent2d,
            updated_at: recent2d,
            is_own: null,
          },
          {
            id: "r2",
            place_id: "p2",
            author_label: "Mahasiswa Undip",
            portion_rating: 3,
            taste_rating: 4,
            cleanliness_rating: 4,
            comment: null,
            tags: [],
            created_at: recent2d,
            updated_at: recent2d,
            is_own: null,
          },
        ],
        public_crowd_reports_view: [
          { id: "cr1", place_id: "p1", level: 1, reported_at: recent2d },
          { id: "cr2", place_id: "p2", level: 3, reported_at: recent2d },
        ],
      },
      log,
    );

    const analyticsRepo = createSupabaseAnalyticsRepository(() => client);

    const stats = await analyticsRepo.getAreaPriceStats({ range: "30d" });
    expect(stats).toHaveLength(8);
    const banjarsari = stats.find((s) => s.zone === "Banjarsari");
    expect(banjarsari).toEqual({
      zone: "Banjarsari",
      avgPrice: 12000,
      minPrice: 12000,
      maxPrice: 12000,
      placeCount: 1,
      sampleCount: 1,
    });
    const gondang = stats.find((s) => s.zone === "Gondang");
    expect(gondang).toEqual({
      zone: "Gondang",
      avgPrice: 20000,
      minPrice: 20000,
      maxPrice: 20000,
      placeCount: 1,
      sampleCount: 1,
    });

    const heatmap = await analyticsRepo.getGlobalHeatmap({ range: "30d", zone: "Banjarsari" });
    expect(heatmap.cells.some((cell) => cell.sampleCount === 1 && cell.avgLevel === 1)).toBe(true);
    expect(heatmap.quietestHours.length).toBeGreaterThan(0);

    const trends = await analyticsRepo.getPriceTrends("30d");
    expect(trends.points.length).toBeGreaterThanOrEqual(2);
    expect(trends.topRisers).toEqual([
      {
        placeId: "p1",
        placeName: "Warteg Hemat",
        zone: "Banjarsari",
        menuItemId: "m1",
        menuName: "Nasi Telur",
        previousPrice: 10000,
        latestPrice: 12000,
        changeAmount: 2000,
        changePercent: 20,
      },
    ]);

    const recommendations = await analyticsRepo.getBestUnderBudget(15000);
    expect(recommendations).toHaveLength(1);
    expect(recommendations[0].placeId).toBe("p1");
    expect(recommendations[0].price).toBe(12000);
    expect(recommendations[0].reviewCount).toBe(3);
    expect(recommendations[0].vfmScore).not.toBeNull();

    const queriedTables = new Set(log.map((item) => item.table));
    for (const rawTable of ["places", "menu_items", "price_entries", "reviews", "crowd_reports", "profiles", "moderation_reports"]) {
      expect(queriedTables.has(rawTable)).toBe(false);
    }
    expect(queriedTables).toEqual(
      new Set([
        "public_places_view",
        "public_menu_items_view",
        "public_price_entries_view",
        "public_reviews_view",
        "public_crowd_reports_view",
      ]),
    );
  });
});

describe("Supabase admin adapter", () => {
  test("never calls getClient eagerly during factory creation", () => {
    const getClient = vi.fn(() => {
      throw new Error("Should not call getClient eagerly");
    });

    createSupabaseAdminRepository(getClient);
    expect(getClient).not.toHaveBeenCalled();
  });

  test("calls all 9 rpc_admin_* functions with exact p_* params and maps snake_case payloads to camelCase", async () => {
    const rpcMock = vi.fn(async (fnName: string) => {
      switch (fnName) {
        case "rpc_admin_get_queue":
          return {
            data: {
              pending_places: [RAW_PLACE_PENDING],
              active_places: [RAW_PLACE_ACTIVE],
              flagged_prices: [
                {
                  entry: RAW_PRICE_FLAGGED,
                  place_name: "Warteg Mba Yanti",
                  menu_name: "Nasi Ayam Bali",
                  user_email: "mahasiswa@undip.ac.id",
                },
              ],
              open_reports: [
                {
                  report: RAW_REPORT,
                  target_label: "Nasi Ayam Bali (Rp 45000)",
                  target_status: "flagged",
                  reporter_email: "pelapor@undip.ac.id",
                },
              ],
              active_reviews: [
                {
                  review: RAW_REVIEW,
                  place_name: "Warteg Mba Yanti",
                  user_email: "mahasiswa@undip.ac.id",
                },
              ],
              active_menus: [
                {
                  menu: RAW_MENU,
                  place_name: "Warteg Mba Yanti",
                  price_count: 3,
                  latest_price: 12000,
                },
              ],
              users: [RAW_USER],
            },
            error: null,
          };
        case "rpc_admin_resolve_place":
          return {
            data: { ...RAW_PLACE_PENDING, status: "active", opening_hours: "09:00 - 20:00" },
            error: null,
          };
        case "rpc_admin_update_active_place":
          return {
            data: { ...RAW_PLACE_ACTIVE, status: "closed", opening_hours: "Tutup sementara" },
            error: null,
          };
        case "rpc_admin_resolve_price_flag":
          return {
            data: { ...RAW_PRICE_FLAGGED, status: "active", flag_reason: null },
            error: null,
          };
        case "rpc_admin_resolve_review":
          return {
            data: { ...RAW_REVIEW, status: "rejected" },
            error: null,
          };
        case "rpc_admin_merge_menu_item":
          return {
            data: { ...RAW_MENU, id: "menu-target" },
            error: null,
          };
        case "rpc_admin_hide_menu_item":
          return {
            data: { ...RAW_MENU, status: "rejected" },
            error: null,
          };
        case "rpc_admin_set_user_ban":
          return {
            data: { ...RAW_USER, is_banned: true },
            error: null,
          };
        case "rpc_admin_get_trial_metrics":
          return {
            data: {
              active_places: 32,
              non_seed_price_entries: 12,
              non_seed_reviews: 4,
              non_seed_active_users: 3,
            },
            error: null,
          };
        default:
          throw new Error(`Unexpected RPC: ${fnName}`);
      }
    });

    const client = { rpc: rpcMock } as unknown as SupabaseClient;
    const adminRepo = createSupabaseAdminRepository(() => client);

    const queue = await adminRepo.getModerationQueue();
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_get_queue");
    expect(queue.pendingPlaces[0]).toEqual({
      id: "place-pending-1",
      name: "Warung Usulan Mahasiswa",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 12",
      lat: -7.051,
      lng: 110.439,
      openingHours: "08:00 - 21:00",
      status: "pending",
      isSeed: false,
      createdBy: "user-1",
      createdAt: "2026-12-10T03:00:00.000Z",
    });
    expect(queue.activePlaces[0].id).toBe("place-active-1");
    expect(queue.flaggedPrices[0]).toEqual({
      entry: {
        id: "price-flag-1",
        menuItemId: "menu-1",
        placeId: "place-active-1",
        userId: "user-2",
        price: 45000,
        status: "flagged",
        flagReason: "Harga menyimpang lebih dari 50% dari median riwayat harga aktif terbaru.",
        isSeed: false,
        createdAt: "2026-12-12T04:00:00.000Z",
      },
      placeName: "Warteg Mba Yanti",
      menuName: "Nasi Ayam Bali",
      userEmail: "mahasiswa@undip.ac.id",
    });
    expect(queue.openReports[0]).toEqual({
      report: {
        id: "report-1",
        targetType: "price_entry",
        targetId: "price-flag-1",
        reporterId: "user-3",
        reason: "Harga tidak sesuai di lokasi",
        status: "open",
        resolvedBy: undefined,
        createdAt: "2026-12-12T05:00:00.000Z",
      },
      targetLabel: "Nasi Ayam Bali (Rp 45000)",
      targetStatus: "flagged",
      reporterEmail: "pelapor@undip.ac.id",
    });
    expect(queue.activeReviews[0]).toEqual({
      review: {
        id: "rev-1",
        placeId: "place-active-1",
        userId: "user-2",
        portionRating: 5,
        tasteRating: 4,
        cleanlinessRating: 4,
        comment: undefined,
        tags: ["porsi-kenyang", "hemat"],
        status: "active",
        isSeed: false,
        createdAt: "2026-12-10T01:00:00.000Z",
        updatedAt: "2026-12-11T02:00:00.000Z",
      },
      placeName: "Warteg Mba Yanti",
      userEmail: "mahasiswa@undip.ac.id",
    });
    expect(queue.activeMenus[0]).toEqual({
      menu: {
        id: "menu-1",
        placeId: "place-active-1",
        name: "Nasi Ayam Bali",
        category: "main",
        status: "active",
        mergedIntoId: null,
        isSeed: true,
        createdBy: "user-1",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      placeName: "Warteg Mba Yanti",
      priceCount: 3,
      latestPrice: 12000,
    });
    expect(queue.users).toEqual([
      {
        id: "user-2",
        email: "mahasiswa@undip.ac.id",
        role: "user",
        isBanned: false,
        createdAt: "2026-12-02T00:00:00.000Z",
      },
    ]);

    const resolvedPlace = await adminRepo.resolvePlace("place-pending-1", "active", {
      openingHours: "09:00 - 20:00",
      zone: "Banjarsari",
      address: undefined,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_resolve_place", {
      p_place_id: "place-pending-1",
      p_decision: "active",
      p_patch: {
        opening_hours: "09:00 - 20:00",
        zone: "Banjarsari",
      },
    });
    expect(resolvedPlace.status).toBe("active");
    expect(resolvedPlace.openingHours).toBe("09:00 - 20:00");

    const updatedPlace = await adminRepo.updateActivePlace("place-active-1", {
      openingHours: "Tutup sementara",
      status: "closed",
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_update_active_place", {
      p_place_id: "place-active-1",
      p_patch: {
        opening_hours: "Tutup sementara",
        status: "closed",
      },
    });
    expect(updatedPlace.status).toBe("closed");
    expect(updatedPlace.openingHours).toBe("Tutup sementara");

    const resolvedPrice = await adminRepo.resolvePriceFlag("price-flag-1", "active");
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_resolve_price_flag", {
      p_price_id: "price-flag-1",
      p_decision: "active",
    });
    expect(resolvedPrice.status).toBe("active");
    expect(resolvedPrice.flagReason).toBeUndefined();

    const resolvedReview = await adminRepo.resolveReview("rev-1", "rejected");
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_resolve_review", {
      p_review_id: "rev-1",
      p_decision: "rejected",
    });
    expect(resolvedReview.status).toBe("rejected");

    const mergedMenu = await adminRepo.mergeMenuItem("menu-source", "menu-target");
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_merge_menu_item", {
      p_source_id: "menu-source",
      p_target_id: "menu-target",
    });
    expect(mergedMenu.id).toBe("menu-target");

    const hiddenMenu = await adminRepo.hideMenuItem("menu-1", "Duplikat spam");
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_hide_menu_item", {
      p_menu_id: "menu-1",
      p_reason: "Duplikat spam",
    });
    expect(hiddenMenu.status).toBe("rejected");

    await adminRepo.hideMenuItem("menu-1");
    expect(rpcMock).toHaveBeenLastCalledWith("rpc_admin_hide_menu_item", {
      p_menu_id: "menu-1",
      p_reason: null,
    });

    const bannedUser = await adminRepo.setUserBan("user-2", true, true);
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_set_user_ban", {
      p_user_id: "user-2",
      p_banned: true,
      p_hide_existing: true,
    });
    expect(bannedUser.isBanned).toBe(true);
    expect(bannedUser.email).toBe("mahasiswa@undip.ac.id");

    const metrics = await adminRepo.getTrialMetrics();
    expect(rpcMock).toHaveBeenCalledWith("rpc_admin_get_trial_metrics");
    expect(metrics).toEqual({
      activePlaces: 32,
      nonSeedPriceEntries: 12,
      nonSeedReviews: 4,
      nonSeedActiveUsers: 3,
    });
  });

  test("maps 42501 and P0001 admin RPC errors cleanly into Indonesian without em-dashes", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: "42501",
          message: "Akses khusus admin. Masuk dengan akun admin terlebih dahulu.",
        },
      })
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: "42501",
          message: "permission denied for function rpc_admin_get_queue",
        },
      })
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: "P0001",
          message: "Menu sumber harus berstatus aktif.",
        },
      });

    const client = { rpc: rpcMock } as unknown as SupabaseClient;
    const adminRepo = createSupabaseAdminRepository(() => client);

    await expect(adminRepo.getTrialMetrics()).rejects.toThrow(
      "Akses khusus admin. Masuk dengan akun admin terlebih dahulu.",
    );
    await expect(adminRepo.getModerationQueue()).rejects.toThrow(
      "Akses ditolak. Pastikan Anda sudah masuk dengan akun yang sesuai.",
    );
    await expect(adminRepo.mergeMenuItem("m1", "m2")).rejects.toThrow(
      "Menu sumber harus berstatus aktif.",
    );
  });
});

describe("Supabase repository bundle & backend factory switch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  test("createSupabaseRepositories is lazy and resetMockDatabase throws explicit Indonesian error", async () => {
    const getClient = vi.fn(() => {
      throw new Error("Should not call getClient during bundle creation or resetMockDatabase");
    });

    const bundle = createSupabaseRepositories(getClient);
    expect(getClient).not.toHaveBeenCalled();

    let caughtError: Error | null = null;
    try {
      await bundle.resetMockDatabase();
    } catch (err) {
      caughtError = err as Error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(caughtError?.message).toBe(
      "Reset data simulasi tidak tersedia pada mode Supabase.",
    );
    expect(caughtError?.message).not.toContain("\u2014");
    expect(getClient).not.toHaveBeenCalled();
  });

  test("repositories barrel defaults to mock when Supabase env vars are absent", async () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.resetModules();

    const { repositories } = await import("@/lib/repositories");
    const stats = await repositories.analytics.getAreaPriceStats();
    expect(stats).toHaveLength(8);
    await expect(repositories.resetMockDatabase()).resolves.toBeUndefined();
  });

  test("repositories barrel switches lazily to Supabase when NEXT_PUBLIC_DATA_BACKEND=supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "supabase");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-123");
    vi.resetModules();

    const { repositories } = await import("@/lib/repositories");
    await expect(repositories.resetMockDatabase()).rejects.toThrow(
      "Reset data simulasi tidak tersedia pada mode Supabase.",
    );
  });

  test("repositories barrel does not crash on import when NEXT_PUBLIC_DATA_BACKEND=supabase lacks URL/key", async () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "supabase");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.resetModules();

    const mod = await import("@/lib/repositories");
    expect(mod.repositories).toBeDefined();
    await expect(mod.repositories.analytics.getAreaPriceStats()).rejects.toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_ANON_KEY/,
    );
  });
});
