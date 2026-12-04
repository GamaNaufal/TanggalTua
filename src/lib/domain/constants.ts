import type {
  Coordinates,
  MenuCategory,
  PlaceCategory,
  TembalangZone,
} from "./types";

export const TEMBALANG_ZONES: readonly TembalangZone[] = [
  "Banjarsari",
  "Gondang",
  "Baskoro",
  "Sirojudin",
  "Bulusan",
  "Timoho",
  "Mulawarman / Ngesrep",
  "Area Kampus / Jatisari",
] as const;

export const PLACE_CATEGORIES: readonly PlaceCategory[] = [
  "Warteg",
  "Ayam/Penyetan",
  "Nasi Goreng/Mie",
  "Soto/Bakso/Berkuah",
  "Warmindo/Burjo",
  "Kantin/Kafe Mahasiswa",
  "Lainnya",
] as const;

export const MENU_CATEGORIES: readonly MenuCategory[] = [
  "main",
  "side",
  "drink",
  "package",
] as const;

export const MENU_CATEGORY_LABELS: Record<MenuCategory, string> = {
  main: "Makanan Utama",
  side: "Lauk/Tambahan",
  drink: "Minuman",
  package: "Paket Hemat",
};

export const UNDIP_GATE_COORDS: Coordinates = {
  lat: -7.0504,
  lng: 110.4384,
};

export const PRICE_BOUNDS = {
  min: 2000,
  max: 150000,
  anomalyDeviationRatio: 0.5,
} as const;

export const RATE_LIMITS = {
  priceMaxPerHour: 10,
  duplicatePriceHours: 24,
  crowdCooldownMinutes: 60,
  reviewMaxCommentLength: 500,
} as const;

export const VFM_CONFIG = {
  minReviews: 3,
  qualityWeights: {
    portion: 0.5,
    taste: 0.3,
    cleanliness: 0.2,
  },
  scoreWeights: {
    quality: 0.6,
    affordability: 0.4,
  },
  affordabilityRange: {
    minPrice: 10000,
    maxPrice: 35000,
  },
} as const;

export const CROWD_CONFIG = {
  liveWindowMinutes: 90,
  minHistoricalSamples: 2,
  sepiMax: 1.67,
  sedangMax: 2.33,
  hoursRange: {
    start: 6,
    end: 23,
  },
} as const;
