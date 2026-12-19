import { afterEach, describe, expect, test, vi } from "vitest";
import { TEMBALANG_ZONES, UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import {
  computeAreaPriceStatsFromRows,
  computeBestUnderBudgetFromRows,
  computeGlobalHeatmapFromRows,
  computePriceTrendsFromRows,
} from "@/lib/repositories/shared/analytics";
import {
  buildPublicMenus,
  buildPublicPlaceDetailFromRows,
  listPublicPlacesFromRows,
  toPublicReview,
  type PublicCrowdReportRow,
  type PublicMenuItemRow,
  type PublicPlaceRow,
  type PublicPriceEntryRow,
  type PublicProjectionRows,
  type PublicReviewRow,
} from "@/lib/repositories/shared/projections";

const createClientSpy = vi.fn();

vi.mock("@supabase/supabase-js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@supabase/supabase-js")>();
  return {
    ...actual,
    createClient: (...args: Parameters<typeof actual.createClient>) => {
      createClientSpy(...args);
      return actual.createClient(...args);
    },
  };
});

import {
  createSupabaseClientForConfig,
  getSupabaseClient,
} from "@/lib/supabase/client";

const ORIGINAL_ENV = {
  NEXT_PUBLIC_DATA_BACKEND: process.env.NEXT_PUBLIC_DATA_BACKEND,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
};

function restoreEnv(): void {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

function buildPublicFixtureRows(): PublicProjectionRows {
  const places: PublicPlaceRow[] = [
    {
      id: "p1",
      name: "Warteg Hemat",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 1",
      lat: UNDIP_GATE_COORDS.lat,
      lng: UNDIP_GATE_COORDS.lng,
      openingHours: "07:00 - 21:00",
      status: "active",
    },
    {
      id: "p2",
      name: "Burjo Tenang",
      category: "Warmindo/Burjo",
      zone: "Gondang",
      address: "Jl. Gondang No. 2",
      lat: UNDIP_GATE_COORDS.lat + 0.005,
      lng: UNDIP_GATE_COORDS.lng + 0.005,
      openingHours: "08:00 - 23:00",
      status: "active",
    },
    {
      id: "p3",
      name: "Warung Pending",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 3",
      lat: UNDIP_GATE_COORDS.lat,
      lng: UNDIP_GATE_COORDS.lng,
      openingHours: "08:00 - 20:00",
      status: "pending",
    },
  ];

  const menuItems: PublicMenuItemRow[] = [
    {
      id: "m1",
      placeId: "p1",
      name: "Nasi Rames",
      category: "main",
    },
    {
      id: "m2",
      placeId: "p1",
      name: "Es Teh",
      category: "drink",
      status: "active",
    },
    {
      id: "m3",
      placeId: "p1",
      name: "Menu Digabung",
      category: "main",
      status: "merged",
    },
    {
      id: "m4",
      placeId: "p2",
      name: "Nasi Telor",
      category: "main",
      status: "active",
    },
    {
      id: "m5",
      placeId: "p3",
      name: "Nasi Pending",
      category: "main",
      status: "active",
    },
  ];

  // Note: intentionally omits userId, createdBy, isSeed on all rows
  const priceEntries: PublicPriceEntryRow[] = [
    {
      id: "pe1",
      menuItemId: "m1",
      placeId: "p1",
      price: 10000,
      createdAt: "2026-12-01T02:00:00.000Z", // Mon 09:00 WIB
    },
    {
      id: "pe2",
      menuItemId: "m1",
      placeId: "p1",
      price: 12000,
      createdAt: "2026-12-06T17:30:00.000Z", // Mon 2026-12-07 00:30 WIB (next WIB week!)
    },
    {
      id: "pe3",
      menuItemId: "m1",
      placeId: "p1",
      price: 99000,
      status: "flagged",
      createdAt: "2026-12-08T02:00:00.000Z",
    },
    {
      id: "pe4",
      menuItemId: "m2",
      placeId: "p1",
      price: 3000,
      status: "active",
      createdAt: "2026-12-07T03:00:00.000Z",
    },
    {
      id: "pe5",
      menuItemId: "m3",
      placeId: "p1",
      price: 5000,
      status: "active",
      createdAt: "2026-12-07T03:00:00.000Z",
    },
    {
      id: "pe6",
      menuItemId: "m4",
      placeId: "p2",
      price: 9000,
      createdAt: "2026-12-07T04:00:00.000Z",
    },
    {
      id: "pe7",
      menuItemId: "m5",
      placeId: "p3",
      price: 7000,
      createdAt: "2026-12-07T04:00:00.000Z",
    },
  ];

  const reviews: PublicReviewRow[] = [
    {
      id: "r1",
      placeId: "p1",
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Mantap banget",
      tags: ["porsi jumbo"],
      createdAt: "2026-12-05T05:00:00.000Z",
      updatedAt: "2026-12-05T05:00:00.000Z",
      isOwn: true,
    },
    {
      id: "r2",
      placeId: "p1",
      portionRating: 4,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: null,
      tags: ["ramah"],
      createdAt: "2026-12-06T05:00:00.000Z",
      updatedAt: "2026-12-06T05:00:00.000Z",
      isOwn: null,
    },
    {
      id: "r3",
      placeId: "p1",
      portionRating: 5,
      tasteRating: 5,
      cleanlinessRating: 4,
      tags: [],
      createdAt: "2026-12-07T05:00:00.000Z",
      updatedAt: "2026-12-07T05:00:00.000Z",
    },
    {
      id: "r4",
      placeId: "p1",
      portionRating: 1,
      tasteRating: 1,
      cleanlinessRating: 1,
      tags: [],
      status: "rejected",
      createdAt: "2026-12-07T06:00:00.000Z",
      updatedAt: "2026-12-07T06:00:00.000Z",
    },
    {
      id: "r5",
      placeId: "p2",
      portionRating: 5,
      tasteRating: 5,
      cleanlinessRating: 5,
      tags: ["hemat"],
      createdAt: "2026-12-07T05:00:00.000Z",
      updatedAt: "2026-12-07T05:00:00.000Z",
      isOwn: false,
    },
  ];

  // Fixed reference "now": Mon 2026-12-07 12:00 WIB (05:00 UTC)
  const crowdReports: PublicCrowdReportRow[] = [
    // Live quiet report for p1 (30m before now)
    {
      id: "c1",
      placeId: "p1",
      level: 1,
      reportedAt: "2026-12-07T04:30:00.000Z",
    },
    // Historical quiet reports for p2 matching weekday 12:00 WIB
    {
      id: "c2",
      placeId: "p2",
      level: 1,
      reportedAt: "2026-12-01T05:10:00.000Z",
    },
    {
      id: "c3",
      placeId: "p2",
      level: 1,
      reportedAt: "2026-12-02T05:20:00.000Z",
    },
    // Report for pending place p3 (must be ignored by global heatmap)
    {
      id: "c4",
      placeId: "p3",
      level: 3,
      reportedAt: "2026-12-07T04:45:00.000Z",
    },
  ];

  return { places, menuItems, priceEntries, reviews, crowdReports };
}

describe("Supabase lazy client", () => {
  afterEach(() => {
    restoreEnv();
    createClientSpy.mockClear();
  });

  test("does not instantiate Supabase client eagerly on import", () => {
    expect(createClientSpy).not.toHaveBeenCalled();
  });

  test("throws clear Indonesian error when creating client without valid config", () => {
    expect(() => createSupabaseClientForConfig(null)).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(() => createSupabaseClientForConfig(null)).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);

    expect(() =>
      createSupabaseClientForConfig({ url: "   ", anonKey: "anon-key" })
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    let errorMessage = "";
    try {
      createSupabaseClientForConfig({ url: "https://demo.supabase.co", anonKey: "  " });
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
    }
    expect(errorMessage).toMatch(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
    expect(errorMessage).not.toContain("\u2014");
    expect(errorMessage).not.toContain("--");
    expect(createClientSpy).not.toHaveBeenCalled();
  });

  test("creates client with trimmed config and auth options", () => {
    const client = createSupabaseClientForConfig({
      url: "  https://demo.supabase.co  ",
      anonKey: "  anon-key-123  ",
    });

    expect(client).toBeDefined();
    expect(typeof client.from).toBe("function");
    expect(typeof client.rpc).toBe("function");
    expect(createClientSpy).toHaveBeenCalledTimes(1);
    expect(createClientSpy).toHaveBeenCalledWith(
      "https://demo.supabase.co",
      "anon-key-123",
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }
    );
  });

  test("getSupabaseClient throws when env vars are missing and reuses lazy singleton when present", () => {
    delete process.env.NEXT_PUBLIC_DATA_BACKEND;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    expect(() => getSupabaseClient()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(createClientSpy).not.toHaveBeenCalled();

    process.env.NEXT_PUBLIC_DATA_BACKEND = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://singleton.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "singleton-anon-key";

    const first = getSupabaseClient();
    const second = getSupabaseClient();
    expect(first).toBe(second);
    expect(createClientSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Shared projections without userId", () => {
  const now = new Date("2026-12-07T05:00:00.000Z");

  test("toPublicReview normalizes isOwn and comment without exposing userId", () => {
    const own = toPublicReview({
      id: "r-own",
      placeId: "p1",
      portionRating: 4,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Enak",
      tags: ["murah"],
      createdAt: "2026-12-07T05:00:00.000Z",
      updatedAt: "2026-12-07T05:00:00.000Z",
      isOwn: true,
    });
    expect(own.authorLabel).toBe("Mahasiswa Undip");
    expect(own.isOwn).toBe(true);
    expect(own.comment).toBe("Enak");
    expect((own as unknown as Record<string, unknown>).userId).toBeUndefined();

    const nullable = toPublicReview({
      id: "r-null",
      placeId: "p1",
      portionRating: 4,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: null,
      tags: [],
      createdAt: "2026-12-07T05:00:00.000Z",
      updatedAt: "2026-12-07T05:00:00.000Z",
      isOwn: null,
    });
    expect(nullable.isOwn).toBe(false);
    expect(nullable.comment).toBeUndefined();

    const omitted = toPublicReview({
      id: "r-omit",
      placeId: "p1",
      portionRating: 3,
      tasteRating: 3,
      cleanlinessRating: 3,
      tags: [],
      createdAt: "2026-12-07T05:00:00.000Z",
      updatedAt: "2026-12-07T05:00:00.000Z",
    });
    expect(omitted.isOwn).toBe(false);
  });

  test("buildPublicMenus filters non-active rows and sorts history newest-first", () => {
    const rows = buildPublicFixtureRows();
    const menus = buildPublicMenus(
      rows.menuItems.filter((m) => m.placeId === "p1"),
      rows.priceEntries.filter((pe) => pe.placeId === "p1")
    );

    expect(menus.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(menus[0].latestPrice).toBe(12000);
    expect(menus[0].history.map((h) => h.id)).toEqual(["pe2", "pe1"]);
  });

  test("listPublicPlacesFromRows and buildPublicPlaceDetailFromRows preserve VfM, crowd, and filtering", () => {
    const rows = buildPublicFixtureRows();

    const quietList = listPublicPlacesFromRows(rows, { quietNow: true }, now);
    expect(quietList.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(quietList[0].currentCrowd.source).toBe("live");
    expect(quietList[1].currentCrowd.source).toBe("historical");

    // p1 has 3 active reviews (rejected r4 ignored) and representativePrice = 12000 -> non-null VfM
    expect(quietList[0].reviewCount).toBe(3);
    expect(quietList[0].vfmScore).not.toBeNull();
    // p2 has only 1 active review -> null VfM
    expect(quietList[1].reviewCount).toBe(1);
    expect(quietList[1].vfmScore).toBeNull();

    // Pending place p3 is excluded
    expect(buildPublicPlaceDetailFromRows(rows, "p3", undefined, now)).toBeNull();

    const detail = buildPublicPlaceDetailFromRows(rows, "p1", UNDIP_GATE_COORDS, now);
    expect(detail).not.toBeNull();
    expect(detail!.menus.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(detail!.reviews.map((r) => r.id)).toEqual(["r3", "r2", "r1"]);
    expect(detail!.reviews[0].isOwn).toBe(false);
    expect(detail!.reviews[1].isOwn).toBe(false);
    expect(detail!.reviews[2].isOwn).toBe(true);
    expect(detail!.heatmap.cells).toHaveLength(7 * 18);
  });
});

describe("Shared analytics without userId", () => {
  const now = new Date("2026-12-07T05:00:00.000Z");

  test("returns 8 empty zone stats for empty public rows", () => {
    const stats = computeAreaPriceStatsFromRows({
      places: [],
      menuItems: [],
      priceEntries: [],
      reviews: [],
      crowdReports: [],
    });
    expect(stats).toHaveLength(TEMBALANG_ZONES.length);
    for (const stat of stats) {
      expect(stat.avgPrice).toBeNull();
      expect(stat.placeCount).toBe(0);
      expect(stat.sampleCount).toBe(0);
    }
  });

  test("computes zone averages, global heatmap, WIB price trends, and budget recommendations", () => {
    const rows = buildPublicFixtureRows();

    const stats = computeAreaPriceStatsFromRows(rows, { range: "all" }, now);
    const banjarsari = stats.find((s) => s.zone === "Banjarsari")!;
    expect(banjarsari.placeCount).toBe(1);
    expect(banjarsari.sampleCount).toBe(1);
    expect(banjarsari.avgPrice).toBe(12000);
    expect(banjarsari.minPrice).toBe(12000);
    expect(banjarsari.maxPrice).toBe(12000);

    const gondang = stats.find((s) => s.zone === "Gondang")!;
    expect(gondang.avgPrice).toBe(9000);

    const heatmap = computeGlobalHeatmapFromRows(rows, { range: "all" }, now);
    expect(heatmap.cells).toHaveLength(7 * 18);
    expect(heatmap.quietestHours).toEqual([11, 12]); // 04:30Z = 11:30 WIB, 05:10Z/05:20Z = 12:xx WIB
    const totalSamples = heatmap.cells.reduce((sum, cell) => sum + cell.sampleCount, 0);
    expect(totalSamples).toBe(3); // excludes pending place p3 report c4

    const trends = computePriceTrendsFromRows(rows, "90d", null, now);
    // pe1 is Mon 2026-11-30 week; pe2 (2026-12-06T17:30Z = Mon 2026-12-07 00:30 WIB), pe6 share 2026-12-07 week
    expect(trends.points).toEqual([
      { period: "2026-11-30", label: "30 Nov", avgPrice: 10000, sampleCount: 1 },
      { period: "2026-12-07", label: "7 Des", avgPrice: 10500, sampleCount: 2 },
    ]);
    expect(trends.topRisers).toHaveLength(1);
    expect(trends.topRisers[0]).toMatchObject({
      placeId: "p1",
      menuItemId: "m1",
      previousPrice: 10000,
      latestPrice: 12000,
      changeAmount: 2000,
      changePercent: 20,
    });

    const recs = computeBestUnderBudgetFromRows(rows, 15000, { limit: 5 });
    expect(recs.map((r) => r.placeId)).toEqual(["p1", "p2"]);
    expect(recs[0].vfmScore).not.toBeNull();
    expect(recs[1].vfmScore).toBeNull();
  });
});
