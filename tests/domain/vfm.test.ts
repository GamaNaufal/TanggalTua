import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";
import type { MenuItem, PriceEntry, Review } from "@/lib/domain/types";

function makeMenu(overrides: Partial<MenuItem> & { id: string }): MenuItem {
  return {
    placeId: "p1",
    name: "Menu",
    category: "main",
    status: "active",
    isSeed: false,
    createdBy: "u1",
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makePrice(
  overrides: Partial<PriceEntry> & { id: string; menuItemId: string; price: number }
): PriceEntry {
  return {
    placeId: "p1",
    userId: "u1",
    status: "active",
    isSeed: false,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeReview(overrides: Partial<Review> & { id: string }): Review {
  return {
    placeId: "p1",
    userId: "u1",
    portionRating: 5,
    tasteRating: 5,
    cleanlinessRating: 5,
    tags: [],
    status: "active",
    isSeed: false,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

test("returns null VfM under 3 active reviews or with zero active prices", () => {
  const twoReviews = [
    makeReview({ id: "r1", userId: "u1" }),
    makeReview({ id: "r2", userId: "u2" }),
  ];
  expect(computeVfmScore(twoReviews, 10000)).toEqual({
    vfmScore: null,
    avgPortion: 5,
    avgTaste: 5,
    avgCleanliness: 5,
    reviewCount: 2,
  });

  const threeReviews = [...twoReviews, makeReview({ id: "r3", userId: "u3" })];
  expect(computeVfmScore(threeReviews, null).vfmScore).toBeNull();
  expect(computeVfmScore(threeReviews, Number.NaN).vfmScore).toBeNull();
  expect(computeVfmScore(threeReviews, Number.POSITIVE_INFINITY).vfmScore).toBeNull();
});

test("uses main/package median, ignores flagged/rejected prices, and falls back to all active menus", () => {
  const menus = [
    makeMenu({ id: "m1", name: "Es Teh", category: "drink", createdAt: "" }),
    makeMenu({ id: "m2", name: "Nasi Ayam", category: "main", createdAt: "" }),
  ];
  const inactivePrices = [
    makePrice({
      id: "pe0",
      menuItemId: "m2",
      price: 50000,
      status: "flagged",
      createdAt: "2026-12-01T00:00:00Z",
    }),
    makePrice({
      id: "pe0b",
      menuItemId: "m1",
      price: 2000,
      status: "rejected",
      createdAt: "2026-12-01T00:00:00Z",
    }),
  ];
  expect(computeRepresentativePrice(menus, inactivePrices)).toBeNull();

  const prices = [
    ...inactivePrices,
    makePrice({
      id: "pe1",
      menuItemId: "m1",
      price: 3000,
      status: "active",
      createdAt: "2026-12-01T00:00:00Z",
    }),
    makePrice({
      id: "pe2",
      menuItemId: "m2",
      price: 15000,
      status: "active",
      createdAt: "2026-12-01T00:00:00Z",
    }),
  ];
  expect(computeRepresentativePrice(menus, prices)).toBe(15000);
  expect(computeRepresentativePrice([menus[0]], [prices[2]])).toBe(3000);
});

test("calculates exact PRD VfM formula with portion weight 50%", () => {
  const reviews = [1, 2, 3].map((i) =>
    makeReview({
      id: `r${i}`,
      userId: `u${i}`,
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 3,
      createdAt: "",
      updatedAt: "",
    })
  );
  // Q = (0.5*5 + 0.3*4 + 0.2*3)/5 = 4.3/5 = 0.86
  // A at 22500 = (35000 - 22500) / 25000 = 0.50
  // VfM = round((0.6*0.86 + 0.4*0.50)*100) = round(71.6) = 72
  expect(computeVfmScore(reviews, 22500).vfmScore).toBe(72);
});

test("handles affordability clamp boundaries (10000 and 35000) and non-active review filtering", () => {
  const reviews = [
    makeReview({ id: "r1", userId: "u1", portionRating: 5, tasteRating: 5, cleanlinessRating: 5 }),
    makeReview({ id: "r2", userId: "u2", portionRating: 5, tasteRating: 5, cleanlinessRating: 5 }),
    makeReview({ id: "r3", userId: "u3", portionRating: 5, tasteRating: 5, cleanlinessRating: 5 }),
    makeReview({
      id: "r4",
      userId: "u4",
      portionRating: 1,
      tasteRating: 1,
      cleanlinessRating: 1,
      status: "rejected",
    }),
    makeReview({
      id: "r5",
      userId: "u5",
      portionRating: 1,
      tasteRating: 1,
      cleanlinessRating: 1,
      status: "flagged",
    }),
  ];

  // Q = 1.0, A(10000) = 1.0 -> 100
  expect(computeVfmScore(reviews, 10000)).toEqual({
    vfmScore: 100,
    avgPortion: 5,
    avgTaste: 5,
    avgCleanliness: 5,
    reviewCount: 3,
  });
  expect(computeVfmScore(reviews, 5000).vfmScore).toBe(100);

  // Q = 1.0, A(35000) = 0.0 -> 60
  expect(computeVfmScore(reviews, 35000).vfmScore).toBe(60);
  expect(computeVfmScore(reviews, 50000).vfmScore).toBe(60);

  // Empty or all-inactive reviews
  expect(computeVfmScore([], 10000)).toEqual({
    vfmScore: null,
    avgPortion: null,
    avgTaste: null,
    avgCleanliness: null,
    reviewCount: 0,
  });
  expect(computeVfmScore([reviews[3], reviews[4]], 10000)).toEqual({
    vfmScore: null,
    avgPortion: null,
    avgTaste: null,
    avgCleanliness: null,
    reviewCount: 0,
  });
});

test("resolves newest active price per menu item, ignores non-active menus, and computes even medians", () => {
  const menus = [
    makeMenu({ id: "m1", category: "main", status: "active" }),
    makeMenu({ id: "m2", category: "package", status: "active" }),
    makeMenu({ id: "m3", category: "main", status: "merged" }),
    makeMenu({ id: "m4", category: "main", status: "rejected" }),
  ];

  const prices = [
    // Older price for m1 should lose to newer price
    makePrice({ id: "p1", menuItemId: "m1", price: 20000, createdAt: "2026-12-01T01:00:00Z" }),
    makePrice({ id: "p2", menuItemId: "m1", price: 12000, createdAt: "2026-12-02T01:00:00Z" }),
    // Same timestamp tie for m2: later entry wins deterministically
    makePrice({ id: "p3", menuItemId: "m2", price: 14000, createdAt: "2026-12-02T01:00:00Z" }),
    makePrice({ id: "p4", menuItemId: "m2", price: 16000, createdAt: "2026-12-02T01:00:00Z" }),
    // Prices for inactive menus must be ignored
    makePrice({ id: "p5", menuItemId: "m3", price: 90000, createdAt: "2026-12-03T01:00:00Z" }),
    makePrice({ id: "p6", menuItemId: "m4", price: 80000, createdAt: "2026-12-03T01:00:00Z" }),
    // Invalid date loses to valid date
    makePrice({ id: "p7", menuItemId: "m1", price: 99000, createdAt: "invalid-date" }),
  ];

  // m1 latest = 12000, m2 latest = 16000 -> median = 14000
  expect(computeRepresentativePrice(menus, prices)).toBe(14000);
  expect(computeRepresentativePrice([], [])).toBeNull();
});
