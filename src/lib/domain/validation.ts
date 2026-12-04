import { PRICE_BOUNDS, RATE_LIMITS } from "./constants";
import type {
  CrowdReport,
  PriceEntry,
  PriceValidationResult,
  ValidationResult,
} from "./types";

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

function isWithinWindow(isoTimestamp: string, nowMs: number, windowMs: number): boolean {
  const createdMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(createdMs)) {
    return false;
  }
  const elapsedMs = nowMs - createdMs;
  return elapsedMs >= 0 && elapsedMs < windowMs;
}

/**
 * Validates a user's price submission against bounds, hourly rate limit,
 * 24-hour duplicate rule, and >50% median anomaly detection.
 */
export function validatePriceSubmission(params: {
  price: number;
  menuItemId: string;
  userId: string;
  menuEntries: PriceEntry[];
  recentUserEntries: PriceEntry[];
  now: Date;
}): PriceValidationResult {
  const { price, menuItemId, userId, menuEntries, recentUserEntries, now } = params;

  if (
    !Number.isFinite(price) ||
    !Number.isInteger(price) ||
    price < PRICE_BOUNDS.min ||
    price > PRICE_BOUNDS.max
  ) {
    return {
      ok: false,
      code: "PRICE_OUT_OF_RANGE",
      message: "Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.",
    };
  }

  const nowMs = now.getTime();
  const entriesLastHour = recentUserEntries.filter(
    (entry) => entry.userId === userId && isWithinWindow(entry.createdAt, nowMs, MS_PER_HOUR)
  );
  if (entriesLastHour.length >= RATE_LIMITS.priceMaxPerHour) {
    return {
      ok: false,
      code: "RATE_LIMIT_PRICE",
      message: "Batas maksimal 10 input harga per jam telah tercapai. Coba lagi nanti.",
    };
  }

  const duplicateWindowMs = RATE_LIMITS.duplicatePriceHours * MS_PER_HOUR;
  const hasDuplicate = [...recentUserEntries, ...menuEntries].some(
    (entry) =>
      entry.userId === userId &&
      entry.menuItemId === menuItemId &&
      entry.price === price &&
      isWithinWindow(entry.createdAt, nowMs, duplicateWindowMs)
  );
  if (hasDuplicate) {
    return {
      ok: false,
      code: "DUPLICATE_PRICE_24H",
      message: "Harga yang sama untuk menu ini sudah dikirim dalam 24 jam terakhir.",
    };
  }

  const lastThreeActive = menuEntries
    .filter((entry) => entry.menuItemId === menuItemId && entry.status === "active")
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 3);

  if (lastThreeActive.length >= 2) {
    const sortedPrices = lastThreeActive.map((entry) => entry.price).sort((a, b) => a - b);
    const median =
      sortedPrices.length === 2
        ? (sortedPrices[0] + sortedPrices[1]) / 2
        : sortedPrices[1];

    if (median > 0 && Math.abs(price - median) > median * PRICE_BOUNDS.anomalyDeviationRatio) {
      return {
        ok: true,
        status: "flagged",
        flagReason: "Harga menyimpang lebih dari 50% dari median riwayat harga aktif terbaru.",
      };
    }
  }

  return { ok: true, status: "active" };
}

/**
 * Validates a live crowd level report and enforces the 60-minute per-place cooldown.
 */
export function validateCrowdSubmission(params: {
  level: number;
  placeId: string;
  userId: string;
  recentUserCrowdReports: CrowdReport[];
  now: Date;
}): ValidationResult {
  const { level, placeId, userId, recentUserCrowdReports, now } = params;

  if (!Number.isInteger(level) || level < 1 || level > 3) {
    return {
      ok: false,
      code: "INVALID_CROWD_LEVEL",
      message: "Level keramaian harus 1, 2, atau 3.",
    };
  }

  const nowMs = now.getTime();
  const cooldownMs = RATE_LIMITS.crowdCooldownMinutes * MS_PER_MINUTE;
  const inCooldown = recentUserCrowdReports.some(
    (report) =>
      report.userId === userId &&
      report.placeId === placeId &&
      isWithinWindow(report.reportedAt, nowMs, cooldownMs)
  );

  if (inCooldown) {
    return {
      ok: false,
      code: "RATE_LIMIT_CROWD",
      message: "Laporan keramaian untuk tempat ini baru bisa dikirim setiap 60 menit.",
    };
  }

  return { ok: true };
}

/**
 * Validates review ratings (integers 1..5) and optional comment length (<= 500 chars).
 */
export function validateReviewInput(input: {
  portionRating: number;
  tasteRating: number;
  cleanlinessRating: number;
  comment?: string;
}): ValidationResult {
  const ratings = [input.portionRating, input.tasteRating, input.cleanlinessRating];
  const allValidRatings = ratings.every(
    (rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5
  );

  if (!allValidRatings) {
    return {
      ok: false,
      code: "INVALID_RATING",
      message: "Rating porsi, rasa, dan kebersihan harus bilangan bulat 1 sampai 5.",
    };
  }

  if (
    input.comment !== undefined &&
    input.comment.length > RATE_LIMITS.reviewMaxCommentLength
  ) {
    return {
      ok: false,
      code: "COMMENT_TOO_LONG",
      message: "Komentar ulasan maksimal 500 karakter.",
    };
  }

  return { ok: true };
}

const REDIRECT_BASE_ORIGIN = "https://example.invalid";

function hasAsciiControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Sanitizes a redirect path to prevent open redirects; only allows single-slash
 * internal relative paths and falls back to `"/"` otherwise.
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (typeof raw !== "string") {
    return "/";
  }

  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    hasAsciiControlChars(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, REDIRECT_BASE_ORIGIN);
    if (parsed.origin !== REDIRECT_BASE_ORIGIN) {
      return "/";
    }
  } catch {
    return "/";
  }

  return trimmed;
}
