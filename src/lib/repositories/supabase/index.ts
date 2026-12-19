import type { RepositoryBundle } from "@/lib/repositories/interfaces";
import { getSupabaseClient } from "@/lib/supabase/client";
import { createSupabaseAdminRepository } from "./admin";
import { createSupabaseAnalyticsRepository } from "./analytics";
import { createSupabaseAuthRepository } from "./auth";
import { createSupabaseCrowdRepository } from "./crowd";
import type { SupabaseClientProvider } from "./mappers";
import { createSupabasePlaceRepository } from "./places";
import { createSupabasePriceRepository } from "./prices";
import { createSupabaseReviewRepository } from "./reviews";

export { createSupabaseAdminRepository } from "./admin";
export { createSupabaseAnalyticsRepository } from "./analytics";
export { createSupabaseAuthRepository } from "./auth";
export { createSupabaseCrowdRepository } from "./crowd";
export type { SupabaseClientProvider } from "./mappers";
export { createSupabasePlaceRepository } from "./places";
export { createSupabasePriceRepository } from "./prices";
export { createSupabaseReviewRepository } from "./reviews";

export function createSupabaseRepositories(
  getClient: SupabaseClientProvider = getSupabaseClient,
): RepositoryBundle {
  return {
    auth: createSupabaseAuthRepository(getClient),
    place: createSupabasePlaceRepository(getClient),
    price: createSupabasePriceRepository(getClient),
    review: createSupabaseReviewRepository(getClient),
    crowd: createSupabaseCrowdRepository(getClient),
    analytics: createSupabaseAnalyticsRepository(getClient),
    admin: createSupabaseAdminRepository(getClient),
    async resetMockDatabase() {
      throw new Error("Reset data simulasi tidak tersedia pada mode Supabase.");
    },
  };
}
