import type {
  AreaPriceStat,
  BudgetRecommendation,
  Coordinates,
  CrowdLevel,
  CrowdSummary,
  EntryStatus,
  HeatmapCell,
  MenuCategory,
  MenuItem,
  ModerationReport,
  Place,
  PlaceCategory,
  PlaceFilterInput,
  PlaceStatus,
  PriceEntry,
  PriceTrendPoint,
  Profile,
  PublicPlaceDetail,
  PublicPlaceSummary,
  PublicPricePoint,
  PublicReview,
  ReportTargetType,
  Review,
  TembalangZone,
  TrialMetrics,
} from "@/lib/domain/types";

export interface SignUpInput {
  email: string;
  password: string;
  captchaToken?: string;
}

export interface SignInInput {
  email: string;
  password: string;
  captchaToken?: string;
}

export interface MyPriceContribution {
  id: string;
  placeId: string;
  placeName: string;
  menuItemId: string;
  menuName: string;
  price: number;
  status: EntryStatus;
  flagReason?: string;
  createdAt: string;
}

export interface MyReviewContribution {
  id: string;
  placeId: string;
  placeName: string;
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string;
  tags: string[];
  status: EntryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MyPlaceSuggestion {
  id: string;
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  status: PlaceStatus;
  createdAt: string;
}

export interface MyContributions {
  prices: MyPriceContribution[];
  reviews: MyReviewContribution[];
  suggestedPlaces: MyPlaceSuggestion[];
}

export interface AuthRepository {
  getSession(): Promise<Profile | null>;
  signUp(input: SignUpInput): Promise<Profile>;
  signIn(input: SignInInput): Promise<Profile>;
  signOut(): Promise<void>;
  getMyContributions(): Promise<MyContributions>;
  subscribe(listener: () => void): () => void;
}

export interface SuggestPlaceInput {
  name: string;
  category: PlaceCategory;
  zone: TembalangZone;
  address: string;
  lat: number;
  lng: number;
  openingHours: string;
  initialMenuName: string;
  initialMenuCategory: MenuCategory;
  initialPrice: number;
}

export interface SuggestPlaceResult {
  place: Place;
  menuItem: MenuItem;
  priceEntry: PriceEntry;
}

export interface PlaceRepository {
  listPlaces(filters?: PlaceFilterInput): Promise<PublicPlaceSummary[]>;
  getPlaceDetail(id: string, userCoords?: Coordinates | null): Promise<PublicPlaceDetail | null>;
  suggestPlace(input: SuggestPlaceInput): Promise<SuggestPlaceResult>;
}

export interface SubmitPriceInput {
  placeId: string;
  menuItemId?: string;
  menuName?: string;
  menuCategory?: MenuCategory;
  price: number;
}

export interface SubmitPriceResult {
  menuItem: MenuItem;
  priceEntry: PriceEntry;
}

export interface PriceRepository {
  submitPrice(input: SubmitPriceInput): Promise<SubmitPriceResult>;
  getPriceHistory(menuItemId: string): Promise<PublicPricePoint[]>;
}

export interface UpsertReviewInput {
  placeId: string;
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string;
  tags?: string[];
}

export interface ReportContentInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
}

export interface ReviewRepository {
  listPublicReviews(placeId: string): Promise<PublicReview[]>;
  upsertReview(input: UpsertReviewInput): Promise<PublicReview>;
  reportContent(input: ReportContentInput): Promise<ModerationReport>;
}

export interface SubmitCrowdReportInput {
  placeId: string;
  level: CrowdLevel;
}

export interface CrowdRepository {
  submitCrowdReport(input: SubmitCrowdReportInput): Promise<CrowdSummary>;
  getPlaceCrowdSummary(placeId: string): Promise<CrowdSummary>;
}

export type AnalyticsTimeRange = "30d" | "90d" | "all";

export interface AnalyticsFilterInput {
  range?: AnalyticsTimeRange;
  zone?: TembalangZone | null;
}

export interface PriceRiser {
  placeId: string;
  placeName: string;
  zone: TembalangZone;
  menuItemId: string;
  menuName: string;
  previousPrice: number;
  latestPrice: number;
  changeAmount: number;
  changePercent: number;
}

export interface PriceTrendsResult {
  points: PriceTrendPoint[];
  topRisers: PriceRiser[];
}

export interface BestUnderBudgetFilter {
  zone?: TembalangZone | null;
  limit?: number;
}

export interface AnalyticsRepository {
  getAreaPriceStats(filter?: AnalyticsFilterInput): Promise<AreaPriceStat[]>;
  getGlobalHeatmap(filter?: AnalyticsFilterInput): Promise<{
    cells: HeatmapCell[];
    quietestHours: number[];
  }>;
  getPriceTrends(range?: AnalyticsTimeRange, zone?: TembalangZone | null): Promise<PriceTrendsResult>;
  getBestUnderBudget(
    maxBudget: number,
    filter?: BestUnderBudgetFilter
  ): Promise<BudgetRecommendation[]>;
}

export interface UpdatePlacePatch {
  name?: string;
  category?: PlaceCategory;
  zone?: TembalangZone;
  address?: string;
  lat?: number;
  lng?: number;
  openingHours?: string;
}

export interface UpdateActivePlacePatch extends UpdatePlacePatch {
  status?: "active" | "closed";
}

export interface AdminFlaggedPriceItem {
  entry: PriceEntry;
  placeName: string;
  menuName: string;
  userEmail: string;
}

export interface AdminModerationReportItem {
  report: ModerationReport;
  targetLabel: string;
  targetStatus: string;
  reporterEmail: string;
}

export interface AdminReviewItem {
  review: Review;
  placeName: string;
  userEmail: string;
}

export interface AdminMenuItem {
  menu: MenuItem;
  placeName: string;
  priceCount: number;
  latestPrice: number | null;
}

export interface ModerationQueue {
  pendingPlaces: Place[];
  activePlaces: Place[];
  flaggedPrices: AdminFlaggedPriceItem[];
  openReports: AdminModerationReportItem[];
  activeReviews: AdminReviewItem[];
  activeMenus: AdminMenuItem[];
  users: Profile[];
}

export interface AdminRepository {
  getModerationQueue(): Promise<ModerationQueue>;
  resolvePlace(
    id: string,
    decision: "active" | "rejected",
    patch?: UpdatePlacePatch
  ): Promise<Place>;
  updateActivePlace(id: string, patch: UpdateActivePlacePatch): Promise<Place>;
  resolvePriceFlag(id: string, decision: "active" | "rejected"): Promise<PriceEntry>;
  resolveReview(id: string, decision: "active" | "rejected"): Promise<Review>;
  mergeMenuItem(sourceId: string, targetId: string): Promise<MenuItem>;
  hideMenuItem(id: string, reason?: string): Promise<MenuItem>;
  setUserBan(userId: string, banned: boolean, hideExistingContent: boolean): Promise<Profile>;
  getTrialMetrics(): Promise<TrialMetrics>;
}

export interface RepositoryBundle {
  auth: AuthRepository;
  place: PlaceRepository;
  price: PriceRepository;
  review: ReviewRepository;
  crowd: CrowdRepository;
  analytics: AnalyticsRepository;
  admin: AdminRepository;
  resetMockDatabase(): Promise<void>;
}
