import {
  PLACE_CATEGORIES,
  PRICE_BOUNDS,
  TEMBALANG_ZONES,
} from "@/lib/domain/constants";
import { buildPlaceHeatmap, resolveCurrentCrowd } from "@/lib/domain/crowd";
import type {
  MenuItem,
  MockDatabaseState,
  ModerationReport,
  Place,
  PriceEntry,
  Profile,
  ReportTargetType,
  Review,
} from "@/lib/domain/types";
import {
  validateCrowdSubmission,
  validatePriceSubmission,
  validateReviewInput,
} from "@/lib/domain/validation";
import { hashMockPassword } from "@/lib/seed/tembalang";
import type {
  AdminFlaggedPriceItem,
  AdminMenuItem,
  AdminModerationReportItem,
  AdminRepository,
  AdminReviewItem,
  AnalyticsRepository,
  AuthRepository,
  CrowdRepository,
  ModerationQueue,
  MyContributions,
  PlaceRepository,
  PriceRepository,
  RepositoryBundle,
  ReviewRepository,
} from "@/lib/repositories/interfaces";
import {
  computeAreaPriceStats,
  computeBestUnderBudget,
  computeGlobalHeatmap,
  computePriceTrends,
} from "./analytics";
import {
  applyPlacePatch,
  assertValidMenuCategory,
  comparePlaceSummaries,
  computePlaceBundle,
  findCurrentUser,
  findEntityOrThrow,
  generateMockId,
  matchesPlaceFilters,
  requireActiveContributor,
  requireActivePlace,
  requireAdminUser,
  sortTimestampDesc,
  toPublicProfile,
  toPublicReview,
  validateCoordinates,
  validatePlacePatch,
} from "./projections";
import {
  createMockDatabaseStore,
  DEFAULT_MOCK_STORAGE_KEY,
  type MockDatabaseStore,
} from "./storage";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createAuthRepository(
  store: MockDatabaseStore,
  notifyAuthListeners: () => void,
  listeners: Set<() => void>
): AuthRepository {
  return {
    async getSession() {
      const db = store.load();
      const user = findCurrentUser(db);
      return user ? toPublicProfile(user) : null;
    },

    async signUp(input) {
      const email = input.email.trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) {
        throw new Error("Format email tidak valid.");
      }
      if (!input.password || input.password.length < 6) {
        throw new Error("Kata sandi minimal 6 karakter.");
      }

      const db = store.load();
      const duplicate = db.users.some((u) => u.email.toLowerCase() === email);
      if (duplicate) {
        throw new Error("Email sudah terdaftar. Silakan masuk dengan akun tersebut.");
      }

      const newUser = {
        id: generateMockId("user"),
        email,
        role: "user" as const,
        isBanned: false,
        passwordHash: hashMockPassword(input.password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(newUser);
      db.currentUserId = newUser.id;
      store.save(db);
      notifyAuthListeners();
      return toPublicProfile(newUser);
    },

    async signIn(input) {
      const email = input.email.trim().toLowerCase();
      const passwordHash = hashMockPassword(input.password);
      const db = store.load();

      const matched = db.users.find(
        (u) => u.email.toLowerCase() === email && u.passwordHash === passwordHash
      );
      if (!matched) {
        throw new Error("Email atau kata sandi tidak sesuai.");
      }

      db.currentUserId = matched.id;
      store.save(db);
      notifyAuthListeners();
      return toPublicProfile(matched);
    },

    async signOut() {
      const db = store.load();
      db.currentUserId = null;
      store.save(db);
      notifyAuthListeners();
    },

    async getMyContributions(): Promise<MyContributions> {
      const db = store.load();
      const user = findCurrentUser(db);
      if (!user) {
        return { prices: [], reviews: [], suggestedPlaces: [] };
      }

      const placeById = new Map(db.places.map((p) => [p.id, p]));
      const menuById = new Map(db.menuItems.map((m) => [m.id, m]));

      const prices = sortTimestampDesc(
        db.priceEntries.filter((pe) => pe.userId === user.id),
        (pe) => pe.createdAt
      ).map((pe) => ({
        id: pe.id,
        placeId: pe.placeId,
        placeName: placeById.get(pe.placeId)?.name ?? "Tempat Makan",
        menuItemId: pe.menuItemId,
        menuName: menuById.get(pe.menuItemId)?.name ?? "Menu",
        price: pe.price,
        status: pe.status,
        flagReason: pe.flagReason,
        createdAt: pe.createdAt,
      }));

      const reviews = sortTimestampDesc(
        db.reviews.filter((rev) => rev.userId === user.id),
        (rev) => rev.updatedAt
      ).map((rev) => ({
        id: rev.id,
        placeId: rev.placeId,
        placeName: placeById.get(rev.placeId)?.name ?? "Tempat Makan",
        portionRating: rev.portionRating,
        tasteRating: rev.tasteRating,
        cleanlinessRating: rev.cleanlinessRating,
        comment: rev.comment,
        tags: [...rev.tags],
        status: rev.status,
        createdAt: rev.createdAt,
        updatedAt: rev.updatedAt,
      }));

      const suggestedPlaces = sortTimestampDesc(
        db.places.filter((place) => place.createdBy === user.id && !place.isSeed),
        (place) => place.createdAt
      ).map((place) => ({
        id: place.id,
        name: place.name,
        category: place.category,
        zone: place.zone,
        status: place.status,
        createdAt: place.createdAt,
      }));

      return { prices, reviews, suggestedPlaces };
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function createPlaceRepository(store: MockDatabaseStore): PlaceRepository {
  return {
    async listPlaces(filters = {}) {
      const db = store.load();
      const now = new Date();
      const bundles = db.places
        .filter((place) => place.status === "active")
        .map((place) => computePlaceBundle(place, db, filters.userCoords, now))
        .filter((bundle) => matchesPlaceFilters(bundle, filters));

      return bundles
        .map((bundle) => bundle.summary)
        .sort((a, b) => comparePlaceSummaries(a, b, filters));
    },

    async getPlaceDetail(id, userCoords) {
      const db = store.load();
      const place = db.places.find((p) => p.id === id);
      if (!place || place.status !== "active") {
        return null;
      }

      const now = new Date();
      const bundle = computePlaceBundle(place, db, userCoords, now);
      const sortedReviews = sortTimestampDesc(bundle.activeReviews, (r) => r.updatedAt).map(
        (review) => toPublicReview(review, db.currentUserId)
      );
      const heatmap = buildPlaceHeatmap(bundle.crowdReports);

      return {
        ...bundle.summary,
        menus: bundle.publicMenus,
        reviews: sortedReviews,
        heatmap,
      };
    },

    async suggestPlace(input) {
      const db = store.load();
      const user = requireActiveContributor(db);

      const name = input.name.trim();
      const address = input.address.trim();
      const openingHours = input.openingHours.trim();
      const initialMenuName = input.initialMenuName.trim();

      if (!name || !address || !openingHours || !initialMenuName) {
        throw new Error("Semua kolom usulan tempat makan dan menu awal wajib diisi.");
      }
      if (!PLACE_CATEGORIES.includes(input.category)) {
        throw new Error("Kategori tempat makan tidak valid.");
      }
      if (!TEMBALANG_ZONES.includes(input.zone)) {
        throw new Error("Kawasan Tembalang tidak valid.");
      }
      assertValidMenuCategory(input.initialMenuCategory);
      validateCoordinates(input.lat, input.lng);

      if (
        !Number.isFinite(input.initialPrice) ||
        !Number.isInteger(input.initialPrice) ||
        input.initialPrice < PRICE_BOUNDS.min ||
        input.initialPrice > PRICE_BOUNDS.max
      ) {
        throw new Error("Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.");
      }

      const nowIso = new Date().toISOString();
      const place: Place = {
        id: generateMockId("place"),
        name,
        category: input.category,
        zone: input.zone,
        address,
        lat: input.lat,
        lng: input.lng,
        openingHours,
        status: "pending",
        isSeed: false,
        createdBy: user.id,
        createdAt: nowIso,
      };

      const menuItem: MenuItem = {
        id: generateMockId("menu"),
        placeId: place.id,
        name: initialMenuName,
        category: input.initialMenuCategory,
        status: "active",
        isSeed: false,
        createdBy: user.id,
        createdAt: nowIso,
      };

      const priceEntry: PriceEntry = {
        id: generateMockId("price"),
        menuItemId: menuItem.id,
        placeId: place.id,
        userId: user.id,
        price: input.initialPrice,
        status: "active",
        isSeed: false,
        createdAt: nowIso,
      };

      db.places.push(place);
      db.menuItems.push(menuItem);
      db.priceEntries.push(priceEntry);
      store.save(db);

      return { place, menuItem, priceEntry };
    },
  };
}

function createPriceRepository(store: MockDatabaseStore): PriceRepository {
  return {
    async submitPrice(input) {
      const db = store.load();
      const user = requireActiveContributor(db);
      const place = requireActivePlace(db, input.placeId);

      let existingMenu: MenuItem | null = null;
      let newMenuName = "";
      let newMenuCategory: MenuItem["category"] = "main";

      if (input.menuItemId) {
        const found = db.menuItems.find(
          (m) => m.id === input.menuItemId && m.placeId === place.id && m.status === "active"
        );
        if (!found) {
          throw new Error("Menu tidak ditemukan atau sudah dinonaktifkan.");
        }
        existingMenu = found;
      } else {
        newMenuName = input.menuName?.trim() ?? "";
        if (!newMenuName) {
          throw new Error("Pilih menu yang ada atau isi nama menu baru.");
        }
        newMenuCategory = input.menuCategory ?? "main";
        assertValidMenuCategory(newMenuCategory);
      }

      const now = new Date();
      const menuIdForValidation = existingMenu ? existingMenu.id : "__pending_new_menu__";
      const menuEntries = existingMenu
        ? db.priceEntries.filter((pe) => pe.menuItemId === existingMenu.id)
        : [];
      const recentUserEntries = db.priceEntries.filter((pe) => pe.userId === user.id);

      const validation = validatePriceSubmission({
        price: input.price,
        menuItemId: menuIdForValidation,
        userId: user.id,
        menuEntries,
        recentUserEntries,
        now,
      });

      if (!validation.ok) {
        throw new Error(validation.message);
      }

      const nowIso = now.toISOString();
      const menuItem: MenuItem = existingMenu ?? {
        id: generateMockId("menu"),
        placeId: place.id,
        name: newMenuName,
        category: newMenuCategory,
        status: "active",
        isSeed: false,
        createdBy: user.id,
        createdAt: nowIso,
      };

      if (!existingMenu) {
        db.menuItems.push(menuItem);
      }

      const priceEntry: PriceEntry = {
        id: generateMockId("price"),
        menuItemId: menuItem.id,
        placeId: place.id,
        userId: user.id,
        price: input.price,
        status: validation.status,
        flagReason: validation.flagReason,
        isSeed: false,
        createdAt: nowIso,
      };

      db.priceEntries.push(priceEntry);
      store.save(db);

      return { menuItem, priceEntry };
    },

    async getPriceHistory(menuItemId) {
      const db = store.load();
      const menu = db.menuItems.find((m) => m.id === menuItemId);
      if (!menu || menu.status !== "active") {
        return [];
      }
      const place = db.places.find((p) => p.id === menu.placeId);
      if (!place || place.status !== "active") {
        return [];
      }

      const activeEntries = db.priceEntries.filter(
        (pe) => pe.menuItemId === menuItemId && pe.status === "active"
      );
      return sortTimestampDesc(activeEntries, (pe) => pe.createdAt).map((pe) => ({
        id: pe.id,
        price: pe.price,
        createdAt: pe.createdAt,
      }));
    },
  };
}

function targetExistsInDatabase(
  db: MockDatabaseState,
  targetType: ReportTargetType,
  targetId: string
): boolean {
  if (targetType === "place") {
    return db.places.some((p) => p.id === targetId);
  }
  if (targetType === "menu_item") {
    return db.menuItems.some((m) => m.id === targetId);
  }
  if (targetType === "price_entry") {
    return db.priceEntries.some((pe) => pe.id === targetId);
  }
  return db.reviews.some((r) => r.id === targetId);
}

function createReviewRepository(store: MockDatabaseStore): ReviewRepository {
  return {
    async listPublicReviews(placeId) {
      const db = store.load();
      const place = db.places.find((p) => p.id === placeId);
      if (!place || place.status !== "active") {
        return [];
      }

      const activeReviews = db.reviews.filter(
        (r) => r.placeId === placeId && r.status === "active"
      );
      return sortTimestampDesc(activeReviews, (r) => r.updatedAt).map((r) =>
        toPublicReview(r, db.currentUserId)
      );
    },

    async upsertReview(input) {
      const db = store.load();
      const user = requireActiveContributor(db);
      const place = requireActivePlace(db, input.placeId);

      const trimmedComment = input.comment?.trim();
      const normalizedComment = trimmedComment && trimmedComment.length > 0 ? trimmedComment : undefined;
      const normalizedTags = Array.from(
        new Set(
          (input.tags ?? [])
            .map((tag) => tag.trim())
            .filter((tag) => tag.length > 0)
        )
      );

      const validation = validateReviewInput({
        portionRating: input.portionRating,
        tasteRating: input.tasteRating,
        cleanlinessRating: input.cleanlinessRating,
        comment: normalizedComment,
      });
      if (!validation.ok) {
        throw new Error(validation.message);
      }

      const nowIso = new Date().toISOString();
      const existing = db.reviews.find(
        (r) => r.placeId === place.id && r.userId === user.id
      );

      if (existing) {
        if (existing.status === "rejected") {
          throw new Error("Ulasan Anda untuk tempat makan ini telah disembunyikan oleh admin.");
        }
        existing.portionRating = input.portionRating;
        existing.tasteRating = input.tasteRating;
        existing.cleanlinessRating = input.cleanlinessRating;
        existing.comment = normalizedComment;
        existing.tags = normalizedTags;
        existing.updatedAt = nowIso;
        existing.isSeed = false;
        store.save(db);
        return toPublicReview(existing, user.id);
      }

      const review: Review = {
        id: generateMockId("rev"),
        placeId: place.id,
        userId: user.id,
        portionRating: input.portionRating,
        tasteRating: input.tasteRating,
        cleanlinessRating: input.cleanlinessRating,
        comment: normalizedComment,
        tags: normalizedTags,
        status: "active",
        isSeed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.reviews.push(review);
      store.save(db);
      return toPublicReview(review, user.id);
    },

    async reportContent(input) {
      const db = store.load();
      const user = requireActiveContributor(db);

      const reason = input.reason.trim();
      if (!reason) {
        throw new Error("Alasan laporan wajib diisi.");
      }
      if (!targetExistsInDatabase(db, input.targetType, input.targetId)) {
        throw new Error("Data yang dilaporkan tidak ditemukan.");
      }

      const report: ModerationReport = {
        id: generateMockId("mr"),
        targetType: input.targetType,
        targetId: input.targetId,
        reporterId: user.id,
        reason,
        status: "open",
        createdAt: new Date().toISOString(),
      };
      db.moderationReports.push(report);
      store.save(db);
      return report;
    },
  };
}

function createCrowdRepository(store: MockDatabaseStore): CrowdRepository {
  return {
    async submitCrowdReport(input) {
      const db = store.load();
      const user = requireActiveContributor(db);
      const place = requireActivePlace(db, input.placeId);

      const now = new Date();
      const recentUserCrowdReports = db.crowdReports.filter((c) => c.userId === user.id);
      const validation = validateCrowdSubmission({
        level: input.level,
        placeId: place.id,
        userId: user.id,
        recentUserCrowdReports,
        now,
      });
      if (!validation.ok) {
        throw new Error(validation.message);
      }

      db.crowdReports.push({
        id: generateMockId("cr"),
        placeId: place.id,
        userId: user.id,
        level: input.level,
        isSeed: false,
        reportedAt: now.toISOString(),
      });
      store.save(db);

      const placeReports = db.crowdReports.filter((c) => c.placeId === place.id);
      return resolveCurrentCrowd(placeReports, now);
    },

    async getPlaceCrowdSummary(placeId) {
      const db = store.load();
      const place = db.places.find((p) => p.id === placeId);
      if (!place || place.status !== "active") {
        return { level: "unknown", source: "none", sampleCount: 0 };
      }

      const placeReports = db.crowdReports.filter((c) => c.placeId === placeId);
      return resolveCurrentCrowd(placeReports, new Date());
    },
  };
}

function createAnalyticsRepository(store: MockDatabaseStore): AnalyticsRepository {
  return {
    async getAreaPriceStats(filter) {
      const db = store.load();
      return computeAreaPriceStats(db, filter, new Date());
    },

    async getGlobalHeatmap(filter) {
      const db = store.load();
      return computeGlobalHeatmap(db, filter, new Date());
    },

    async getPriceTrends(range = "90d", zone) {
      const db = store.load();
      return computePriceTrends(db, range, zone, new Date());
    },

    async getBestUnderBudget(maxBudget, filter) {
      const db = store.load();
      return computeBestUnderBudget(db, maxBudget, filter);
    },
  };
}

function resolveRelatedReports(
  db: MockDatabaseState,
  targetType: ReportTargetType,
  targetId: string,
  adminId: string
): void {
  for (const report of db.moderationReports) {
    if (
      report.status === "open" &&
      report.targetType === targetType &&
      report.targetId === targetId
    ) {
      report.status = "resolved";
      report.resolvedBy = adminId;
    }
  }
}

function buildReportSummary(
  db: MockDatabaseState,
  report: ModerationReport
): { targetLabel: string; targetStatus: string } {
  if (report.targetType === "place") {
    const place = db.places.find((p) => p.id === report.targetId);
    return {
      targetLabel: place?.name ?? "Tempat tidak ditemukan",
      targetStatus: place?.status ?? "unknown",
    };
  }
  if (report.targetType === "menu_item") {
    const menu = db.menuItems.find((m) => m.id === report.targetId);
    return {
      targetLabel: menu?.name ?? "Menu tidak ditemukan",
      targetStatus: menu?.status ?? "unknown",
    };
  }
  if (report.targetType === "price_entry") {
    const entry = db.priceEntries.find((pe) => pe.id === report.targetId);
    const menu = entry ? db.menuItems.find((m) => m.id === entry.menuItemId) : undefined;
    return {
      targetLabel: entry ? `${menu?.name ?? "Menu"} (Rp ${entry.price})` : "Harga tidak ditemukan",
      targetStatus: entry?.status ?? "unknown",
    };
  }
  const review = db.reviews.find((r) => r.id === report.targetId);
  const place = review ? db.places.find((p) => p.id === review.placeId) : undefined;
  return {
    targetLabel: review ? `Ulasan di ${place?.name ?? "Tempat"}` : "Ulasan tidak ditemukan",
    targetStatus: review?.status ?? "unknown",
  };
}

function createAdminRepository(
  store: MockDatabaseStore,
  notifyAuthListeners: () => void
): AdminRepository {
  return {
    async getModerationQueue(): Promise<ModerationQueue> {
      const db = store.load();
      requireAdminUser(db);

      const placeById = new Map(db.places.map((p) => [p.id, p]));
      const menuById = new Map(db.menuItems.map((m) => [m.id, m]));
      const userById = new Map(db.users.map((u) => [u.id, u]));

      const pendingPlaces = db.places.filter((p) => p.status === "pending");
      const activePlaces = db.places.filter((p) => p.status === "active");

      const flaggedPrices: AdminFlaggedPriceItem[] = sortTimestampDesc(
        db.priceEntries.filter((pe) => pe.status === "flagged"),
        (pe) => pe.createdAt
      ).map((entry) => ({
        entry,
        placeName: placeById.get(entry.placeId)?.name ?? "Tempat Makan",
        menuName: menuById.get(entry.menuItemId)?.name ?? "Menu",
        userEmail: userById.get(entry.userId)?.email ?? "-",
      }));

      const openReports: AdminModerationReportItem[] = sortTimestampDesc(
        db.moderationReports.filter((mr) => mr.status === "open"),
        (mr) => mr.createdAt
      ).map((report) => {
        const meta = buildReportSummary(db, report);
        return {
          report,
          targetLabel: meta.targetLabel,
          targetStatus: meta.targetStatus,
          reporterEmail: userById.get(report.reporterId)?.email ?? "-",
        };
      });

      const activeReviews: AdminReviewItem[] = sortTimestampDesc(
        db.reviews.filter((r) => r.status === "active"),
        (r) => r.updatedAt
      ).map((review) => ({
        review,
        placeName: placeById.get(review.placeId)?.name ?? "Tempat Makan",
        userEmail: userById.get(review.userId)?.email ?? "-",
      }));

      const activeMenus: AdminMenuItem[] = db.menuItems
        .filter((m) => m.status === "active" && placeById.get(m.placeId)?.status === "active")
        .map((menu) => {
          const activePrices = sortTimestampDesc(
            db.priceEntries.filter(
              (pe) => pe.menuItemId === menu.id && pe.status === "active"
            ),
            (pe) => pe.createdAt
          );
          return {
            menu,
            placeName: placeById.get(menu.placeId)?.name ?? "Tempat Makan",
            priceCount: activePrices.length,
            latestPrice: activePrices[0]?.price ?? null,
          };
        });

      const users: Profile[] = db.users.map(toPublicProfile);

      return {
        pendingPlaces,
        activePlaces,
        flaggedPrices,
        openReports,
        activeReviews,
        activeMenus,
        users,
      };
    },

    async resolvePlace(id, decision, patch) {
      const db = store.load();
      const admin = requireAdminUser(db);

      const place = findEntityOrThrow(db.places, id, "Tempat makan tidak ditemukan.");
      if (place.status !== "pending") {
        throw new Error("Usulan tempat makan sudah diproses sebelumnya.");
      }
      if (patch) {
        validatePlacePatch(patch);
        applyPlacePatch(place, patch);
      }

      place.status = decision;
      if (decision === "rejected") {
        for (const menu of db.menuItems) {
          if (menu.placeId === id) {
            menu.status = "rejected";
          }
        }
        for (const entry of db.priceEntries) {
          if (entry.placeId === id) {
            entry.status = "rejected";
          }
        }
      }
      resolveRelatedReports(db, "place", id, admin.id);
      store.save(db);
      return place;
    },

    async updateActivePlace(id, patch) {
      const db = store.load();
      const admin = requireAdminUser(db);

      const place = findEntityOrThrow(db.places, id, "Tempat makan tidak ditemukan.");
      if (place.status !== "active") {
        throw new Error("Hanya tempat makan aktif yang dapat disunting atau ditutup.");
      }

      validatePlacePatch(patch);
      applyPlacePatch(place, patch);

      if (patch.status === "closed" || patch.status === "active") {
        place.status = patch.status;
      }
      if (place.status === "closed") {
        resolveRelatedReports(db, "place", id, admin.id);
      }

      store.save(db);
      return place;
    },

    async resolvePriceFlag(id, decision) {
      const db = store.load();
      const admin = requireAdminUser(db);

      const entry = findEntityOrThrow(db.priceEntries, id, "Entri harga tidak ditemukan.");

      entry.status = decision;
      if (decision === "active") {
        delete entry.flagReason;
      }
      resolveRelatedReports(db, "price_entry", id, admin.id);
      store.save(db);
      return entry;
    },

    async resolveReview(id, decision) {
      const db = store.load();
      const admin = requireAdminUser(db);

      const review = findEntityOrThrow(db.reviews, id, "Ulasan tidak ditemukan.");

      review.status = decision;
      resolveRelatedReports(db, "review", id, admin.id);
      store.save(db);
      return review;
    },

    async mergeMenuItem(sourceId, targetId) {
      const db = store.load();
      const admin = requireAdminUser(db);

      if (sourceId === targetId) {
        throw new Error("Tidak dapat menggabungkan menu dengan dirinya sendiri.");
      }

      const source = db.menuItems.find((m) => m.id === sourceId);
      const target = db.menuItems.find((m) => m.id === targetId);
      if (!source || !target) {
        throw new Error("Menu sumber atau menu tujuan tidak ditemukan.");
      }
      if (source.placeId !== target.placeId) {
        throw new Error("Menu yang digabung harus berada di tempat makan yang sama.");
      }
      if (target.status !== "active") {
        throw new Error("Menu tujuan harus berstatus aktif.");
      }

      source.status = "merged";
      source.mergedIntoId = targetId;

      for (const entry of db.priceEntries) {
        if (entry.menuItemId === sourceId) {
          entry.menuItemId = targetId;
        }
      }

      resolveRelatedReports(db, "menu_item", sourceId, admin.id);
      store.save(db);
      return target;
    },

    async hideMenuItem(id) {
      const db = store.load();
      const admin = requireAdminUser(db);

      const menu = findEntityOrThrow(db.menuItems, id, "Menu tidak ditemukan.");

      menu.status = "rejected";
      resolveRelatedReports(db, "menu_item", id, admin.id);
      store.save(db);
      return menu;
    },

    async setUserBan(userId, banned, hideExistingContent) {
      const db = store.load();
      const admin = requireAdminUser(db);

      if (userId === admin.id && banned) {
        throw new Error("Admin tidak dapat menangguhkan akunnya sendiri.");
      }

      const targetUser = findEntityOrThrow(db.users, userId, "Pengguna tidak ditemukan.");

      targetUser.isBanned = banned;

      if (banned && hideExistingContent) {
        for (const entry of db.priceEntries) {
          if (entry.userId === userId && entry.status === "active") {
            entry.status = "rejected";
          }
        }
        for (const review of db.reviews) {
          if (review.userId === userId && review.status === "active") {
            review.status = "rejected";
          }
        }
      }

      store.save(db);
      if (db.currentUserId === userId) {
        notifyAuthListeners();
      }
      return toPublicProfile(targetUser);
    },

    async getTrialMetrics() {
      const db = store.load();
      requireAdminUser(db);

      const activePlaces = db.places.filter((p) => p.status === "active").length;
      const nonSeedPriceEntries = db.priceEntries.filter(
        (pe) => !pe.isSeed && pe.status === "active"
      ).length;
      const nonSeedReviews = db.reviews.filter(
        (r) => !r.isSeed && r.status === "active"
      ).length;

      const contributorIds = new Set<string>();
      for (const pe of db.priceEntries) {
        if (!pe.isSeed && pe.status !== "rejected") {
          contributorIds.add(pe.userId);
        }
      }
      for (const review of db.reviews) {
        if (!review.isSeed && review.status !== "rejected") {
          contributorIds.add(review.userId);
        }
      }
      for (const crowd of db.crowdReports) {
        if (!crowd.isSeed) {
          contributorIds.add(crowd.userId);
        }
      }
      for (const place of db.places) {
        if (!place.isSeed && place.status !== "rejected") {
          contributorIds.add(place.createdBy);
        }
      }

      const nonBannedUserIds = new Set(
        db.users.filter((u) => !u.isBanned).map((u) => u.id)
      );
      let nonSeedActiveUsers = 0;
      for (const userId of contributorIds) {
        if (nonBannedUserIds.has(userId)) {
          nonSeedActiveUsers += 1;
        }
      }

      return {
        activePlaces,
        nonSeedPriceEntries,
        nonSeedReviews,
        nonSeedActiveUsers,
      };
    },
  };
}

/**
 * Creates a complete RepositoryBundle backed by SSR-safe persistent `localStorage`
 * (or in-memory fallback during SSR / restricted browser storage).
 */
export function createMockRepositories(
  storageKey: string = DEFAULT_MOCK_STORAGE_KEY
): RepositoryBundle {
  const store = createMockDatabaseStore(storageKey);
  const authListeners = new Set<() => void>();

  function notifyAuthListeners(): void {
    for (const listener of authListeners) {
      listener();
    }
  }

  return {
    auth: createAuthRepository(store, notifyAuthListeners, authListeners),
    place: createPlaceRepository(store),
    price: createPriceRepository(store),
    review: createReviewRepository(store),
    crowd: createCrowdRepository(store),
    analytics: createAnalyticsRepository(store),
    admin: createAdminRepository(store, notifyAuthListeners),
    async resetMockDatabase() {
      store.reset();
      notifyAuthListeners();
    },
  };
}
