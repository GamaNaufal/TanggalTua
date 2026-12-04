import {
  TEMBALANG_ZONES,
  PLACE_CATEGORIES,
  MENU_CATEGORIES,
  UNDIP_GATE_COORDS,
  PRICE_BOUNDS,
  RATE_LIMITS,
  VFM_CONFIG,
  CROWD_CONFIG,
} from "@/lib/domain/constants";

test("pins PRD zones, coordinates, price bounds, VfM, and crowd thresholds", () => {
  expect(TEMBALANG_ZONES).toEqual([
    "Banjarsari",
    "Gondang",
    "Baskoro",
    "Sirojudin",
    "Bulusan",
    "Timoho",
    "Mulawarman / Ngesrep",
    "Area Kampus / Jatisari",
  ]);
  expect(PLACE_CATEGORIES).toEqual([
    "Warteg",
    "Ayam/Penyetan",
    "Nasi Goreng/Mie",
    "Soto/Bakso/Berkuah",
    "Warmindo/Burjo",
    "Kantin/Kafe Mahasiswa",
    "Lainnya",
  ]);
  expect(MENU_CATEGORIES).toEqual(["main", "side", "drink", "package"]);
  expect(UNDIP_GATE_COORDS).toEqual({ lat: -7.0504, lng: 110.4384 });
  expect(PRICE_BOUNDS).toEqual({ min: 2000, max: 150000, anomalyDeviationRatio: 0.5 });
  expect(RATE_LIMITS).toEqual({
    priceMaxPerHour: 10,
    duplicatePriceHours: 24,
    crowdCooldownMinutes: 60,
    reviewMaxCommentLength: 500,
  });
  expect(VFM_CONFIG.minReviews).toBe(3);
  expect(VFM_CONFIG.qualityWeights).toEqual({ portion: 0.5, taste: 0.3, cleanliness: 0.2 });
  expect(VFM_CONFIG.scoreWeights).toEqual({ quality: 0.6, affordability: 0.4 });
  expect(VFM_CONFIG.affordabilityRange).toEqual({ minPrice: 10000, maxPrice: 35000 });
  expect(CROWD_CONFIG).toEqual({
    liveWindowMinutes: 90,
    minHistoricalSamples: 2,
    sepiMax: 1.67,
    sedangMax: 2.33,
    hoursRange: { start: 6, end: 23 },
  });
});
