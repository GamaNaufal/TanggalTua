import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TEMBALANG_ZONES } from "@/lib/domain/constants";
import { repositories } from "@/lib/repositories";
import { createMockRepositories } from "@/lib/repositories/mock/adapters";
import { DEFAULT_MOCK_STORAGE_KEY } from "@/lib/repositories/mock/storage";
import { hashMockPassword } from "@/lib/seed/tembalang";

describe("Mock repositories and storage", () => {
  beforeEach(() => {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("strips PII from public DTOs, hides non-active places, and keeps reported active items visible", async () => {
    const repos = createMockRepositories("test-pii-visibility");
    const places = await repos.place.listPlaces({});
    expect(places.length).toBeGreaterThanOrEqual(30);
    expect(places.some((p) => p.status !== "active")).toBe(false);

    // Pending place p33 is excluded from listPlaces and getPlaceDetail
    expect(await repos.place.getPlaceDetail("p33")).toBeNull();

    for (const p of places) {
      const record = p as unknown as Record<string, unknown>;
      expect(record.createdBy).toBeUndefined();
      expect(record.userId).toBeUndefined();
      expect(record.email).toBeUndefined();
    }

    const firstDetail = await repos.place.getPlaceDetail(places[0].id);
    expect(firstDetail).not.toBeNull();
    expect(firstDetail!.menus.length).toBeGreaterThan(0);

    for (const rev of firstDetail!.reviews) {
      const revRecord = rev as unknown as Record<string, unknown>;
      expect(revRecord.userId).toBeUndefined();
      expect(revRecord.email).toBeUndefined();
      expect(rev.authorLabel).toBe("Mahasiswa Undip");
      expect(rev.isOwn).toBe(false);
    }

    const menuId = firstDetail!.menus[0].id;
    const history = await repos.price.getPriceHistory(menuId);
    expect(history.length).toBeGreaterThan(0);
    for (const point of history) {
      const ptRecord = point as unknown as Record<string, unknown>;
      expect(ptRecord.userId).toBeUndefined();
      expect(ptRecord.email).toBeUndefined();
    }

    // Login and report an active review -> review remains active until admin resolves
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    const targetReview = firstDetail!.reviews[0];
    const report = await repos.review.reportContent({
      targetType: "review",
      targetId: targetReview.id,
      reason: "Spam",
    });
    expect(report.status).toBe("open");

    const afterReport = await repos.place.getPlaceDetail(places[0].id);
    expect(afterReport!.reviews.some((r) => r.id === targetReview.id)).toBe(true);

    const publicReviews = await repos.review.listPublicReviews(places[0].id);
    expect(publicReviews.some((r) => r.id === targetReview.id)).toBe(true);
    for (const rev of publicReviews) {
      expect((rev as unknown as Record<string, unknown>).userId).toBeUndefined();
    }
  });

  test("enforces auth gates on all writes and notifies auth subscribers", async () => {
    const repos = createMockRepositories("test-auth-gates");
    const listener = vi.fn();
    const unsubscribe = repos.auth.subscribe(listener);

    await expect(
      repos.place.suggestPlace({
        name: "Warung Tanpa Login",
        category: "Warteg",
        zone: "Banjarsari",
        address: "Jl. Banjarsari No. 99",
        lat: -7.052,
        lng: 110.44,
        openingHours: "08:00 - 20:00",
        initialMenuName: "Nasi Sayur",
        initialMenuCategory: "main",
        initialPrice: 8000,
      })
    ).rejects.toThrow();

    await expect(
      repos.price.submitPrice({ placeId: "p01", menuName: "Menu Baru", menuCategory: "main", price: 10000 })
    ).rejects.toThrow();

    await expect(
      repos.review.upsertReview({
        placeId: "p01",
        portionRating: 4,
        tasteRating: 4,
        cleanlinessRating: 4,
      })
    ).rejects.toThrow();

    await expect(
      repos.crowd.submitCrowdReport({ placeId: "p01", level: 1 })
    ).rejects.toThrow();

    await expect(
      repos.review.reportContent({ targetType: "place", targetId: "p01", reason: "Salah alamat" })
    ).rejects.toThrow();

    // Sign up hashes password, strips passwordHash from session, and notifies subscribers
    const profile = await repos.auth.signUp({
      email: "  MahasiswaBaru@Example.com ",
      password: "password123",
    });
    expect(profile.email).toBe("mahasiswabaru@example.com");
    expect(profile.role).toBe("user");
    expect((profile as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);

    const session = await repos.auth.getSession();
    expect(session?.id).toBe(profile.id);
    expect((session as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    // Verify stored user record uses hashMockPassword
    const raw = window.localStorage.getItem("test-auth-gates");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    const storedUser = parsed.users.find((u: { id: string }) => u.id === profile.id);
    expect(storedUser.passwordHash).toBe(hashMockPassword("password123"));

    await repos.auth.signOut();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(await repos.auth.getSession()).toBeNull();

    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    expect(listener).toHaveBeenCalledTimes(3);

    await repos.resetMockDatabase();
    expect(listener).toHaveBeenCalledTimes(4);
    expect(await repos.auth.getSession()).toBeNull();

    unsubscribe();
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    expect(listener).toHaveBeenCalledTimes(4);
  });

  test("supports atomic suggestPlace, menu merge, hideMenuItem, and excludes isSeed from trial KPIs", async () => {
    const repos = createMockRepositories("test-suggest-merge-kpi");
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });

    // Invalid coordinates or price must fail BEFORE mutating storage
    await expect(
      repos.place.suggestPlace({
        name: "Warung Koordinat Rusak",
        category: "Warteg",
        zone: "Banjarsari",
        address: "Jl. Banjarsari No. 2",
        lat: Number.NaN,
        lng: 110.44,
        openingHours: "07:00 - 21:00",
        initialMenuName: "Nasi Telor",
        initialMenuCategory: "main",
        initialPrice: 10000,
      })
    ).rejects.toThrow();

    await expect(
      repos.place.suggestPlace({
        name: "Warung Harga Rusak",
        category: "Warteg",
        zone: "Banjarsari",
        address: "Jl. Banjarsari No. 2",
        lat: -7.052,
        lng: 110.44,
        openingHours: "07:00 - 21:00",
        initialMenuName: "Nasi Telor",
        initialMenuCategory: "main",
        initialPrice: 1500,
      })
    ).rejects.toThrow();

    const myBefore = await repos.auth.getMyContributions();
    expect(myBefore.suggestedPlaces).toHaveLength(0);
    expect(myBefore.prices).toHaveLength(0);

    const suggested = await repos.place.suggestPlace({
      name: "Warung Uji Coba",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 1",
      lat: -7.052,
      lng: 110.44,
      openingHours: "07:00 - 21:00",
      initialMenuName: "Nasi Telor",
      initialMenuCategory: "main",
      initialPrice: 10000,
    });
    expect(suggested.place.status).toBe("pending");
    expect(suggested.menuItem.status).toBe("active");
    expect(suggested.priceEntry.status).toBe("active");

    // Hidden from public before approval
    const publicBefore = await repos.place.listPlaces({ search: "Warung Uji Coba" });
    expect(publicBefore).toHaveLength(0);

    const myAfterSuggest = await repos.auth.getMyContributions();
    expect(myAfterSuggest.suggestedPlaces).toHaveLength(1);
    expect(myAfterSuggest.prices).toHaveLength(1);

    // Non-admin cannot access admin endpoints
    await expect(repos.admin.resolvePlace(suggested.place.id, "active")).rejects.toThrow();

    await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
    await repos.admin.resolvePlace(suggested.place.id, "active", {
      address: "Jl. Banjarsari No. 1A",
    });
    const publicAfter = await repos.place.listPlaces({ search: "Warung Uji Coba" });
    expect(publicAfter).toHaveLength(1);
    expect(publicAfter[0].cheapestMainPrice).toBe(10000);
    expect(publicAfter[0].address).toBe("Jl. Banjarsari No. 1A");

    // Trial metrics exclude seed entries on price/review/user counts
    const metrics = await repos.admin.getTrialMetrics();
    expect(metrics.activePlaces).toBeGreaterThanOrEqual(31);
    expect(metrics.nonSeedPriceEntries).toBe(1);
    expect(metrics.nonSeedReviews).toBe(0);
    expect(metrics.nonSeedActiveUsers).toBe(1);

    // Merge duplicate menu item transfers price entries
    const detail = await repos.place.getPlaceDetail(suggested.place.id);
    const second = await repos.price.submitPrice({
      placeId: suggested.place.id,
      menuName: "nasi telur",
      menuCategory: "main",
      price: 11000,
    });
    await repos.admin.mergeMenuItem(second.menuItem.id, detail!.menus[0].id);
    const updatedDetail = await repos.place.getPlaceDetail(suggested.place.id);
    expect(updatedDetail!.menus).toHaveLength(1);
    expect(updatedDetail!.menus[0].history).toHaveLength(2);

    // Menus with zero active price entries are omitted (e.g. after hiding or rejecting only price)
    const side = await repos.price.submitPrice({
      placeId: suggested.place.id,
      menuName: "Kerupuk Spam",
      menuCategory: "side",
      price: 2000,
    });
    await repos.admin.hideMenuItem(side.menuItem.id, "Duplikat tidak valid");
    const afterHide = await repos.place.getPlaceDetail(suggested.place.id);
    expect(afterHide!.menus.some((m) => m.id === side.menuItem.id)).toBe(false);
  });

  test("handles flagged price anomalies, duplicate rejection, and admin price resolution", async () => {
    const repos = createMockRepositories("test-price-anomaly");
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });

    // Place p01 menu[0] has 3 active historical seed prices [8000, 8500, 9000] -> median 8500
    const detailBefore = await repos.place.getPlaceDetail("p01");
    const targetMenu = detailBefore!.menus[0];
    const baselineLatest = targetMenu.latestPrice;

    // Invalid price on new menu name must fail BEFORE creating an orphan MenuItem
    await expect(
      repos.price.submitPrice({
        placeId: "p01",
        menuName: "Menu Gagal Harga",
        menuCategory: "main",
        price: 500,
      })
    ).rejects.toThrow();
    const afterFailedNewMenu = await repos.place.getPlaceDetail("p01");
    expect(afterFailedNewMenu!.menus.some((m) => m.name === "Menu Gagal Harga")).toBe(false);

    // Anomaly (>50% above median 8500): 25000 gets stored as "flagged" and stays hidden publicly
    const flaggedRes = await repos.price.submitPrice({
      placeId: "p01",
      menuItemId: targetMenu.id,
      price: 25000,
    });
    expect(flaggedRes.priceEntry.status).toBe("flagged");
    expect(flaggedRes.priceEntry.flagReason).toBeTruthy();

    const detailWhileFlagged = await repos.place.getPlaceDetail("p01");
    expect(detailWhileFlagged!.menus[0].latestPrice).toBe(baselineLatest);
    const historyWhileFlagged = await repos.price.getPriceHistory(targetMenu.id);
    expect(historyWhileFlagged.some((pt) => pt.id === flaggedRes.priceEntry.id)).toBe(false);

    // Normal price update succeeds as active, and identical duplicate within 24h throws
    const normalRes = await repos.price.submitPrice({
      placeId: "p01",
      menuItemId: targetMenu.id,
      price: 9500,
    });
    expect(normalRes.priceEntry.status).toBe("active");
    await expect(
      repos.price.submitPrice({
        placeId: "p01",
        menuItemId: targetMenu.id,
        price: 9500,
      })
    ).rejects.toThrow();

    // Admin sees flagged entry in queue and can approve or reject it
    await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
    const queue = await repos.admin.getModerationQueue();
    expect(queue.flaggedPrices.some((item) => item.entry.id === flaggedRes.priceEntry.id)).toBe(true);

    await repos.admin.resolvePriceFlag(flaggedRes.priceEntry.id, "rejected");
    const historyAfterReject = await repos.price.getPriceHistory(targetMenu.id);
    expect(historyAfterReject.some((pt) => pt.id === flaggedRes.priceEntry.id)).toBe(false);

    // Seed flagged entry on p03 can be approved and then appears publicly
    const seedFlagged = queue.flaggedPrices.find((item) => item.entry.isSeed);
    expect(seedFlagged).toBeDefined();
    await repos.admin.resolvePriceFlag(seedFlagged!.entry.id, "active");
    const historyP03 = await repos.price.getPriceHistory(seedFlagged!.entry.menuItemId);
    expect(historyP03.some((pt) => pt.id === seedFlagged!.entry.id)).toBe(true);
  });

  test("supports review upsert, crowd cooldown, updateActivePlace, and setUserBan cascade", async () => {
    const repos = createMockRepositories("test-review-ban-cascade");
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });

    // Upsert review twice -> single review updated in place with isOwn = true
    const createdReview = await repos.review.upsertReview({
      placeId: "p01",
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Porsinya banyak banget.",
      tags: ["porsi jumbo"],
    });
    expect(createdReview.isOwn).toBe(true);
    expect(createdReview.authorLabel).toBe("Mahasiswa Undip");

    const updatedReview = await repos.review.upsertReview({
      placeId: "p01",
      portionRating: 4,
      tasteRating: 5,
      cleanlinessRating: 4,
      comment: "Rasa makin mantap.",
      tags: ["enak"],
    });
    expect(updatedReview.id).toBe(createdReview.id);
    expect(updatedReview.comment).toBe("Rasa makin mantap.");

    const reviewsAtP01 = await repos.review.listPublicReviews("p01");
    expect(reviewsAtP01.filter((r) => r.isOwn)).toHaveLength(1);

    await repos.price.submitPrice({
      placeId: "p01",
      menuName: "Nasi Ikan Tongkol",
      menuCategory: "main",
      price: 11000,
    });

    // Crowd report + 60m cooldown
    const crowdSummary = await repos.crowd.submitCrowdReport({ placeId: "p01", level: 1 });
    expect(crowdSummary.source).toBe("live");
    await expect(repos.crowd.submitCrowdReport({ placeId: "p01", level: 2 })).rejects.toThrow();

    // Admin bans demo-user with hideExistingContent = true -> hides their active prices & reviews
    await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
    const metricsBeforeBan = await repos.admin.getTrialMetrics();
    expect(metricsBeforeBan.nonSeedPriceEntries).toBe(1);
    expect(metricsBeforeBan.nonSeedReviews).toBe(1);
    expect(metricsBeforeBan.nonSeedActiveUsers).toBe(1);

    const queueBeforeBan = await repos.admin.getModerationQueue();
    const targetUser = queueBeforeBan.users.find((u) => u.email === "mahasiswa@example.com")!;
    expect((targetUser as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    await repos.admin.setUserBan(targetUser.id, true, true);

    const metricsAfterBan = await repos.admin.getTrialMetrics();
    expect(metricsAfterBan.nonSeedPriceEntries).toBe(0);
    expect(metricsAfterBan.nonSeedReviews).toBe(0);
    expect(metricsAfterBan.nonSeedActiveUsers).toBe(0);

    const p01AfterBan = await repos.place.getPlaceDetail("p01");
    expect(p01AfterBan!.reviews.some((r) => r.id === createdReview.id)).toBe(false);
    // Menu with zero active price entries is omitted from PublicPlaceDetail.menus
    expect(p01AfterBan!.menus.some((m) => m.name === "Nasi Ikan Tongkol")).toBe(false);

    // Banned user cannot perform writes
    await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    await expect(
      repos.crowd.submitCrowdReport({ placeId: "p02", level: 1 })
    ).rejects.toThrow();

    // Admin updateActivePlace can edit and close an active place
    await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
    const edited = await repos.admin.updateActivePlace("p02", {
      openingHours: "07:00 - 23:00",
    });
    expect(edited.openingHours).toBe("07:00 - 23:00");

    const closed = await repos.admin.updateActivePlace("p02", { status: "closed" });
    expect(closed.status).toBe("closed");
    expect(await repos.place.getPlaceDetail("p02")).toBeNull();
    const activeList = await repos.place.listPlaces({});
    expect(activeList.some((p) => p.id === "p02")).toBe(false);
  });

  test("filters places properly (including quietNow live-before-historical) and computes analytics", async () => {
    const repos = createMockRepositories("test-filters-analytics");

    const quietBudgetPlaces = await repos.place.listPlaces({
      maxBudget: 10000,
      quietNow: true,
    });
    expect(quietBudgetPlaces.length).toBeGreaterThan(0);
    let sawHistorical = false;
    for (const p of quietBudgetPlaces) {
      expect(p.currentCrowd.level).toBe("sepi");
      expect(p.cheapestMainPrice).not.toBeNull();
      expect(p.cheapestMainPrice!).toBeLessThanOrEqual(10000);
      if (p.currentCrowd.source === "historical") {
        sawHistorical = true;
      } else if (p.currentCrowd.source === "live") {
        expect(sawHistorical).toBe(false);
      }
    }

    const areaStats = await repos.analytics.getAreaPriceStats();
    expect(areaStats).toHaveLength(TEMBALANG_ZONES.length);
    for (const stat of areaStats) {
      expect(stat.avgPrice).not.toBeNull();
      expect(stat.minPrice).not.toBeNull();
      expect(stat.maxPrice).not.toBeNull();
      expect(stat.placeCount).toBeGreaterThan(0);
      expect(stat.sampleCount).toBeGreaterThan(0);
    }

    const globalHeatmap = await repos.analytics.getGlobalHeatmap();
    expect(globalHeatmap.cells).toHaveLength(7 * 18);
    expect(globalHeatmap.quietestHours.length).toBeGreaterThan(0);

    const trends = await repos.analytics.getPriceTrends("90d");
    expect(trends.points.length).toBeGreaterThanOrEqual(3);
    expect(trends.topRisers.length).toBeGreaterThan(0);
    for (const riser of trends.topRisers) {
      expect(riser.latestPrice).toBeGreaterThan(riser.previousPrice);
      expect(riser.changeAmount).toBe(riser.latestPrice - riser.previousPrice);
    }

    const bestUnder12k = await repos.analytics.getBestUnderBudget(12000);
    expect(bestUnder12k.length).toBeGreaterThan(0);
    for (let i = 0; i < bestUnder12k.length; i += 1) {
      expect(bestUnder12k[i].price).toBeLessThanOrEqual(12000);
      if (i > 0) {
        const prev = bestUnder12k[i - 1];
        const curr = bestUnder12k[i];
        if (prev.vfmScore !== null && curr.vfmScore !== null) {
          if (prev.vfmScore === curr.vfmScore) {
            expect(prev.price).toBeLessThanOrEqual(curr.price);
          } else {
            expect(prev.vfmScore).toBeGreaterThanOrEqual(curr.vfmScore);
          }
        } else if (prev.vfmScore === null) {
          expect(curr.vfmScore).toBeNull();
        }
      }
    }
  });

  test("persists in localStorage across adapter instances and falls back safely in SSR or broken storage", async () => {
    const first = createMockRepositories(DEFAULT_MOCK_STORAGE_KEY);
    await first.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    await first.place.suggestPlace({
      name: "Warung Persisten",
      category: "Warteg",
      zone: "Baskoro",
      address: "Jl. Baskoro No. 55",
      lat: -7.054,
      lng: 110.445,
      openingHours: "08:00 - 21:00",
      initialMenuName: "Nasi Rames",
      initialMenuCategory: "main",
      initialPrice: 10000,
    });

    // Reloaded adapter instance sees persisted session & pending place
    const reloaded = createMockRepositories(DEFAULT_MOCK_STORAGE_KEY);
    const reloadedSession = await reloaded.auth.getSession();
    expect(reloadedSession?.email).toBe("mahasiswa@example.com");
    const contributions = await reloaded.auth.getMyContributions();
    expect(contributions.suggestedPlaces.some((p) => p.name === "Warung Persisten")).toBe(true);

    // Corrupted JSON in localStorage self-recovers cleanly
    window.localStorage.setItem(DEFAULT_MOCK_STORAGE_KEY, "{broken-json");
    const recoveredPlaces = await reloaded.place.listPlaces({});
    expect(recoveredPlaces.length).toBeGreaterThanOrEqual(30);

    // Throwing localStorage falls back to in-memory store without crashing
    const throwingStorage = {
      getItem: () => {
        throw new Error("Storage blocked");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("Storage blocked");
      },
    };
    vi.stubGlobal("window", { localStorage: throwingStorage });
    const memoryFallback = createMockRepositories("blocked-storage-key");
    const listWithBlockedStorage = await memoryFallback.place.listPlaces({});
    expect(listWithBlockedStorage.length).toBeGreaterThanOrEqual(30);

    // SSR mode (`typeof window === "undefined"`) uses clean in-memory fallback without ReferenceError
    vi.stubGlobal("window", undefined);
    const ssrRepos = createMockRepositories("ssr-safe-key");
    const ssrPlaces = await ssrRepos.place.listPlaces({});
    expect(ssrPlaces.length).toBeGreaterThanOrEqual(30);
    await ssrRepos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
    expect((await ssrRepos.auth.getSession())?.email).toBe("mahasiswa@example.com");
    await ssrRepos.resetMockDatabase();
    expect(await ssrRepos.auth.getSession()).toBeNull();
  });

  test("exports working singleton repositories bundle without em-dashes in error messages", async () => {
    await repositories.resetMockDatabase();
    const list = await repositories.place.listPlaces({});
    expect(list.length).toBeGreaterThanOrEqual(30);

    let capturedError = "";
    try {
      await repositories.crowd.submitCrowdReport({ placeId: list[0].id, level: 1 });
    } catch (error) {
      capturedError = error instanceof Error ? error.message : String(error);
    }
    expect(capturedError.length).toBeGreaterThan(0);
    expect(capturedError).not.toContain("\u2014");
    expect(capturedError).not.toContain("--");
  });

  test("rejects orphan menuItems and priceEntries on resolvePlace('rejected') and hides non-active place menus from moderation queue", async () => {
    const repos = createMockRepositories("test-reject-place-cascade");

    // Sign up a fresh non-seed contributor and suggest a new place
    await repos.auth.signUp({ email: "penulis.baru@example.com", password: "password123" });
    const suggested = await repos.place.suggestPlace({
      name: "Warung Ditolak",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 77",
      lat: -7.053,
      lng: 110.442,
      openingHours: "08:00 - 20:00",
      initialMenuName: "Nasi Sayur Ditolak",
      initialMenuCategory: "main",
      initialPrice: 9000,
    });

    // While pending, neither seeded pending place p33 nor the new suggestion appears in activeMenus
    await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
    const queueWhilePending = await repos.admin.getModerationQueue();
    expect(queueWhilePending.pendingPlaces.some((p) => p.id === "p33")).toBe(true);
    expect(queueWhilePending.pendingPlaces.some((p) => p.id === suggested.place.id)).toBe(true);
    expect(queueWhilePending.activeMenus.some((item) => item.menu.placeId === "p33")).toBe(false);
    expect(
      queueWhilePending.activeMenus.some((item) => item.menu.placeId === suggested.place.id)
    ).toBe(false);

    // Rejecting the place must cascade to its menuItems and priceEntries
    const rejectedPlace = await repos.admin.resolvePlace(suggested.place.id, "rejected");
    expect(rejectedPlace.status).toBe("rejected");

    const metricsAfterReject = await repos.admin.getTrialMetrics();
    expect(metricsAfterReject.nonSeedPriceEntries).toBe(0);
    expect(metricsAfterReject.nonSeedActiveUsers).toBe(0);

    const queueAfterReject = await repos.admin.getModerationQueue();
    expect(
      queueAfterReject.activeMenus.some((item) => item.menu.placeId === suggested.place.id)
    ).toBe(false);

    // Closing an active place must also exclude its menus from activeMenus
    await repos.admin.updateActivePlace("p02", { status: "closed" });
    const queueAfterClose = await repos.admin.getModerationQueue();
    expect(queueAfterClose.activeMenus.some((item) => item.menu.placeId === "p02")).toBe(false);

    // Contributor sees rejected status on both suggested place and initial price entry
    await repos.auth.signIn({ email: "penulis.baru@example.com", password: "password123" });
    const contributions = await repos.auth.getMyContributions();
    expect(contributions.suggestedPlaces).toHaveLength(1);
    expect(contributions.suggestedPlaces[0].status).toBe("rejected");
    expect(contributions.prices).toHaveLength(1);
    expect(contributions.prices[0].status).toBe("rejected");
    expect(await repos.price.getPriceHistory(suggested.menuItem.id)).toEqual([]);

    const rawDb = window.localStorage.getItem("test-reject-place-cascade");
    expect(rawDb).not.toBeNull();
    const parsedDb = JSON.parse(rawDb!);
    const placeMenus = parsedDb.menuItems.filter(
      (m: { placeId: string }) => m.placeId === suggested.place.id
    );
    const placePrices = parsedDb.priceEntries.filter(
      (pe: { placeId: string }) => pe.placeId === suggested.place.id
    );
    expect(placeMenus.length).toBeGreaterThan(0);
    expect(placeMenus.every((m: { status: string }) => m.status === "rejected")).toBe(true);
    expect(placePrices.length).toBeGreaterThan(0);
    expect(placePrices.every((pe: { status: string }) => pe.status === "rejected")).toBe(true);
  });

  test("preserves in-memory session on asymmetric QuotaExceededError until explicit reset succeeds", async () => {
    // Case 1: getItem returns null while setItem throws QuotaExceededError
    const emptyQuotaKey = "test-quota-empty";
    const emptyQuotaStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    };
    vi.stubGlobal("window", { localStorage: emptyQuotaStorage });

    const emptyQuotaRepos = createMockRepositories(emptyQuotaKey);
    await emptyQuotaRepos.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    expect((await emptyQuotaRepos.auth.getSession())?.email).toBe("mahasiswa@example.com");

    await emptyQuotaRepos.place.suggestPlace({
      name: "Warung Memori Empty",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 88",
      lat: -7.053,
      lng: 110.443,
      openingHours: "08:00 - 20:00",
      initialMenuName: "Nasi Sayur Memori",
      initialMenuCategory: "main",
      initialPrice: 9000,
    });
    const emptyQuotaContrib = await emptyQuotaRepos.auth.getMyContributions();
    expect(emptyQuotaContrib.suggestedPlaces.some((p) => p.name === "Warung Memori Empty")).toBe(
      true
    );

    // Case 2: getItem returns stale valid JSON while setItem throws QuotaExceededError
    const staleQuotaKey = "test-quota-stale";
    const backing = new Map<string, string>();
    let failWrites = false;
    const asymmetricStorage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (failWrites) {
          throw new Error("QuotaExceededError");
        }
        backing.set(key, value);
      },
      removeItem: (key: string) => {
        backing.delete(key);
      },
    };
    vi.stubGlobal("window", { localStorage: asymmetricStorage });

    const staleQuotaRepos = createMockRepositories(staleQuotaKey);
    // Initial load seeds localStorage with logged-out state (currentUserId: null)
    const initialList = await staleQuotaRepos.place.listPlaces({});
    expect(initialList.length).toBeGreaterThanOrEqual(30);
    expect(backing.has(staleQuotaKey)).toBe(true);

    // Subsequent writes hit QuotaExceededError while getItem still serves stale logged-out JSON
    failWrites = true;
    await staleQuotaRepos.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    expect((await staleQuotaRepos.auth.getSession())?.email).toBe("mahasiswa@example.com");

    await staleQuotaRepos.place.suggestPlace({
      name: "Warung Memori Stale",
      category: "Warteg",
      zone: "Baskoro",
      address: "Jl. Baskoro No. 89",
      lat: -7.054,
      lng: 110.444,
      openingHours: "08:00 - 20:00",
      initialMenuName: "Nasi Telor Memori",
      initialMenuCategory: "main",
      initialPrice: 10000,
    });
    const staleQuotaContrib = await staleQuotaRepos.auth.getMyContributions();
    expect(staleQuotaContrib.suggestedPlaces.some((p) => p.name === "Warung Memori Stale")).toBe(
      true
    );

    // Even if localStorage raw value looks logged-in/stale, resetMockDatabase while writes fail stays in memory fallback
    const staleSnapshot = JSON.parse(backing.get(staleQuotaKey)!);
    staleSnapshot.currentUserId = "demo-user";
    backing.set(staleQuotaKey, JSON.stringify(staleSnapshot));

    await staleQuotaRepos.resetMockDatabase();
    expect(await staleQuotaRepos.auth.getSession()).toBeNull();

    // Once storage recovers, writes stay in fallback until explicit reset succeeds
    failWrites = false;
    await staleQuotaRepos.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });
    expect((await staleQuotaRepos.auth.getSession())?.email).toBe("admin@tanggaltua.id");
    const beforeExplicitReset = JSON.parse(backing.get(staleQuotaKey)!);
    expect(beforeExplicitReset.currentUserId).toBe("demo-user");

    // Explicit reset succeeds in writing to localStorage and exits fallback mode
    await staleQuotaRepos.resetMockDatabase();
    expect(await staleQuotaRepos.auth.getSession()).toBeNull();

    await staleQuotaRepos.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });
    const reloadedAfterRecovery = createMockRepositories(staleQuotaKey);
    expect((await reloadedAfterRecovery.auth.getSession())?.email).toBe("admin@tanggaltua.id");
  });
});
