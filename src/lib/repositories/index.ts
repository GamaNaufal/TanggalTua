import { getDataBackendMode } from "@/lib/config/env";
import type { RepositoryBundle } from "./interfaces";
import { createMockRepositories } from "./mock/adapters";
import { createSupabaseRepositories } from "./supabase";

export * from "./interfaces";
export { createMockRepositories } from "./mock/adapters";
export { createSupabaseRepositories } from "./supabase";

export function createRepositories(): RepositoryBundle {
  return getDataBackendMode() === "supabase"
    ? createSupabaseRepositories()
    : createMockRepositories();
}

let cachedRepositories: RepositoryBundle | null = null;

function getRepositories(): RepositoryBundle {
  if (!cachedRepositories) {
    cachedRepositories = createRepositories();
  }
  return cachedRepositories;
}

export const repositories: RepositoryBundle = {
  auth: {
    getSession: async () => getRepositories().auth.getSession(),
    signUp: async (input) => getRepositories().auth.signUp(input),
    signIn: async (input) => getRepositories().auth.signIn(input),
    signOut: async () => getRepositories().auth.signOut(),
    getMyContributions: async () => getRepositories().auth.getMyContributions(),
    subscribe: (listener) => getRepositories().auth.subscribe(listener),
  },
  place: {
    listPlaces: async (filters) => getRepositories().place.listPlaces(filters),
    getPlaceDetail: async (id, userCoords) =>
      getRepositories().place.getPlaceDetail(id, userCoords),
    suggestPlace: async (input) => getRepositories().place.suggestPlace(input),
  },
  price: {
    submitPrice: async (input) => getRepositories().price.submitPrice(input),
    getPriceHistory: async (menuItemId) =>
      getRepositories().price.getPriceHistory(menuItemId),
  },
  review: {
    listPublicReviews: async (placeId) =>
      getRepositories().review.listPublicReviews(placeId),
    upsertReview: async (input) => getRepositories().review.upsertReview(input),
    reportContent: async (input) =>
      getRepositories().review.reportContent(input),
  },
  crowd: {
    submitCrowdReport: async (input) =>
      getRepositories().crowd.submitCrowdReport(input),
    getPlaceCrowdSummary: async (placeId) =>
      getRepositories().crowd.getPlaceCrowdSummary(placeId),
  },
  analytics: {
    getAreaPriceStats: async (filter) =>
      getRepositories().analytics.getAreaPriceStats(filter),
    getGlobalHeatmap: async (filter) =>
      getRepositories().analytics.getGlobalHeatmap(filter),
    getPriceTrends: async (range, zone) =>
      getRepositories().analytics.getPriceTrends(range, zone),
    getBestUnderBudget: async (maxBudget, filter) =>
      getRepositories().analytics.getBestUnderBudget(maxBudget, filter),
  },
  admin: {
    getModerationQueue: async () => getRepositories().admin.getModerationQueue(),
    resolvePlace: async (id, decision, patch) =>
      getRepositories().admin.resolvePlace(id, decision, patch),
    updateActivePlace: async (id, patch) =>
      getRepositories().admin.updateActivePlace(id, patch),
    resolvePriceFlag: async (id, decision) =>
      getRepositories().admin.resolvePriceFlag(id, decision),
    resolveReview: async (id, decision) =>
      getRepositories().admin.resolveReview(id, decision),
    mergeMenuItem: async (sourceId, targetId) =>
      getRepositories().admin.mergeMenuItem(sourceId, targetId),
    hideMenuItem: async (id, reason) =>
      getRepositories().admin.hideMenuItem(id, reason),
    setUserBan: async (userId, banned, hideExistingContent) =>
      getRepositories().admin.setUserBan(userId, banned, hideExistingContent),
    getTrialMetrics: async () => getRepositories().admin.getTrialMetrics(),
  },
  resetMockDatabase: async () => getRepositories().resetMockDatabase(),
};
