import { describe, expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAuthRepository } from "@/lib/repositories/supabase/auth";
import { createSupabasePlaceRepository } from "@/lib/repositories/supabase/places";
import { createSupabasePriceRepository } from "@/lib/repositories/supabase/prices";
import { createSupabaseReviewRepository } from "@/lib/repositories/supabase/reviews";
import { createSupabaseCrowdRepository } from "@/lib/repositories/supabase/crowd";
import { fetchAllViewRows, toIndonesianError } from "@/lib/repositories/supabase/mappers";

interface FakeQueryResult {
  data: unknown;
  error: unknown;
}

interface QueryLogEntry {
  table: string;
  selectColumns?: string;
  eqCalls: Array<[string, unknown]>;
  orderCalls: Array<[string, { ascending?: boolean } | undefined]>;
  rangeCalls: Array<[number, number]>;
  maybeSingleCalled: boolean;
}

function createFakeQueryBuilder(
  table: string,
  resolver: (entry: QueryLogEntry) => FakeQueryResult | Promise<FakeQueryResult>,
  log: QueryLogEntry[],
) {
  const entry: QueryLogEntry = {
    table,
    eqCalls: [],
    orderCalls: [],
    rangeCalls: [],
    maybeSingleCalled: false,
  };
  log.push(entry);

  const builder = {
    select(columns: string) {
      entry.selectColumns = columns;
      return builder;
    },
    eq(column: string, value: unknown) {
      entry.eqCalls.push([column, value]);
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
    maybeSingle() {
      entry.maybeSingleCalled = true;
      return Promise.resolve(resolver(entry));
    },
    then<TResult1 = FakeQueryResult, TResult2 = never>(
      onfulfilled?: ((value: FakeQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(resolver(entry)).then(onfulfilled, onrejected);
    },
  };

  return builder;
}

async function flushMicrotasks(turns = 5): Promise<void> {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

const SAMPLE_PLACE_ROW = {
  id: "place-1",
  name: "Warteg Mba Yanti",
  category: "Warteg",
  zone: "Banjarsari",
  address: "Jl. Banjarsari No. 10",
  lat: -7.0512,
  lng: 110.4395,
  opening_hours: "07:00 - 21:00",
  status: "active",
  created_at: "2026-12-01T00:00:00.000Z",
};

const SAMPLE_MENU_ROW = {
  id: "menu-1",
  place_id: "place-1",
  name: "Nasi Ayam Bali",
  category: "main",
  status: "active",
  created_at: "2026-12-01T00:00:00.000Z",
};

const SAMPLE_PRICE_ROW = {
  id: "price-1",
  menu_item_id: "menu-1",
  place_id: "place-1",
  price: 12000,
  created_at: "2026-12-10T05:00:00.000Z",
};

const SAMPLE_REVIEW_ROW = {
  id: "rev-1",
  place_id: "place-1",
  author_label: "Mahasiswa Undip",
  portion_rating: 5,
  taste_rating: 4,
  cleanliness_rating: 4,
  comment: null,
  tags: ["porsi-kenyang"],
  created_at: "2026-12-09T05:00:00.000Z",
  updated_at: "2026-12-10T06:00:00.000Z",
  is_own: null,
};

function createPublicReadClient(
  tableData: Record<string, unknown[]>,
  log: QueryLogEntry[],
): SupabaseClient {
  return {
    from: vi.fn((table: string) =>
      createFakeQueryBuilder(
        table,
        (entry) => {
          const rows = tableData[table] ?? [];
          if (entry.maybeSingleCalled) {
            const matched = rows.find((row) =>
              entry.eqCalls.every(
                ([col, val]) => (row as Record<string, unknown>)[col] === val,
              ),
            );
            return { data: matched ?? null, error: null };
          }
          const filtered = rows.filter((row) =>
            entry.eqCalls.every(
              ([col, val]) => (row as Record<string, unknown>)[col] === val,
            ),
          );
          if (entry.rangeCalls.length > 0) {
            const [from, to] = entry.rangeCalls[entry.rangeCalls.length - 1];
            return { data: filtered.slice(from, to + 1), error: null };
          }
          return { data: filtered, error: null };
        },
        log,
      ),
    ),
  } as unknown as SupabaseClient;
}

describe("Supabase core repository adapters", () => {
  test("never calls getClient eagerly during repository factory creation", () => {
    const getClient = vi.fn(() => {
      throw new Error("Should not be called during factory creation");
    });

    createSupabaseAuthRepository(getClient);
    createSupabasePlaceRepository(getClient);
    createSupabasePriceRepository(getClient);
    createSupabaseReviewRepository(getClient);
    createSupabaseCrowdRepository(getClient);

    expect(getClient).not.toHaveBeenCalled();
  });

  test("public reads query ONLY public_*_view tables and coerce is_own: null to false", async () => {
    const nowIso = new Date().toISOString();
    const log: QueryLogEntry[] = [];
    const client = createPublicReadClient(
      {
        public_places_view: [SAMPLE_PLACE_ROW],
        public_menu_items_view: [SAMPLE_MENU_ROW],
        public_price_entries_view: [
          SAMPLE_PRICE_ROW,
          {
            id: "price-2",
            menu_item_id: "menu-1",
            place_id: "place-1",
            price: 13000,
            created_at: "2026-12-12T05:00:00.000Z",
          },
        ],
        public_reviews_view: [
          SAMPLE_REVIEW_ROW,
          {
            ...SAMPLE_REVIEW_ROW,
            id: "rev-2",
            comment: "Mantap",
            updated_at: "2026-12-11T06:00:00.000Z",
            is_own: true,
          },
        ],
        public_crowd_reports_view: [
          {
            id: "cr-1",
            place_id: "place-1",
            level: 1,
            reported_at: nowIso,
          },
        ],
      },
      log,
    );

    const placeRepo = createSupabasePlaceRepository(() => client);
    const priceRepo = createSupabasePriceRepository(() => client);
    const reviewRepo = createSupabaseReviewRepository(() => client);
    const crowdRepo = createSupabaseCrowdRepository(() => client);

    const places = await placeRepo.listPlaces({ maxBudget: 15000 });
    expect(places).toHaveLength(1);
    expect(places[0].cheapestMainPrice).toBe(13000);
    expect(places[0].currentCrowd.level).toBe("sepi");
    expect(places[0].currentCrowd.source).toBe("live");

    const detail = await placeRepo.getPlaceDetail("place-1");
    expect(detail).not.toBeNull();
    expect(detail?.reviews.map((r) => ({ id: r.id, isOwn: r.isOwn, comment: r.comment }))).toEqual([
      { id: "rev-2", isOwn: true, comment: "Mantap" },
      { id: "rev-1", isOwn: false, comment: undefined },
    ]);

    const history = await priceRepo.getPriceHistory("menu-1");
    expect(history.map((p) => p.id)).toEqual(["price-2", "price-1"]);

    const reviews = await reviewRepo.listPublicReviews("place-1");
    expect(reviews[0].isOwn).toBe(true);
    expect(reviews[1].isOwn).toBe(false);
    expect(reviews[1].comment).toBeUndefined();

    const crowd = await crowdRepo.getPlaceCrowdSummary("place-1");
    expect(crowd.level).toBe("sepi");
    expect(crowd.source).toBe("live");
    expect(crowd.sampleCount).toBe(1);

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

  test("getPlaceDetail returns null early without querying child views when place is missing", async () => {
    const log: QueryLogEntry[] = [];
    const client = createPublicReadClient({ public_places_view: [] }, log);
    const placeRepo = createSupabasePlaceRepository(() => client);

    const detail = await placeRepo.getPlaceDetail("missing-id");
    expect(detail).toBeNull();
    expect(log).toHaveLength(1);
    expect(log[0].table).toBe("public_places_view");
  });

  test("getPlaceDetail returns null when public_places_view returns Postgres 22P02 invalid UUID error", async () => {
    const client = {
      from: vi.fn((table: string) =>
        createFakeQueryBuilder(
          table,
          () => ({
            data: null,
            error: {
              code: "22P02",
              message: "invalid input syntax for type uuid",
            },
          }),
          [],
        ),
      ),
    } as unknown as SupabaseClient;

    const placeRepo = createSupabasePlaceRepository(() => client);
    const detail = await placeRepo.getPlaceDetail("not-a-uuid");
    expect(detail).toBeNull();
  });

  test("fetchAllViewRows paginates past PostgREST 1000-row limit with deterministic id ordering", async () => {
    const totalRows = 1205;
    const allRows = Array.from({ length: totalRows }, (_, idx) => ({
      id: `row-${String(idx).padStart(4, "0")}`,
      place_id: "place-1",
      level: 1,
      reported_at: "2026-12-10T00:00:00.000Z",
    }));
    const log: QueryLogEntry[] = [];
    const client = createPublicReadClient(
      { public_crowd_reports_view: allRows },
      log,
    );

    const rows = await fetchAllViewRows<{ id: string }>(
      () => client.from("public_crowd_reports_view").select("id, place_id, level, reported_at"),
      "Gagal memuat laporan.",
    );

    expect(rows).toHaveLength(totalRows);
    expect(log).toHaveLength(2);
    expect(log[0].orderCalls).toEqual([["id", { ascending: true }]]);
    expect(log[0].rangeCalls).toEqual([[0, 999]]);
    expect(log[1].rangeCalls).toEqual([[1000, 1999]]);
  });

  test("writes call exact rpc_* functions with p_* arguments and map snake_case results", async () => {
    const rpcMock = vi.fn(async (fnName: string) => {
      if (fnName === "rpc_suggest_place") {
        return {
          data: {
            place: {
              ...SAMPLE_PLACE_ROW,
              status: "pending",
              is_seed: false,
              created_by: "u1",
            },
            menu_item: {
              ...SAMPLE_MENU_ROW,
              merged_into_id: null,
              is_seed: false,
              created_by: "u1",
            },
            price_entry: {
              ...SAMPLE_PRICE_ROW,
              user_id: "u1",
              status: "active",
              flag_reason: null,
              is_seed: false,
            },
          },
          error: null,
        };
      }
      if (fnName === "rpc_submit_price") {
        return {
          data: {
            menu_item: {
              ...SAMPLE_MENU_ROW,
              merged_into_id: null,
              is_seed: false,
              created_by: null,
            },
            price_entry: {
              ...SAMPLE_PRICE_ROW,
              user_id: "u1",
              price: 25000,
              status: "flagged",
              flag_reason: "Harga menyimpang lebih dari 50%.",
              is_seed: false,
            },
          },
          error: null,
        };
      }
      if (fnName === "rpc_upsert_review") {
        return {
          data: {
            ...SAMPLE_REVIEW_ROW,
            comment: "Enak banget",
            tags: ["hemat"],
            is_own: true,
          },
          error: null,
        };
      }
      if (fnName === "rpc_report_content") {
        return {
          data: {
            id: "rep-1",
            target_type: "price_entry",
            target_id: "price-1",
            reporter_id: "u1",
            reason: "Harga salah ketik",
            status: "open",
            resolved_by: null,
            created_at: "2026-12-10T07:00:00.000Z",
          },
          error: null,
        };
      }
      if (fnName === "rpc_submit_crowd_report") {
        return {
          data: {
            level: "ramai",
            source: "live",
            last_reported_at: "2026-12-10T07:05:00.000Z",
            sample_count: 3,
          },
          error: null,
        };
      }
      throw new Error(`Unexpected RPC: ${fnName}`);
    });

    const client = { rpc: rpcMock } as unknown as SupabaseClient;
    const placeRepo = createSupabasePlaceRepository(() => client);
    const priceRepo = createSupabasePriceRepository(() => client);
    const reviewRepo = createSupabaseReviewRepository(() => client);
    const crowdRepo = createSupabaseCrowdRepository(() => client);

    const suggested = await placeRepo.suggestPlace({
      name: "Warteg Baru",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 99",
      lat: -7.05,
      lng: 110.44,
      openingHours: "08:00 - 20:00",
      initialMenuName: "Nasi Telur",
      initialMenuCategory: "main",
      initialPrice: 10000,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_suggest_place", {
      p_name: "Warteg Baru",
      p_category: "Warteg",
      p_zone: "Banjarsari",
      p_address: "Jl. Banjarsari No. 99",
      p_lat: -7.05,
      p_lng: 110.44,
      p_opening_hours: "08:00 - 20:00",
      p_initial_menu_name: "Nasi Telur",
      p_initial_menu_category: "main",
      p_initial_price: 10000,
    });
    expect(suggested.place.openingHours).toBe("07:00 - 21:00");
    expect(suggested.place.isSeed).toBe(false);
    expect(suggested.place.createdBy).toBe("u1");
    expect(suggested.menuItem.placeId).toBe("place-1");
    expect(suggested.priceEntry.flagReason).toBeUndefined();

    const submitted = await priceRepo.submitPrice({
      placeId: "place-1",
      menuItemId: "menu-1",
      price: 25000,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_submit_price", {
      p_place_id: "place-1",
      p_menu_item_id: "menu-1",
      p_menu_name: null,
      p_menu_category: "main",
      p_price: 25000,
    });
    expect(submitted.menuItem.createdBy).toBe("");
    expect(submitted.priceEntry.status).toBe("flagged");
    expect(submitted.priceEntry.flagReason).toBe("Harga menyimpang lebih dari 50%.");

    await priceRepo.submitPrice({
      placeId: "place-1",
      menuName: "Es Jeruk",
      menuCategory: "drink",
      price: 5000,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_submit_price", {
      p_place_id: "place-1",
      p_menu_item_id: null,
      p_menu_name: "Es Jeruk",
      p_menu_category: "drink",
      p_price: 5000,
    });

    await priceRepo.submitPrice({
      placeId: "place-1",
      menuItemId: "",
      menuName: "Es Teh",
      menuCategory: "drink",
      price: 4000,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_submit_price", {
      p_place_id: "place-1",
      p_menu_item_id: null,
      p_menu_name: "Es Teh",
      p_menu_category: "drink",
      p_price: 4000,
    });

    const review = await reviewRepo.upsertReview({
      placeId: "place-1",
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Enak banget",
      tags: ["hemat"],
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_upsert_review", {
      p_place_id: "place-1",
      p_portion_rating: 5,
      p_taste_rating: 4,
      p_cleanliness_rating: 4,
      p_comment: "Enak banget",
      p_tags: ["hemat"],
    });
    expect(review.isOwn).toBe(true);
    expect(review.authorLabel).toBe("Mahasiswa Undip");

    const report = await reviewRepo.reportContent({
      targetType: "price_entry",
      targetId: "price-1",
      reason: "Harga salah ketik",
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_report_content", {
      p_target_type: "price_entry",
      p_target_id: "price-1",
      p_reason: "Harga salah ketik",
    });
    expect(report).toEqual({
      id: "rep-1",
      targetType: "price_entry",
      targetId: "price-1",
      reporterId: "u1",
      reason: "Harga salah ketik",
      status: "open",
      resolvedBy: undefined,
      createdAt: "2026-12-10T07:00:00.000Z",
    });

    const crowd = await crowdRepo.submitCrowdReport({
      placeId: "place-1",
      level: 3,
    });
    expect(rpcMock).toHaveBeenCalledWith("rpc_submit_crowd_report", {
      p_place_id: "place-1",
      p_level: 3,
    });
    expect(crowd).toEqual({
      level: "ramai",
      source: "live",
      lastReportedAt: "2026-12-10T07:05:00.000Z",
      sampleCount: 3,
    });
  });

  test("auth forwards captchaToken, checks session:null on signUp, maps suggested_places, and queries exact profile columns", async () => {
    const signUpMock = vi.fn().mockResolvedValue({
      data: { user: { id: "u1", email: "a@example.com" }, session: { access_token: "jwt" } },
      error: null,
    });
    const signInMock = vi.fn().mockResolvedValue({
      data: { user: { id: "u1", email: "a@example.com" }, session: { access_token: "jwt" } },
      error: null,
    });
    const getUserMock = vi.fn().mockResolvedValue({
      data: { user: { id: "u1", email: "a@example.com" } },
      error: null,
    });
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        prices: [
          {
            id: "pe-1",
            place_id: "place-1",
            place_name: "Warteg",
            menu_item_id: "menu-1",
            menu_name: "Nasi Rames",
            price: 12000,
            status: "active",
            flag_reason: null,
            created_at: "2026-12-10T00:00:00.000Z",
          },
        ],
        reviews: [
          {
            id: "rev-1",
            place_id: "place-1",
            place_name: "Warteg",
            portion_rating: 5,
            taste_rating: 4,
            cleanliness_rating: 4,
            comment: null,
            tags: ["hemat"],
            status: "active",
            created_at: "2026-12-10T00:00:00.000Z",
            updated_at: "2026-12-10T01:00:00.000Z",
          },
        ],
        suggested_places: [
          {
            id: "place-2",
            name: "Warung Usulan",
            category: "Warteg",
            zone: "Gondang",
            status: "pending",
            created_at: "2026-12-10T02:00:00.000Z",
          },
        ],
      },
      error: null,
    });

    const log: QueryLogEntry[] = [];
    const client = {
      auth: {
        getUser: getUserMock,
        signUp: signUpMock,
        signInWithPassword: signInMock,
        signOut: vi.fn().mockResolvedValue({ error: null }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      },
      from: vi.fn((table: string) =>
        createFakeQueryBuilder(
          table,
          () => ({
            data: {
              id: "u1",
              role: "user",
              is_banned: false,
              created_at: "2026-12-05T00:00:00.000Z",
            },
            error: null,
          }),
          log,
        ),
      ),
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    const authRepo = createSupabaseAuthRepository(() => client);

    const signedUp = await authRepo.signUp({
      email: "  A@Example.com ",
      password: "password123",
      captchaToken: "tok-signup",
    });
    expect(signUpMock).toHaveBeenCalledWith({
      email: "a@example.com",
      password: "password123",
      options: { captchaToken: "tok-signup" },
    });
    expect(signedUp).toEqual({
      id: "u1",
      email: "a@example.com",
      role: "user",
      isBanned: false,
      createdAt: "2026-12-05T00:00:00.000Z",
    });
    expect(log[0].table).toBe("profiles");
    expect(log[0].selectColumns).toBe("id, role, is_banned, created_at");
    expect(log[0].eqCalls).toEqual([["id", "u1"]]);

    await authRepo.signIn({
      email: "a@example.com",
      password: "password123",
      captchaToken: "tok-signin",
    });
    expect(signInMock).toHaveBeenCalledWith({
      email: "a@example.com",
      password: "password123",
      options: { captchaToken: "tok-signin" },
    });

    await authRepo.signIn({ email: "a@example.com", password: "password123" });
    expect(signInMock).toHaveBeenLastCalledWith({
      email: "a@example.com",
      password: "password123",
    });

    const contrib = await authRepo.getMyContributions();
    expect(rpcMock).toHaveBeenCalledWith("rpc_get_my_contributions");
    expect(contrib.suggestedPlaces).toEqual([
      {
        id: "place-2",
        name: "Warung Usulan",
        category: "Warteg",
        zone: "Gondang",
        status: "pending",
        createdAt: "2026-12-10T02:00:00.000Z",
      },
    ]);
    expect(contrib.prices[0].flagReason).toBeUndefined();
    expect(contrib.reviews[0].comment).toBeUndefined();

    // Unauthenticated getMyContributions returns empty arrays without invoking RPC
    getUserMock.mockResolvedValueOnce({
      data: { user: null },
      error: { name: "AuthSessionMissingError", message: "Auth session missing!" },
    });
    rpcMock.mockClear();
    const emptyContrib = await authRepo.getMyContributions();
    expect(emptyContrib).toEqual({ prices: [], reviews: [], suggestedPlaces: [] });
    expect(rpcMock).not.toHaveBeenCalled();

    // Unauthenticated getSession returns null
    getUserMock.mockResolvedValueOnce({
      data: { user: null },
      error: { name: "AuthSessionMissingError", message: "Auth session missing!" },
    });
    expect(await authRepo.getSession()).toBeNull();

    // signUp returning session: null throws explicit Indonesian error about Confirm email
    signUpMock.mockResolvedValueOnce({
      data: { user: { id: "u2", email: "b@example.com" }, session: null },
      error: null,
    });
    await expect(
      authRepo.signUp({ email: "b@example.com", password: "password123" }),
    ).rejects.toThrow(/Confirm email/i);
  });

  test("subscribe defers profile fetch, deduplicates identical snapshots, and stops after unsubscribe", async () => {
    let authCallback: ((event: string, session: { user: { id: string; email: string } } | null) => void) | null = null;
    const unsubscribeMock = vi.fn();
    let currentProfile = {
      id: "u1",
      role: "user",
      is_banned: false,
      created_at: "2026-12-05T00:00:00.000Z",
    };

    const fromMock = vi.fn((table: string) =>
      createFakeQueryBuilder(
        table,
        () => ({ data: { ...currentProfile }, error: null }),
        [],
      ),
    );

    const client = {
      auth: {
        getUser: vi.fn(),
        signUp: vi.fn(),
        signInWithPassword: vi.fn(),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn((cb) => {
          authCallback = cb;
          return { data: { subscription: { unsubscribe: unsubscribeMock } } };
        }),
      },
      from: fromMock,
      rpc: vi.fn(),
    } as unknown as SupabaseClient;

    const authRepo = createSupabaseAuthRepository(() => client);
    const listener = vi.fn();
    const unsubscribe = authRepo.subscribe(listener);

    // Must not call from("profiles") synchronously inside the auth callback
    authCallback!("SIGNED_IN", { user: { id: "u1", email: "a@example.com" } });
    expect(fromMock).not.toHaveBeenCalled();

    await flushMicrotasks();
    expect(fromMock).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);

    // Duplicate SIGNED_IN and TOKEN_REFRESHED for identical snapshot must be deduplicated
    authCallback!("SIGNED_IN", { user: { id: "u1", email: "a@example.com" } });
    await flushMicrotasks();
    authCallback!("TOKEN_REFRESHED", { user: { id: "u1", email: "a@example.com" } });
    await flushMicrotasks();
    expect(listener).toHaveBeenCalledTimes(1);

    // Profile role change must emit
    currentProfile = { ...currentProfile, role: "admin" };
    authCallback!("TOKEN_REFRESHED", { user: { id: "u1", email: "a@example.com" } });
    await flushMicrotasks();
    expect(listener).toHaveBeenCalledTimes(2);

    // Sign out emits once, duplicate sign out deduplicated
    authCallback!("SIGNED_OUT", null);
    await flushMicrotasks();
    authCallback!("SIGNED_OUT", null);
    await flushMicrotasks();
    expect(listener).toHaveBeenCalledTimes(3);

    // After unsubscribe, future emissions are ignored and SDK unsubscribe is called
    unsubscribe();
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
    authCallback!("SIGNED_IN", { user: { id: "u2", email: "b@example.com" } });
    await flushMicrotasks();
    expect(listener).toHaveBeenCalledTimes(3);
  });

  test("maps 42501, P0001, 23505, and GoTrue errors into clean Indonesian messages", () => {
    expect(
      toIndonesianError(
        { code: "42501", message: "Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru." },
        "Fallback",
      ).message,
    ).toBe("Akun Anda sedang ditangguhkan sehingga tidak dapat mengirim kontribusi baru.");

    expect(
      toIndonesianError(
        { code: "42501", message: "permission denied for table price_entries" },
        "Fallback",
      ).message,
    ).toBe("Akses ditolak. Pastikan Anda sudah masuk dengan akun yang sesuai.");

    expect(
      toIndonesianError(
        { code: "P0001", message: "Batas maksimal 10 input harga per jam telah tercapai. Coba lagi nanti." },
        "Fallback",
      ).message,
    ).toBe("Batas maksimal 10 input harga per jam telah tercapai. Coba lagi nanti.");

    expect(
      toIndonesianError({ code: "23505", message: "duplicate key value" }, "Fallback").message,
    ).toContain("sudah tercatat");

    expect(
      toIndonesianError({ message: "Invalid login credentials" }, "Fallback").message,
    ).toBe("Email atau kata sandi tidak sesuai.");

    const captchaErr = toIndonesianError({ message: "captcha verification failed" }, "Fallback");
    expect(captchaErr.message).toContain("captcha");
    expect(captchaErr.message).not.toContain("\u2014");
  });
});
