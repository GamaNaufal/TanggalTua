/**
 * Core domain types and public DTO contracts for TanggalTua.
 * Mirrors PRD Sections 5 & 7.1 while keeping PII (`userId`, `email`) out of public DTOs.
 */

export interface Coordinates {
  lat: number;
  lng: number;
}

export type TembalangZone =
  | "Banjarsari"
  | "Gondang"
  | "Baskoro"
  | "Sirojudin"
  | "Bulusan"
  | "Timoho"
  | "Mulawarman / Ngesrep"
  | "Area Kampus / Jatisari";

export type PlaceCategory =
  | "Warteg"
  | "Ayam/Penyetan"
  | "Nasi Goreng/Mie"
  | "Soto/Bakso/Berkuah"
  | "Warmindo/Burjo"
  | "Kantin/Kafe Mahasiswa"
  | "Lainnya";

export type MenuCategory = "main" | "side" | "drink" | "package";

export type CrowdLevel = 1 | 2 | 3;

export type CrowdLabel = "sepi" | "sedang" | "ramai" | "unknown";

export type CrowdSource = "live" | "historical" | "none";

export type PlaceStatus = "pending" | "active" | "rejected" | "closed";

export type MenuStatus = "active" | "merged" | "rejected";

export type EntryStatus = "active" | "flagged" | "rejected";

export type ReportTargetType = "place" | "menu_item" | "price_entry" | "review";

export interface Profile {
  id: string;
  email: string;
  role: "user" | "admin";
  isBanned: boolean;
  createdAt: string;
}

export interface MockUserRecord extends Profile {
  passwordHash: string;
}

export interface Place {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  openingHours: string;
  status: PlaceStatus;
  isSeed: boolean;
  createdBy: string;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  placeId: string;
  name: string;
  category: MenuCategory;
  status: MenuStatus;
  mergedIntoId?: string | null;
  isSeed: boolean;
  createdBy: string;
  createdAt: string;
}

export interface PriceEntry {
  id: string;
  menuItemId: string;
  placeId: string;
  userId: string;
  price: number;
  status: EntryStatus;
  flagReason?: string;
  isSeed: boolean;
  createdAt: string;
}

export interface Review {
  id: string;
  placeId: string;
  userId: string;
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string;
  tags: string[];
  status: EntryStatus;
  isSeed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrowdReport {
  id: string;
  placeId: string;
  userId: string;
  level: CrowdLevel;
  isSeed: boolean;
  reportedAt: string;
}

export interface ModerationReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reporterId: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  resolvedBy?: string;
  createdAt: string;
}

export interface PublicReview {
  id: string;
  placeId: string;
  authorLabel: "Mahasiswa Undip";
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  isOwn?: boolean;
}

export interface PublicPricePoint {
  id: string;
  price: number;
  createdAt: string;
}

export interface PublicMenuItem {
  id: string;
  placeId: string;
  name: string;
  category: MenuCategory;
  latestPrice: number;
  latestUpdatedAt: string;
  history: PublicPricePoint[];
}

export interface CrowdSummary {
  level: CrowdLabel;
  source: CrowdSource;
  lastReportedAt?: string;
  sampleCount: number;
}

export interface HeatmapCell {
  dayOfWeek: number;
  hour: number;
  avgLevel: number | null;
  sampleCount: number;
}

export interface PublicPlaceSummary {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  openingHours: string;
  status: PlaceStatus;
  distanceMeters: number;
  vfmScore: number | null;
  reviewCount: number;
  avgPortion: number | null;
  avgTaste: number | null;
  avgCleanliness: number | null;
  cheapestMainPrice: number | null;
  representativePrice: number | null;
  currentCrowd: CrowdSummary;
}

export type PublicPlaceDetail = PublicPlaceSummary & {
  menus: PublicMenuItem[];
  reviews: PublicReview[];
  heatmap: {
    cells: HeatmapCell[];
    quietestHours: number[];
  };
};

export interface AreaPriceStat {
  zone: TembalangZone;
  avgPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  placeCount: number;
  sampleCount: number;
}

export interface PriceTrendPoint {
  period: string;
  label: string;
  avgPrice: number;
  sampleCount: number;
}

export interface BudgetRecommendation {
  placeId: string;
  placeName: string;
  zone: TembalangZone;
  category: PlaceCategory;
  menuItemId: string;
  menuName: string;
  price: number;
  vfmScore: number | null;
  reviewCount: number;
}

export interface TrialMetrics {
  activePlaces: number;
  nonSeedPriceEntries: number;
  nonSeedReviews: number;
  nonSeedActiveUsers: number;
}

export type PlaceSortBy = "vfm" | "cheapest" | "nearest" | "portion";

export interface PlaceFilterInput {
  search?: string;
  maxBudget?: number | null;
  maxDistanceMeters?: number | null;
  zone?: TembalangZone | null;
  category?: PlaceCategory | null;
  minRating?: number | null;
  minPortionRating?: number | null;
  quietNow?: boolean;
  userCoords?: Coordinates | null;
  sortBy?: PlaceSortBy;
}

export type ValidationResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

export type PriceValidationResult =
  | { ok: true; status: "active" | "flagged"; flagReason?: string }
  | { ok: false; code: string; message: string };

export interface MockDatabaseState {
  users: MockUserRecord[];
  currentUserId: string | null;
  places: Place[];
  menuItems: MenuItem[];
  priceEntries: PriceEntry[];
  reviews: Review[];
  crowdReports: CrowdReport[];
  moderationReports: ModerationReport[];
}
