import {
  validatePriceSubmission,
  validateCrowdSubmission,
  validateReviewInput,
  sanitizeRedirectPath,
} from "@/lib/domain/validation";
import type { CrowdReport, PriceEntry } from "@/lib/domain/types";

const now = new Date("2026-12-04T08:00:00.000Z");

test("rejects prices outside Rp 2.000 - Rp 150.000 and non-finite/non-integer prices", () => {
  expect(
    validatePriceSubmission({
      price: 1999,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: [],
      now,
    })
  ).toMatchObject({ ok: false, code: "PRICE_OUT_OF_RANGE" });

  expect(
    validatePriceSubmission({
      price: 150001,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: [],
      now,
    })
  ).toMatchObject({ ok: false, code: "PRICE_OUT_OF_RANGE" });

  for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 12500.5]) {
    expect(
      validatePriceSubmission({
        price: invalid,
        menuItemId: "m1",
        userId: "u1",
        menuEntries: [],
        recentUserEntries: [],
        now,
      })
    ).toMatchObject({ ok: false, code: "PRICE_OUT_OF_RANGE" });
  }

  expect(
    validatePriceSubmission({
      price: 2000,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: [],
      now,
    })
  ).toEqual({ ok: true, status: "active" });

  expect(
    validatePriceSubmission({
      price: 150000,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: [],
      now,
    })
  ).toEqual({ ok: true, status: "active" });
});

test("ignores rejected/flagged history for baseline and skips anomaly check under 2 active entries", () => {
  const onlyOneActivePlusRejected: PriceEntry[] = [
    { id: "p1", menuItemId: "m1", placeId: "pl1", userId: "u2", price: 12000, status: "active", isSeed: false, createdAt: "2026-12-01T00:00:00.000Z" },
    { id: "p2", menuItemId: "m1", placeId: "pl1", userId: "u3", price: 1000, status: "rejected", isSeed: false, createdAt: "2026-12-02T00:00:00.000Z" },
    { id: "p3", menuItemId: "m1", placeId: "pl1", userId: "u4", price: 50000, status: "flagged", isSeed: false, createdAt: "2026-12-03T00:00:00.000Z" },
  ];
  const res = validatePriceSubmission({
    price: 25000,
    menuItemId: "m1",
    userId: "u1",
    menuEntries: onlyOneActivePlusRejected,
    recentUserEntries: [],
    now,
  });
  expect(res).toEqual({ ok: true, status: "active" });
});

test("flags > 50% deviation from median of last 3 active entries (newest-first) and allows exact 50%", () => {
  const prior: PriceEntry[] = [
    { id: "old", menuItemId: "m1", placeId: "pl1", userId: "u9", price: 50000, status: "active", isSeed: false, createdAt: "2026-11-01T00:00:00.000Z" },
    { id: "other", menuItemId: "m_other", placeId: "pl1", userId: "u8", price: 50000, status: "active", isSeed: false, createdAt: "2026-12-03T12:00:00.000Z" },
    ...[10000, 11000, 12000].map((price, idx) => ({
      id: `p${idx}`,
      menuItemId: "m1",
      placeId: "pl1",
      userId: `u${idx + 2}`,
      price,
      status: "active" as const,
      isSeed: false,
      createdAt: `2026-12-0${idx + 1}T00:00:00.000Z`,
    })),
  ];

  // Median of last 3 active entries for m1 ([10000, 11000, 12000]) is 11000.
  // Exact +50% (16500) is NOT > 50% deviation, so status stays active.
  expect(
    validatePriceSubmission({
      price: 16500,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: prior,
      recentUserEntries: [],
      now,
    })
  ).toEqual({ ok: true, status: "active" });

  // Exact -50% (5500) is NOT > 50% deviation, so status stays active.
  expect(
    validatePriceSubmission({
      price: 5500,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: prior,
      recentUserEntries: [],
      now,
    })
  ).toEqual({ ok: true, status: "active" });

  const res = validatePriceSubmission({
    price: 17000,
    menuItemId: "m1",
    userId: "u1",
    menuEntries: prior,
    recentUserEntries: [],
    now,
  });
  expect(res).toMatchObject({ ok: true, status: "flagged" });
});

test("enforces 24h identical price duplicate check and 10 entries/hour rate limit", () => {
  const sameWithin24h: PriceEntry = {
    id: "p1",
    menuItemId: "m1",
    placeId: "pl1",
    userId: "u1",
    price: 12000,
    status: "active",
    isSeed: false,
    createdAt: "2026-12-04T01:00:00.000Z",
  };
  expect(
    validatePriceSubmission({
      price: 12000,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [sameWithin24h],
      recentUserEntries: [sameWithin24h],
      now,
    })
  ).toMatchObject({ ok: false, code: "DUPLICATE_PRICE_24H" });

  // Exactly 24h earlier is allowed
  const exact24hAgo: PriceEntry = {
    ...sameWithin24h,
    id: "p_exact24h",
    createdAt: "2026-12-03T08:00:00.000Z",
  };
  expect(
    validatePriceSubmission({
      price: 12000,
      menuItemId: "m1",
      userId: "u1",
      menuEntries: [exact24hAgo],
      recentUserEntries: [exact24hAgo],
      now,
    })
  ).toEqual({ ok: true, status: "active" });

  const tenRecent: PriceEntry[] = Array.from({ length: 10 }, (_, i) => ({
    ...sameWithin24h,
    id: `r${i}`,
    menuItemId: `other${i}`,
    createdAt: "2026-12-04T07:30:00.000Z",
  }));
  expect(
    validatePriceSubmission({
      price: 15000,
      menuItemId: "m2",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: tenRecent,
      now,
    })
  ).toMatchObject({ ok: false, code: "RATE_LIMIT_PRICE" });

  // If 1 of the 10 entries is exactly 1 hour old, only 9 are within the 1h window -> allowed
  const nineWithinHourPlusOneExactHour = [
    ...tenRecent.slice(0, 9),
    { ...tenRecent[9], createdAt: "2026-12-04T07:00:00.000Z" },
  ];
  expect(
    validatePriceSubmission({
      price: 15000,
      menuItemId: "m2",
      userId: "u1",
      menuEntries: [],
      recentUserEntries: nineWithinHourPlusOneExactHour,
      now,
    })
  ).toEqual({ ok: true, status: "active" });
});

test("validates crowd 60m cooldown, review ranges/length, and safe redirects", () => {
  const recentCrowd: CrowdReport = {
    id: "c1",
    placeId: "pl1",
    userId: "u1",
    level: 2,
    isSeed: false,
    reportedAt: "2026-12-04T07:15:00.000Z",
  };

  expect(
    validateCrowdSubmission({
      level: 1,
      placeId: "pl1",
      userId: "u1",
      recentUserCrowdReports: [recentCrowd],
      now,
    })
  ).toMatchObject({ ok: false, code: "RATE_LIMIT_CROWD" });

  // Exact 60m boundary is allowed
  expect(
    validateCrowdSubmission({
      level: 3,
      placeId: "pl1",
      userId: "u1",
      recentUserCrowdReports: [{ ...recentCrowd, reportedAt: "2026-12-04T07:00:00.000Z" }],
      now,
    })
  ).toEqual({ ok: true });

  // Different placeId is allowed
  expect(
    validateCrowdSubmission({
      level: 2,
      placeId: "pl2",
      userId: "u1",
      recentUserCrowdReports: [recentCrowd],
      now,
    })
  ).toEqual({ ok: true });

  // Invalid crowd level
  expect(
    validateCrowdSubmission({
      level: 4,
      placeId: "pl1",
      userId: "u1",
      recentUserCrowdReports: [],
      now,
    })
  ).toMatchObject({ ok: false });

  expect(
    validateReviewInput({ portionRating: 5, tasteRating: 4, cleanlinessRating: 4, comment: "a".repeat(501) })
  ).toMatchObject({ ok: false });
  expect(
    validateReviewInput({ portionRating: 1, tasteRating: 5, cleanlinessRating: 3, comment: "a".repeat(500) })
  ).toEqual({ ok: true });
  expect(
    validateReviewInput({ portionRating: 0, tasteRating: 4, cleanlinessRating: 4 })
  ).toMatchObject({ ok: false });

  expect(sanitizeRedirectPath("/tempat/123?tab=menu")).toBe("/tempat/123?tab=menu");
  expect(sanitizeRedirectPath("//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
  expect(sanitizeRedirectPath("http://evil.com")).toBe("/");
  expect(sanitizeRedirectPath("\\evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/\t/evil.com")).toBe("/");
  expect(sanitizeRedirectPath("/\u000b/evil.com")).toBe("/");
  expect(sanitizeRedirectPath("tempat/123")).toBe("/");
  expect(sanitizeRedirectPath("")).toBe("/");
  expect(sanitizeRedirectPath(null)).toBe("/");
  expect(sanitizeRedirectPath(undefined)).toBe("/");
});
