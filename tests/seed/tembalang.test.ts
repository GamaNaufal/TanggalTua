import { describe, expect, test } from "vitest";
import { createInitialMockDatabase, hashMockPassword } from "@/lib/seed/tembalang";
import {
  CROWD_CONFIG,
  PLACE_CATEGORIES,
  PRICE_BOUNDS,
  TEMBALANG_ZONES,
} from "@/lib/domain/constants";
import { buildPlaceHeatmap, getWibTimeParts, resolveCurrentCrowd } from "@/lib/domain/crowd";
import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";

describe("Tembalang seed dataset", () => {
  const fixedNow = new Date("2026-12-04T05:15:00.000Z"); // Friday 12:15 WIB

  test("seeds >= 30 valid Tembalang places across all 8 zones with mixed review counts", () => {
    const db = createInitialMockDatabase(fixedNow);
    const activePlaces = db.places.filter((p) => p.status === "active");

    expect(activePlaces.length).toBeGreaterThanOrEqual(30);
    expect(db.places.some((p) => p.status === "pending")).toBe(true);

    const coveredZones = new Set(activePlaces.map((p) => p.zone));
    expect(coveredZones.size).toBe(TEMBALANG_ZONES.length);

    for (const p of db.places) {
      expect(p.lat).toBeGreaterThan(-7.08);
      expect(p.lat).toBeLessThan(-7.03);
      expect(p.lng).toBeGreaterThan(110.41);
      expect(p.lng).toBeLessThan(110.47);
      expect(PLACE_CATEGORIES).toContain(p.category);
      expect(TEMBALANG_ZONES).toContain(p.zone);
      expect(p.isSeed).toBe(true);
    }

    for (const pe of db.priceEntries) {
      expect(Number.isInteger(pe.price)).toBe(true);
      expect(pe.price).toBeGreaterThanOrEqual(PRICE_BOUNDS.min);
      expect(pe.price).toBeLessThanOrEqual(PRICE_BOUNDS.max);
      expect(pe.isSeed).toBe(true);
    }

    const countsByPlace = new Map<string, number>();
    for (const r of db.reviews) {
      countsByPlace.set(r.placeId, (countsByPlace.get(r.placeId) ?? 0) + 1);
    }
    expect(Array.from(countsByPlace.values()).some((c) => c >= 3)).toBe(true);
    expect(activePlaces.some((p) => (countsByPlace.get(p.id) ?? 0) < 3)).toBe(true);
  });

  test("seeds >= 90 menu items, 10-week price history, moderation items, and valid crowd reports", () => {
    const db = createInitialMockDatabase(fixedNow);

    expect(db.menuItems.length).toBeGreaterThanOrEqual(90);
    for (const m of db.menuItems) {
      expect(m.isSeed).toBe(true);
    }

    // Multi-week price history spanning at least 9+ weeks (~63+ days)
    const entryTimes = db.priceEntries.map((pe) => Date.parse(pe.createdAt));
    const oldestMs = Math.min(...entryTimes);
    const newestMs = Math.max(...entryTimes);
    const spanDays = (newestMs - oldestMs) / (24 * 3600_000);
    expect(spanDays).toBeGreaterThanOrEqual(63);

    // Moderation queue has >= 1 flagged price entry and >= 1 open report
    expect(db.priceEntries.some((pe) => pe.status === "flagged")).toBe(true);
    expect(db.moderationReports.some((mr) => mr.status === "open")).toBe(true);

    // Every active place has at least one active main/package menu with an active price
    for (const p of db.places.filter((place) => place.status === "active")) {
      const placeMenus = db.menuItems.filter((m) => m.placeId === p.id);
      const placePrices = db.priceEntries.filter((pe) => pe.placeId === p.id);
      const repPrice = computeRepresentativePrice(placeMenus, placePrices);
      expect(repPrice).not.toBeNull();
    }

    // Rich results for "<= Rp 10rb" + "Sepi Sekarang" + scored VfM
    const budgetQuietScored = db.places.filter((p) => {
      if (p.status !== "active") return false;
      const placeMenus = db.menuItems.filter(
        (m) => m.placeId === p.id && m.status === "active" && (m.category === "main" || m.category === "package")
      );
      const placePrices = db.priceEntries.filter((pe) => pe.placeId === p.id && pe.status === "active");
      const hasBudgetMain = placeMenus.some((m) => {
        const latest = placePrices
          .filter((pe) => pe.menuItemId === m.id)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
        return latest !== undefined && latest.price <= 10000;
      });
      if (!hasBudgetMain) return false;

      const repPrice = computeRepresentativePrice(placeMenus, placePrices);
      const vfm = computeVfmScore(
        db.reviews.filter((r) => r.placeId === p.id),
        repPrice
      );
      if (vfm.vfmScore === null) return false;

      const crowd = resolveCurrentCrowd(
        db.crowdReports.filter((c) => c.placeId === p.id),
        fixedNow
      );
      return crowd.level === "sepi" && crowd.source === "live";
    });
    expect(budgetQuietScored.length).toBeGreaterThanOrEqual(3);

    // Historical crowd reports cover both weekday & weekend across hours 6..23 WIB
    const hoursSeen = new Set<number>();
    const dayGroupsSeen = new Set<string>();
    for (const c of db.crowdReports) {
      expect(c.isSeed).toBe(true);
      const wib = getWibTimeParts(new Date(c.reportedAt));
      if (wib.hour >= CROWD_CONFIG.hoursRange.start && wib.hour <= CROWD_CONFIG.hoursRange.end) {
        hoursSeen.add(wib.hour);
      }
      dayGroupsSeen.add(wib.dayGroup);
    }
    expect(dayGroupsSeen.has("weekday")).toBe(true);
    expect(dayGroupsSeen.has("weekend")).toBe(true);
    expect(hoursSeen.size).toBeGreaterThanOrEqual(12);

    // Heatmap for a scored place has quietestHours
    const samplePlaceReports = db.crowdReports.filter((c) => c.placeId === db.places[0].id);
    const heatmap = buildPlaceHeatmap(samplePlaceReports);
    expect(heatmap.quietestHours.length).toBeGreaterThan(0);
  });

  test("enforces unique IDs, unique (placeId, userId) reviews, demo auth accounts, and zero em-dashes", () => {
    const db = createInitialMockDatabase(fixedNow);

    expect(db.currentUserId).toBeNull();

    const userAccount = db.users.find((u) => u.email === "mahasiswa@example.com");
    const adminAccount = db.users.find((u) => u.email === "admin@tanggaltua.id");
    expect(userAccount).toBeDefined();
    expect(userAccount?.role).toBe("user");
    expect(userAccount?.isBanned).toBe(false);
    expect(userAccount?.passwordHash).toBe(hashMockPassword("password123"));

    expect(adminAccount).toBeDefined();
    expect(adminAccount?.role).toBe("admin");
    expect(adminAccount?.isBanned).toBe(false);
    expect(adminAccount?.passwordHash).toBe(hashMockPassword("password123"));
    expect(hashMockPassword("password123")).not.toBe("password123");
    expect(hashMockPassword("password123")).toBe(hashMockPassword("password123"));
    expect(hashMockPassword("other")).not.toBe(hashMockPassword("password123"));

    const checkUniqueIds = (items: { id: string }[]) => {
      const ids = items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
    };
    checkUniqueIds(db.users);
    checkUniqueIds(db.places);
    checkUniqueIds(db.menuItems);
    checkUniqueIds(db.priceEntries);
    checkUniqueIds(db.reviews);
    checkUniqueIds(db.crowdReports);
    checkUniqueIds(db.moderationReports);

    const reviewPairs = new Set<string>();
    for (const r of db.reviews) {
      expect(r.isSeed).toBe(true);
      expect(Number.isInteger(r.portionRating) && r.portionRating >= 1 && r.portionRating <= 5).toBe(true);
      expect(Number.isInteger(r.tasteRating) && r.tasteRating >= 1 && r.tasteRating <= 5).toBe(true);
      expect(
        Number.isInteger(r.cleanlinessRating) &&
          r.cleanlinessRating >= 1 &&
          r.cleanlinessRating <= 5
      ).toBe(true);
      const pairKey = `${r.placeId}:${r.userId}`;
      expect(reviewPairs.has(pairKey)).toBe(false);
      reviewPairs.add(pairKey);
    }

    // Zero em-dash characters anywhere in seeded text fields (R-02)
    const textsToCheck: string[] = [];
    for (const p of db.places) {
      textsToCheck.push(p.name, p.address, p.openingHours);
    }
    for (const m of db.menuItems) {
      textsToCheck.push(m.name);
    }
    for (const r of db.reviews) {
      if (r.comment) textsToCheck.push(r.comment);
    }
    for (const text of textsToCheck) {
      expect(text).not.toContain("\u2014");
    }
  });
});
