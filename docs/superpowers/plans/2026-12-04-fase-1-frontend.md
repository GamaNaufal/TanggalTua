# TanggalTua Fase 1 (Frontend-First) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete, interactive, mobile-first Next.js frontend of **TanggalTua** powered by pure domain logic, realistic Undip Tembalang seed data, and persistent browser mock repositories ready for Phase 2 Supabase replacement.

**Architecture:** All UI pages in Next.js App Router communicate exclusively through TypeScript repository interfaces (`src/lib/repositories/interfaces.ts`) and pure business functions (`src/lib/domain/`). Phase 1 implements every repository against a `localStorage`-backed mock database (`src/lib/repositories/mock/`) seeded with 30+ Tembalang eating places, while `design.md` locks a cohesive green Gojek/Grab-inspired design system free of AI slop before any UI components are built. *(Phase 2 — Supabase schema, RLS, Turnstile auth, pre-seed migration, and `SupabaseRepository` adapters — will be planned in a separate plan `2026-12-04-fase-2-supabase.md` once Fase 1 is verified.)*

**Tech Stack:** Next.js 15+ (App Router, TypeScript), Tailwind CSS v4, Leaflet (`leaflet` + OpenStreetMap tiles), Vitest + Testing Library + jsdom.

**Spec:** [PRD.md](../../../PRD.md)

## Global Constraints

- Platform & sequence: Next.js App Router + TypeScript, **frontend first** (no live Supabase client calls in Fase 1; use `MockRepository` implementing Section 7.2 interfaces).
- Geographic scope: Undip Tembalang, Semarang; 8 zones: `'Banjarsari' | 'Gondang' | 'Baskoro' | 'Sirojudin' | 'Bulusan' | 'Timoho' | 'Mulawarman / Ngesrep' | 'Area Kampus / Jatisari'`; fallback reference point `{ lat: -7.0504, lng: 110.4384 }` (Bundaran/Gerbang Utama Undip Tembalang).
- Non-goals: No ordering, no payment/checkout, no delivery, no native app, no OAuth, no `.ac.id` email domain lock.
- Auth & privacy: Public browse without login; login required for any write (`submitPrice`, `upsertReview`, `submitCrowdReport`, `suggestPlace`, `submitReport`); public reviews/price logs NEVER expose contributor `userId` or `email` (display `"Mahasiswa Undip"`).
- Price validation bounds: hard reject `< 2000` or `> 150000` IDR; flag `> 50%` deviation from median of last 3 active entries when `>= 2` prior active entries exist; reject identical price for same `menuItemId` + `userId` within `24h`; max `10` price entries/hour/user; max `1` review per place per user; max `1` crowd report per place per `60` minutes per user.
- VfM threshold & weights: `vfmScore = null` if `activeReviewCount < 3` or no active price; `Q = (0.50*portion + 0.30*taste + 0.20*cleanliness) / 5`; `A = clamp((35000 - P_rep) / 25000, 0, 1)`; `VfM = Math.round((0.60*Q + 0.40*A) * 100)`.
- Hybrid crowdedness: scale `1` (Sepi) / `2` (Sedang) / `3` (Ramai); `< 1.67` -> `'sepi'`, `1.67..2.33` -> `'sedang'`, `> 2.33` -> `'ramai'`; Layer 1 live window `<= 90` minutes; Layer 2 historical fallback requires `>= 2` samples in same `weekday/weekend` group and WIB (`Asia/Jakarta`) hour; Layer 3 `'unknown'`.
- Visual design & anti-slop: Must create `design.md` with green Gojek/Grab-inspired palette before UI implementation; mobile-first (`360px–430px`), bottom navigation (`Jelajah`, `Peta`, `Dashboard`, `Profil`), `>= 44px` tap targets, WCAG AA contrast (`>= 4.5:1` normal, `>= 3:1` large/chart), zero generic AI gradients/glows/emojis/em-dashes (`—`) in UI copy, every data view handles loading/empty/error states, price input completes in `<= 3` steps (`< 30s`).

## Review Focus

1. **VfM Zero-Price & Category Fallback Edge Case:** A place with `>= 3` active reviews where all prices are `flagged`/`rejected` (0 active prices) must return `vfmScore: null` (never `NaN`/`Infinity`), and a place with only `'drink'`/`'side'` active items must fall back to the median of all active menus for `P_rep`. *(Pinned in Task 5)*
2. **WIB Timezone & Boundary Thresholds in Hybrid Crowdedness:** Historical fallback must extract day-of-week and hour in `Asia/Jakarta` (UTC+7), treat `< 2` samples in that slot as `'unknown'`, classify exact boundaries `1.67` as `'sedang'` and `2.33` as `'sedang'`, and enforce exact `90`-minute cutoff for live reports. *(Pinned in Task 5)*
3. **Price Anomaly & Rate-Limit Baseline Isolation:** Rejected/flagged historical prices must NOT pollute the median baseline of the last 3 *active* entries, fewer than `2` prior active entries must never trigger anomaly flagging, and a duplicate identical price within `24h` must throw a typed validation error without writing to storage. *(Pinned in Task 4)*
4. **Public DTO PII Stripping & Moderation Visibility Isolation:** Public read methods (`listPlaces`, `getPlaceDetail`, `listPublicReviews`, `getPriceHistory`) must strip `userId`/`email`, hide `pending`/`rejected`/`closed` places and `flagged`/`rejected` price entries from public views, while keeping user-reported (`moderation_reports`) active items visible until an admin resolves them. *(Pinned in Task 7)*
5. **SSR Safe Storage, Leaflet Client-Only Mount, & Open-Redirect Prevention:** Reading/writing `localStorage` during Next.js server rendering must safely no-op without `ReferenceError`, Leaflet must mount strictly client-side with a reserved-height skeleton, and `/login?redirect=...` must reject external URLs (`//evil.com`, `https://...`) and fall back to `/`. *(Pinned in Tasks 4, 7, 8, 9)*

---

## File Structure Overview

- `design.md` — Visual identity, green palette tokens, typography, dials, icon rationale, and anti-slop rules
- `src/app/` — Next.js App Router pages (`/`, `/peta`, `/tempat/[id]`, `/dashboard`, `/usul-tempat`, `/login`, `/profil`, `/admin`)
- `src/lib/domain/` — Pure TypeScript types, constants, geo distance, price/review/crowd validation, VfM formula, hybrid crowdedness & heatmap aggregation
- `src/lib/seed/tembalang.ts` — `>= 30` realistic Undip Tembalang places, menus, historical prices, reviews, and crowd logs (`isSeed: true`)
- `src/lib/repositories/` — Interfaces + `localStorage`-backed `MockRepository` implementations + active repo container
- `src/components/` — Shell & nav, Leaflet map wrappers, place cards, `< 30s` price modal, review modal, SVG analytics charts, admin moderation queues
- `tests/` — Vitest unit, repository, and React Testing Library UI tests

---

### Task 1: Project Initialization & Test Toolchain

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `vitest.setup.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Test: `tests/smoke.test.tsx`

**Interfaces:**
- Consumes: none (greenfield project)
- Produces: runnable Next.js 15 App Router workspace (`npm run dev`, `npm run build`, `npm run typecheck`) and Vitest + React Testing Library (`npm test`)

- [ ] **Step 1: Initialize Next.js TypeScript + Tailwind project and install dependencies**

Run in `d:\PROJEK\TanggalTua`:
`npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes`
Then install runtime and test dependencies:
`npm install leaflet`
`npm install -D @types/leaflet vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom`

- [ ] **Step 2: Configure Vitest and package scripts**

Add `"test": "vitest run"` and `"typecheck": "tsc --noEmit"` to `package.json`. Create `vitest.config.ts` with `@vitejs/plugin-react`, `globals: true`, `environment: "jsdom"`, `setupFiles: ["./vitest.setup.ts"]`, and `@/` alias mapped to `./src`. Create `vitest.setup.ts` importing `@testing-library/jest-dom/vitest`.

- [ ] **Step 3: Write the failing smoke test**

```tsx
// tests/smoke.test.tsx
import { render, screen } from "@testing-library/react";
import HomePage from "@/app/page";

test("renders TanggalTua home heading", () => {
  render(<HomePage />);
  expect(screen.getByRole("heading", { name: /TanggalTua/i })).toBeInTheDocument();
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm test -- tests/smoke.test.tsx`
Expected: FAIL (until `HomePage` renders `<h1>TanggalTua</h1>`)

- [ ] **Step 5: Implement minimal `src/app/page.tsx` shell and verify build/tests**

Update `src/app/page.tsx` to render `<main><h1>TanggalTua</h1></main>`.

- [ ] **Step 6: Run tests and typecheck to verify they pass**

Run: `npm test -- tests/smoke.test.tsx` and `npm run typecheck`
Expected: PASS (1 test passed, 0 type errors)

- [ ] **Step 7: Commit**

```bash
git init
git add -A
git commit -m "chore: initialize Next.js, Tailwind, Leaflet, and Vitest setup"
```

---

### Task 2: Design System (`design.md`) & CSS Theme Tokens

**Files:**
- Create: `design.md`
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Test: `tests/design-tokens.test.tsx`

**Interfaces:**
- Consumes: Task 1 Next.js + Tailwind setup
- Produces: `design.md` visual specification; CSS custom properties in `src/app/globals.css` (`--color-brand`, `--color-brand-ink`, `--color-surface`, `--color-surface-muted`, `--color-ink`, `--color-ink-muted`, `--color-status-sepi`, `--color-status-sedang`, `--color-status-ramai`, `--color-accent-warm`); `<html lang="id">` and `Plus Jakarta Sans` + `JetBrains Mono` font setup in `src/app/layout.tsx`.

- [ ] **Step 1: Author `design.md` following `antislop` + Gojek/Grab-inspired green theme**

Write `design.md` explicitly defining:
- Brand character: utility-first campus food finder for Undip Tembalang students at month-end ("TanggalTua").
- Dials: `ENERGY 2` (confident, approachable), `RHYTHM 2` (structured lists paired with focused map/analytics blocks), `MOTION 1` (responsive tap/hover states and reduced-motion compliant transitions only).
- Color palette (capped at 2 core + 1 accent + semantic crowd statuses, WCAG AA verified):
  - Primary brand green: `#00AA13` (for large surfaces/primary buttons with dark text or `#00830F` for >= 4.5:1 white-text buttons and links), soft green tint `#E8F7EA` for active selections.
  - Neutrals: Canvas `#F7F9F8`, Card `#FFFFFF`, Border `#DCE3DE`, Ink `#121916`, Muted Ink `#4B5852` (contrast >= 7:1 on white).
  - Functional warm accent (`#C25E00` / `#FFF3E6` for budget warnings & anomaly flags) + semantic crowd tokens (`Sepi`: `#0F7B3F` on `#E8F7EA`, `Sedang`: `#9A5B00` on `#FFF4E0`, `Ramai`: `#B42318` on `#FEECEB`).
- Typography: `Plus Jakarta Sans` (warm geometric readability on 360px screens) + `JetBrains Mono` strictly for numeric prices (`Rp 12.000`) and VfM scores (`88/100`) with `tabular-nums`.
- Radius, elevation, 44px touch targets, cursor-pointer base rule, focus-visible ring rule, custom clean inline SVG icon policy, and anti-AI-slop rules (no blue-purple gradients, no glassmorphism stacking, no decorative emojis or em-dashes in UI text, explicit empty/loading/error copy).

- [ ] **Step 2: Write the failing test for theme tokens and root layout attributes**

```tsx
// tests/design-tokens.test.tsx
import fs from "node:fs";
import path from "node:path";

test("design.md and globals.css define green brand tokens and focus/pointer rules", () => {
  const designMd = fs.readFileSync(path.resolve("design.md"), "utf8");
  const globalsCss = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");
  expect(designMd).toContain("#00830F");
  expect(globalsCss).toContain("--color-brand");
  expect(globalsCss).toContain("cursor: pointer");
  expect(globalsCss).toContain("focus-visible");
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- tests/design-tokens.test.tsx`
Expected: FAIL

- [ ] **Step 4: Implement CSS tokens in `src/app/globals.css` and typography + `lang="id"` in `src/app/layout.tsx`**

Define CSS custom properties, Leaflet container overrides, base `cursor: pointer` on enabled interactive elements and `cursor: not-allowed` on disabled controls, `:focus-visible` outline styles, and `prefers-reduced-motion: reduce` guard in `src/app/globals.css`. Load `Plus Jakarta Sans` and `JetBrains Mono` via `next/font/google` in `src/app/layout.tsx` with `<html lang="id">` and metadata title `"TanggalTua | Cari Makan Murah & Sepi di Undip Tembalang"`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- tests/design-tokens.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add design.md src/app/globals.css src/app/layout.tsx tests/design-tokens.test.tsx
git commit -m "docs(design): add green utility design system and base CSS tokens"
```

---

### Task 3: Domain Types & Tembalang Constants

**Files:**
- Create: `src/lib/domain/types.ts`, `src/lib/domain/constants.ts`
- Test: `tests/domain/constants.test.ts`

**Interfaces:**
- Consumes: `PRD.md` Sections 5 & 7.1
- Produces: exported TypeScript types (`TembalangZone`, `PlaceCategory`, `MenuCategory`, `CrowdLevel`, `CrowdLabel`, `Profile`, `Place`, `MenuItem`, `PriceEntry`, `Review`, `CrowdReport`, `ModerationReport`, `PublicPlaceSummary`, `PublicPlaceDetail`, `PublicReview`, `PublicMenuItem`, `CrowdSummary`, `HeatmapCell`, `AreaPriceStat`, `PriceTrendPoint`, `BudgetRecommendation`, `TrialMetrics`, `PlaceFilterInput`, `PlaceSortBy`) and constants (`TEMBALANG_ZONES`, `PLACE_CATEGORIES`, `MENU_CATEGORIES`, `UNDIP_GATE_COORDS`, `PRICE_BOUNDS`, `RATE_LIMITS`, `VFM_CONFIG`, `CROWD_CONFIG`).

- [ ] **Step 1: Write the failing test**

```ts
// tests/domain/constants.test.ts
import {
  TEMBALANG_ZONES,
  UNDIP_GATE_COORDS,
  PRICE_BOUNDS,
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
  expect(UNDIP_GATE_COORDS).toEqual({ lat: -7.0504, lng: 110.4384 });
  expect(PRICE_BOUNDS).toEqual({ min: 2000, max: 150000, anomalyDeviationRatio: 0.5 });
  expect(VFM_CONFIG.minReviews).toBe(3);
  expect(VFM_CONFIG.affordabilityRange).toEqual({ minPrice: 10000, maxPrice: 35000 });
  expect(CROWD_CONFIG.liveWindowMinutes).toBe(90);
  expect(CROWD_CONFIG.minHistoricalSamples).toBe(2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/domain/constants.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `src/lib/domain/types.ts` and `src/lib/domain/constants.ts`**

Define all entities matching `PRD.md` Section 7.1 (keeping `isSeed: boolean`, `PlaceStatus = 'pending' | 'active' | 'rejected' | 'closed'`, `MenuStatus = 'active' | 'merged' | 'rejected'`, `EntryStatus = 'active' | 'flagged' | 'rejected'`, `ReportTargetType = 'place' | 'menu_item' | 'price_entry' | 'review'`). Export typed constants matching the exact PRD values.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/domain/constants.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/types.ts src/lib/domain/constants.ts tests/domain/constants.test.ts
git commit -m "feat(domain): add core TypeScript entities and Tembalang constants"
```

---

### Task 4: Pure Domain Logic — Geo Distance, Validation, & Redirect Safety

**Files:**
- Create: `src/lib/domain/geo.ts`, `src/lib/domain/validation.ts`
- Test: `tests/domain/geo.test.ts`, `tests/domain/validation.test.ts`

**Interfaces:**
- Consumes: `src/lib/domain/types.ts`, `src/lib/domain/constants.ts`
- Produces:
  - `calculateHaversineMeters(a: Coordinates, b?: Coordinates): number` (defaults `b` to `UNDIP_GATE_COORDS`)
  - `formatDistance(meters: number): string`
  - `validatePriceSubmission(params: { price: number; menuItemId: string; userId: string; menuEntries: PriceEntry[]; recentUserEntries: PriceEntry[]; now: Date }): PriceValidationResult`
  - `validateCrowdSubmission(params: { level: number; placeId: string; userId: string; recentUserCrowdReports: CrowdReport[]; now: Date }): ValidationResult`
  - `validateReviewInput(input: { portionRating: number; tasteRating: number; cleanlinessRating: number; comment?: string }): ValidationResult`
  - `sanitizeRedirectPath(raw: string | null | undefined): string`

- [ ] **Step 1: Write the failing tests (including Review Focus #3 and #5)**

```ts
// tests/domain/geo.test.ts
import { calculateHaversineMeters, formatDistance } from "@/lib/domain/geo";
import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";

test("computes 0m at Undip gate and realistic distance in Tembalang", () => {
  expect(calculateHaversineMeters(UNDIP_GATE_COORDS)).toBe(0);
  const meters = calculateHaversineMeters({ lat: -7.0549, lng: 110.4384 });
  expect(meters).toBeGreaterThan(450);
  expect(meters).toBeLessThan(550);
  expect(formatDistance(420)).toBe("420 m");
  expect(formatDistance(1450)).toBe("1.5 km");
});
```

```ts
// tests/domain/validation.test.ts
import {
  validatePriceSubmission,
  validateCrowdSubmission,
  validateReviewInput,
  sanitizeRedirectPath,
} from "@/lib/domain/validation";

const now = new Date("2026-12-04T08:00:00.000Z");

test("rejects prices outside Rp 2.000 - Rp 150.000", () => {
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
});

test("ignores rejected/flagged history for baseline and skips anomaly check under 2 active entries", () => {
  const onlyOneActivePlusRejected = [
    { id: "p1", menuItemId: "m1", placeId: "pl1", userId: "u2", price: 12000, status: "active" as const, isSeed: false, createdAt: "2026-12-01T00:00:00.000Z" },
    { id: "p2", menuItemId: "m1", placeId: "pl1", userId: "u3", price: 1000, status: "rejected" as const, isSeed: false, createdAt: "2026-12-02T00:00:00.000Z" },
    { id: "p3", menuItemId: "m1", placeId: "pl1", userId: "u4", price: 50000, status: "flagged" as const, isSeed: false, createdAt: "2026-12-03T00:00:00.000Z" },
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

test("flags > 50% deviation from median of last 3 active entries", () => {
  const prior = [10000, 11000, 12000].map((price, idx) => ({
    id: `p${idx}`,
    menuItemId: "m1",
    placeId: "pl1",
    userId: `u${idx + 2}`,
    price,
    status: "active" as const,
    isSeed: false,
    createdAt: `2026-12-0${idx + 1}T00:00:00.000Z`,
  }));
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
  const sameWithin24h = {
    id: "p1",
    menuItemId: "m1",
    placeId: "pl1",
    userId: "u1",
    price: 12000,
    status: "active" as const,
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

  const tenRecent = Array.from({ length: 10 }, (_, i) => ({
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
});

test("validates crowd 60m cooldown, review ranges/length, and safe redirects", () => {
  expect(
    validateCrowdSubmission({
      level: 1,
      placeId: "pl1",
      userId: "u1",
      recentUserCrowdReports: [
        { id: "c1", placeId: "pl1", userId: "u1", level: 2, isSeed: false, reportedAt: "2026-12-04T07:15:00.000Z" },
      ],
      now,
    })
  ).toMatchObject({ ok: false, code: "RATE_LIMIT_CROWD" });

  expect(
    validateReviewInput({ portionRating: 5, tasteRating: 4, cleanlinessRating: 4, comment: "a".repeat(501) })
  ).toMatchObject({ ok: false });

  expect(sanitizeRedirectPath("/tempat/123?tab=menu")).toBe("/tempat/123?tab=menu");
  expect(sanitizeRedirectPath("//evil.com")).toBe("/");
  expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/domain/geo.test.ts tests/domain/validation.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/domain/geo.ts` and `src/lib/domain/validation.ts`**

Implement Haversine formula (Earth radius `6371000` m), human distance formatting, exact price bounds/median-of-3 active baseline deviation check/rate limits, crowd 60-minute cooldown, review rating bounds `1..5` + comment `<= 500` chars, and safe relative redirect sanitizer (must start with single `/` and not `//`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/domain/geo.test.ts tests/domain/validation.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/geo.ts src/lib/domain/validation.ts tests/domain/geo.test.ts tests/domain/validation.test.ts
git commit -m "feat(domain): implement Haversine distance and price/crowd/review validators"
```

---

### Task 5: Pure Domain Logic — VfM Formula & Hybrid Crowdedness / Heatmap

**Files:**
- Create: `src/lib/domain/vfm.ts`, `src/lib/domain/crowd.ts`
- Test: `tests/domain/vfm.test.ts`, `tests/domain/crowd.test.ts`

**Interfaces:**
- Consumes: `src/lib/domain/types.ts`, `src/lib/domain/constants.ts`
- Produces:
  - `computeRepresentativePrice(menuItems: MenuItem[], activePrices: PriceEntry[]): number | null`
  - `computeVfmScore(activeReviews: Review[], representativePrice: number | null): { vfmScore: number | null; avgPortion: number | null; avgTaste: number | null; avgCleanliness: number | null; reviewCount: number }`
  - `getWibTimeParts(date: Date): { hour: number; dayOfWeek: number; dayGroup: 'weekday' | 'weekend' }`
  - `resolveCurrentCrowd(reports: CrowdReport[], now: Date): CrowdSummary`
  - `buildPlaceHeatmap(reports: CrowdReport[]): { cells: HeatmapCell[]; quietestHours: number[] }`

- [ ] **Step 1: Write the failing tests (including Review Focus #1 and #2)**

```ts
// tests/domain/vfm.test.ts
import { computeRepresentativePrice, computeVfmScore } from "@/lib/domain/vfm";

test("returns null VfM under 3 active reviews or with zero active prices", () => {
  const twoReviews = [
    { id: "r1", placeId: "p1", userId: "u1", portionRating: 5, tasteRating: 5, cleanlinessRating: 5, tags: [], status: "active" as const, isSeed: false, createdAt: "", updatedAt: "" },
    { id: "r2", placeId: "p1", userId: "u2", portionRating: 5, tasteRating: 5, cleanlinessRating: 5, tags: [], status: "active" as const, isSeed: false, createdAt: "", updatedAt: "" },
  ];
  expect(computeVfmScore(twoReviews, 10000).vfmScore).toBeNull();
  const threeReviews = [...twoReviews, { ...twoReviews[0], id: "r3", userId: "u3" }];
  expect(computeVfmScore(threeReviews, null).vfmScore).toBeNull();
});

test("uses main/package median, ignores flagged/rejected prices, and falls back to all active menus", () => {
  const menus = [
    { id: "m1", placeId: "p1", name: "Es Teh", category: "drink" as const, status: "active" as const, isSeed: false, createdBy: "u1", createdAt: "" },
    { id: "m2", placeId: "p1", name: "Nasi Ayam", category: "main" as const, status: "active" as const, isSeed: false, createdBy: "u1", createdAt: "" },
  ];
  const inactivePrices = [
    { id: "pe0", menuItemId: "m2", placeId: "p1", userId: "u1", price: 50000, status: "flagged" as const, isSeed: false, createdAt: "2026-12-01T00:00:00Z" },
    { id: "pe0b", menuItemId: "m1", placeId: "p1", userId: "u1", price: 2000, status: "rejected" as const, isSeed: false, createdAt: "2026-12-01T00:00:00Z" },
  ];
  expect(computeRepresentativePrice(menus, inactivePrices)).toBeNull();

  const prices = [
    ...inactivePrices,
    { id: "pe1", menuItemId: "m1", placeId: "p1", userId: "u1", price: 3000, status: "active" as const, isSeed: false, createdAt: "2026-12-01T00:00:00Z" },
    { id: "pe2", menuItemId: "m2", placeId: "p1", userId: "u1", price: 15000, status: "active" as const, isSeed: false, createdBy: "u1", createdAt: "2026-12-01T00:00:00Z" },
  ];
  expect(computeRepresentativePrice(menus, prices)).toBe(15000);
  expect(computeRepresentativePrice([menus[0]], [prices[2]])).toBe(3000);
});

test("calculates exact PRD VfM formula with portion weight 50%", () => {
  const reviews = [1, 2, 3].map((i) => ({
    id: `r${i}`,
    placeId: "p1",
    userId: `u${i}`,
    portionRating: 5,
    tasteRating: 4,
    cleanlinessRating: 3,
    tags: [],
    status: "active" as const,
    isSeed: false,
    createdAt: "",
    updatedAt: "",
  }));
  // Q = (0.5*5 + 0.3*4 + 0.2*3)/5 = 4.3/5 = 0.86
  // A at 22500 = (35000 - 22500) / 25000 = 0.50
  // VfM = round((0.6*0.86 + 0.4*0.50)*100) = round(71.6) = 72
  expect(computeVfmScore(reviews, 22500).vfmScore).toBe(72);
});
```

```ts
// tests/domain/crowd.test.ts
import { resolveCurrentCrowd, buildPlaceHeatmap, getWibTimeParts } from "@/lib/domain/crowd";

test("uses WIB timezone (UTC+7) and handles 90m live cutoff, thresholds, and <2 historical fallback", () => {
  // 2026-12-04T18:00:00Z is Saturday 2026-12-05 01:00 WIB (weekend)
  const wib = getWibTimeParts(new Date("2026-12-04T18:00:00.000Z"));
  expect(wib).toEqual({ hour: 1, dayOfWeek: 6, dayGroup: "weekend" });

  // Friday 12:15 WIB -> 05:15 UTC
  const now = new Date("2026-12-04T05:15:00.000Z");
  const at90m = resolveCurrentCrowd(
    [{ id: "c1", placeId: "p1", userId: "u1", level: 1, isSeed: false, reportedAt: "2026-12-04T03:45:00.000Z" }],
    now
  );
  expect(at90m).toMatchObject({ level: "sepi", source: "live" });

  // Exact boundary average 1.67 and 2.33 -> sedang
  const boundary = resolveCurrentCrowd(
    [
      { id: "c1", placeId: "p1", userId: "u1", level: 1, isSeed: false, reportedAt: "2026-12-04T05:00:00.000Z" },
      { id: "c2", placeId: "p1", userId: "u2", level: 2, isSeed: false, reportedAt: "2026-12-04T05:05:00.000Z" },
      { id: "c3", placeId: "p1", userId: "u3", level: 2, isSeed: false, reportedAt: "2026-12-04T05:10:00.000Z" },
    ],
    now
  );
  expect(boundary.level).toBe("sedang");

  // Only 1 historical weekday 12:xx WIB sample -> unknown
  const oneHistorical = resolveCurrentCrowd(
    [{ id: "h1", placeId: "p1", userId: "u1", level: 1, isSeed: false, reportedAt: "2026-11-27T05:10:00.000Z" }],
    now
  );
  expect(oneHistorical.source).toBe("none");
  expect(oneHistorical.level).toBe("unknown");

  // 2 historical weekday 12:xx WIB samples -> historical sepi
  const twoHistorical = resolveCurrentCrowd(
    [
      { id: "h1", placeId: "p1", userId: "u1", level: 1, isSeed: false, reportedAt: "2026-11-27T05:10:00.000Z" },
      { id: "h2", placeId: "p1", userId: "u2", level: 2, isSeed: false, reportedAt: "2026-11-20T05:40:00.000Z" },
    ],
    now
  );
  expect(twoHistorical).toMatchObject({ level: "sepi", source: "historical" });

  const heatmap = buildPlaceHeatmap([
    { id: "h1", placeId: "p1", userId: "u1", level: 1, isSeed: false, reportedAt: "2026-11-27T05:10:00.000Z" },
    { id: "h2", placeId: "p1", userId: "u2", level: 3, isSeed: false, reportedAt: "2026-11-27T06:10:00.000Z" },
  ]);
  expect(heatmap.cells.length).toBe(7 * 18);
  expect(heatmap.quietestHours).toContain(12);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/domain/vfm.test.ts tests/domain/crowd.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/domain/vfm.ts` and `src/lib/domain/crowd.ts`**

Use `Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", hour12: false, weekday: "short", hour: "2-digit" })` or deterministic UTC+7 shift (`date.getTime() + 7 * 3600_000`) for WIB extraction so tests work identically on any machine timezone. Implement exact median calculation, VfM scoring, 3-layer hybrid crowd resolution, and 7×18 (`06..23`) heatmap matrix.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/domain/vfm.test.ts tests/domain/crowd.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/vfm.ts src/lib/domain/crowd.ts tests/domain/vfm.test.ts tests/domain/crowd.test.ts
git commit -m "feat(domain): implement VfM formula and WIB hybrid crowd aggregation"
```

---

### Task 6: Realistic Tembalang Seed Dataset (`>= 30` Places)

**Files:**
- Create: `src/lib/seed/tembalang.ts`
- Test: `tests/seed/tembalang.test.ts`

**Interfaces:**
- Consumes: `src/lib/domain/types.ts`, `src/lib/domain/constants.ts`
- Produces: `createInitialMockDatabase(): MockDatabaseState` containing `>= 30` realistic Undip Tembalang places distributed across all 8 `TEMBALANG_ZONES`, `>= 90` menu items, multi-week historical price entries (including realistic price increases for trends), reviews (a mix of places with `>= 3` reviews and places with `< 3` reviews so both VfM-scored and `"Baru (X/3 ulasan)"` UI states show realistically), crowd reports across hours/days, plus 2 simulated demo accounts (`mahasiswa@example.com` role `'user'`, `admin@tanggaltua.id` role `'admin'`), with all seeded data rows marked `isSeed: true`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/seed/tembalang.test.ts
import { createInitialMockDatabase } from "@/lib/seed/tembalang";
import { TEMBALANG_ZONES, PRICE_BOUNDS } from "@/lib/domain/constants";

test("seeds >= 30 valid Tembalang places across all 8 zones with mixed review counts", () => {
  const db = createInitialMockDatabase();
  const activePlaces = db.places.filter((p) => p.status === "active");
  expect(activePlaces.length).toBeGreaterThanOrEqual(30);
  const coveredZones = new Set(activePlaces.map((p) => p.zone));
  expect(coveredZones.size).toBe(TEMBALANG_ZONES.length);
  for (const p of activePlaces) {
    expect(p.lat).toBeGreaterThan(-7.08);
    expect(p.lat).toBeLessThan(-7.03);
    expect(p.lng).toBeGreaterThan(110.41);
    expect(p.lng).toBeLessThan(110.47);
    expect(p.isSeed).toBe(true);
  }
  for (const pe of db.priceEntries) {
    expect(pe.price).toBeGreaterThanOrEqual(PRICE_BOUNDS.min);
    expect(pe.price).toBeLessThanOrEqual(PRICE_BOUNDS.max);
    expect(pe.isSeed).toBe(true);
  }
  const countsByPlace = new Map<string, number>();
  for (const r of db.reviews) {
    countsByPlace.set(r.placeId, (countsByPlace.get(r.placeId) ?? 0) + 1);
  }
  expect(Array.from(countsByPlace.values()).some((c) => c >= 3)).toBe(true);
  expect(activePlaces.some((p) => (countsByPlace.get(p.id) ?? 0) < 3)).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/seed/tembalang.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/seed/tembalang.ts`**

Create realistic Tembalang warung/kantin/burjo/penyetan entries across Banjarsari, Gondang, Baskoro, Sirojudin, Bulusan, Timoho, Mulawarman/Ngesrep, and Area Kampus/Jatisari, including `1` `pending` place and `1` `flagged` price entry so the `/admin` moderation queue is non-empty for testing.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/seed/tembalang.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/seed/tembalang.ts tests/seed/tembalang.test.ts
git commit -m "feat(seed): add realistic 30+ Undip Tembalang places and menu dataset"
```

---

### Task 7: Repository Interfaces & Persistent `localStorage` Mock Adapters

**Files:**
- Create: `src/lib/repositories/interfaces.ts`, `src/lib/repositories/mock/storage.ts`, `src/lib/repositories/mock/adapters.ts`, `src/lib/repositories/index.ts`
- Test: `tests/repositories/mock-repositories.test.ts`

**Interfaces:**
- Consumes: `src/lib/domain/*`, `src/lib/seed/tembalang.ts`
- Produces: `AuthRepository` (`getSession`, `signUp`, `signIn`, `signOut`, `getMyContributions`, `subscribe`), `PlaceRepository` (`listPlaces`, `getPlaceDetail`, `suggestPlace`), `PriceRepository` (`submitPrice`, `getPriceHistory`), `ReviewRepository` (`listPublicReviews`, `upsertReview`, `reportContent`), `CrowdRepository` (`submitCrowdReport`, `getPlaceCrowdSummary`), `AnalyticsRepository` (`getAreaPriceStats`, `getGlobalHeatmap`, `getPriceTrends`, `getBestUnderBudget`), `AdminRepository` (`getModerationQueue`, `resolvePlace`, `updateActivePlace`, `resolvePriceFlag`, `resolveReview`, `mergeMenuItem`, `hideMenuItem`, `setUserBan`, `getTrialMetrics`) grouped in `RepositoryBundle` (`createMockRepositories()` and singleton `repositories: RepositoryBundle` with `{ auth, place, price, review, crowd, analytics, admin, resetMockDatabase }`).

- [ ] **Step 1: Write the failing tests (including Review Focus #4 & #5 SSR storage safety)**

```ts
// tests/repositories/mock-repositories.test.ts
import { createMockRepositories } from "@/lib/repositories/mock/adapters";

test("strips PII from public DTOs, hides pending places, and keeps reported active items visible", async () => {
  const repos = createMockRepositories();
  const places = await repos.place.listPlaces({});
  expect(places.length).toBeGreaterThanOrEqual(30);
  expect(places.some((p) => p.status !== "active")).toBe(false);

  const firstDetail = await repos.place.getPlaceDetail(places[0].id);
  expect(firstDetail).not.toBeNull();
  for (const rev of firstDetail!.reviews) {
    expect((rev as Record<string, unknown>).userId).toBeUndefined();
    expect(rev.authorLabel).toBe("Mahasiswa Undip");
  }

  // Login and report an active review -> review remains active until admin resolves
  await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
  const targetReview = firstDetail!.reviews[0];
  await repos.review.reportContent({ targetType: "review", targetId: targetReview.id, reason: "Spam" });
  const afterReport = await repos.place.getPlaceDetail(places[0].id);
  expect(afterReport!.reviews.some((r) => r.id === targetReview.id)).toBe(true);
});

test("supports atomic suggestPlace, menu merge, ban cascade, and excludes isSeed from trial KPIs", async () => {
  const repos = createMockRepositories();
  await repos.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });

  const suggested = await repos.place.suggestPlace({
    name: "Warung Uji Coba",
    category: "Warteg",
    zone: "Banjarsari",
    address: "Jl. Banjarsari No. 1",
    lat: -7.052,
    lng: 110.44,
    openingHours: "07:00 - 21:00",
    initialMenuName: "Nasi Telor",
    initialMenuCategory: "main",
    initialPrice: 10000,
  });
  expect(suggested.place.status).toBe("pending");
  // Hidden from public before approval
  const publicBefore = await repos.place.listPlaces({ search: "Warung Uji Coba" });
  expect(publicBefore).toHaveLength(0);

  await repos.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
  await repos.admin.resolvePlace(suggested.place.id, "active");
  const publicAfter = await repos.place.listPlaces({ search: "Warung Uji Coba" });
  expect(publicAfter).toHaveLength(1);
  expect(publicAfter[0].cheapestMainPrice).toBe(10000);

  // Trial metrics exclude seed entries on price/review/user counts
  const metrics = await repos.admin.getTrialMetrics();
  expect(metrics.activePlaces).toBeGreaterThanOrEqual(31);
  expect(metrics.nonSeedPriceEntries).toBe(1);
  expect(metrics.nonSeedReviews).toBe(0);
  expect(metrics.nonSeedActiveUsers).toBe(1);

  // Merge duplicate menu item transfers price entries
  const detail = await repos.place.getPlaceDetail(suggested.place.id);
  const second = await repos.price.submitPrice({
    placeId: suggested.place.id,
    menuName: "nasi telur",
    menuCategory: "main",
    price: 11000,
  });
  await repos.admin.mergeMenuItem(second.menuItem.id, detail!.menus[0].id);
  const updatedDetail = await repos.place.getPlaceDetail(suggested.place.id);
  expect(updatedDetail!.menus).toHaveLength(1);
  expect(updatedDetail!.menus[0].history).toHaveLength(2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/repositories/mock-repositories.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement repository interfaces, SSR-safe storage, and all 7 mock repository adapters**

Implement `src/lib/repositories/interfaces.ts` matching Section 7.2, SSR-safe `localStorage` store in `src/lib/repositories/mock/storage.ts` (falling back to an in-memory map when `typeof window === "undefined"`), and full mock implementations in `src/lib/repositories/mock/adapters.ts` enforcing auth checks, ban checks, validation rules, `suggestPlace` atomicity, `mergeMenuItem` / `hideMenuItem`, `setUserBan` cascade, analytics aggregations, and PII stripping.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/repositories/mock-repositories.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/repositories/ tests/repositories/mock-repositories.test.ts
git commit -m "feat(repositories): add Phase 1 repository contracts and localStorage mock adapters"
```

---

### Task 8: App Shell, Mobile-First Navigation, Auth (`/login`), & Profile (`/profil`)

**Files:**
- Create: `src/components/auth/AuthContext.tsx`, `src/components/shell/AppShell.tsx`, `src/components/ui/StateFeedback.tsx`, `src/components/ui/Icons.tsx`, `src/app/login/page.tsx`, `src/app/profil/page.tsx`
- Modify: `src/app/layout.tsx`
- Test: `tests/ui/auth-and-shell.test.tsx`

**Interfaces:**
- Consumes: `repositories.auth` (`src/lib/repositories/index.ts`), `sanitizeRedirectPath`
- Produces: `AuthProvider` / `useAuth()`, `AppShell` (mobile bottom bar with 4 primary routes `/`, `/peta`, `/dashboard`, `/profil`, plus `/admin` link when `user?.role === 'admin'` and Phase 1 mock simulation switcher), `StateFeedback` (`LoadingState`, `EmptyState`, `ErrorState`), `/login` (with `<Suspense>` around `useSearchParams()` for Next.js App Router production build compatibility), and `/profil`.

- [ ] **Step 1: Write the failing UI test (including Review Focus #5 redirect safety)**

```tsx
// tests/ui/auth-and-shell.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import LoginPage from "@/app/login/page";

const pushMock = vi.fn();
let mockSearch = "redirect=//evil.com";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: pushMock }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

test("blocks open redirect on login and redirects safely to /", async () => {
  const user = userEvent.setup();
  render(
    <AuthProvider>
      <LoginPage />
    </AuthProvider>
  );
  await user.type(screen.getByLabelText(/Email/i), "mahasiswa@example.com");
  await user.type(screen.getByLabelText(/Kata Sandi/i), "password123");
  await user.click(screen.getByRole("button", { name: /Masuk/i }));
  expect(pushMock).toHaveBeenCalledWith("/");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/ui/auth-and-shell.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `AuthContext`, `AppShell`, `StateFeedback`, custom domain SVG `Icons`, `/login`, and `/profil`**

Ensure every nav `<a href>` maps to an existing route (R-24), touch targets `min-h-11 min-w-11` (`44px`), visible labels on all inputs, `Escape` support where overlays open, and `/profil` shows personal price/review/place-suggestion history plus a clearly labeled `"Simulasi Akun (Fase 1 Mock)"` switcher (User vs Admin vs Logout) and reset mock data action.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/ui/auth-and-shell.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/ src/app/login/ src/app/profil/ src/app/layout.tsx tests/ui/auth-and-shell.test.tsx
git commit -m "feat(ui): build AppShell navigation, AuthContext, login, and profile pages"
```

---

### Task 9: Home Directory (`/`) & Interactive Tembalang Map (`/peta`)

**Files:**
- Create: `src/components/places/PlaceCard.tsx`, `src/components/places/PlaceFilters.tsx`, `src/components/map/TembalangMap.tsx`, `src/components/map/InteractiveMapClient.tsx`, `src/app/peta/page.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/ui/directory-and-map.test.tsx`

**Interfaces:**
- Consumes: `repositories.place.listPlaces`, `AppShell`, `StateFeedback`
- Produces: `/` directory with search, budget presets + custom `Rp X`, distance (GPS opt-in + fallback to Undip Gate), zone, category, min rating, `"Sepi Sekarang"` toggle, sort selector, and `/peta` interactive Leaflet/OSM map loaded via `next/dynamic(..., { ssr: false })` with color-coded markers and bottom preview card.

- [ ] **Step 1: Write the failing UI tests**

```tsx
// tests/ui/directory-and-map.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import HomePage from "@/app/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(""),
}));

test("filters directory by budget preset and Sepi Sekarang toggle", async () => {
  const user = userEvent.setup();
  render(
    <AuthProvider>
      <HomePage />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(5));
  await user.click(screen.getByRole("button", { name: /<= Rp 10rb/i }));
  await user.click(screen.getByRole("button", { name: /Sepi Sekarang/i }));
  const cards = screen.queryAllByTestId("place-card");
  for (const card of cards) {
    expect(card.textContent).toMatch(/Sepi/i);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/ui/directory-and-map.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/` directory components and `/peta` dynamic Leaflet map**

Import `leaflet/dist/leaflet.css` in the client map wrapper (`InteractiveMapClient.tsx`) loaded via `dynamic(..., { ssr: false })` inside `TembalangMap.tsx` with a reserved-height (`h-[65vh] min-h-[360px]`) loading skeleton. Style markers by VfM/price tier using green (`<= Rp 15rb`), amber (`Rp 15rb–25rb`), and slate (`> Rp 25rb`), and show a bottom sheet card on pin tap with `"Lihat Detail"` (`<Link href="/tempat/[id]">`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/ui/directory-and-map.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx src/app/peta/ src/components/places/ src/components/map/ tests/ui/directory-and-map.test.tsx
git commit -m "feat(ui): build food directory filters and interactive Leaflet Tembalang map"
```

---

### Task 10: Place Detail (`/tempat/[id]`), `< 30s` Quick Price Modal, Heatmap, & Anonymous Reviews

**Files:**
- Create: `src/components/places/PlaceDetailClient.tsx`, `src/components/places/QuickPriceModal.tsx`, `src/components/places/ReviewModal.tsx`, `src/components/places/CrowdHeatmapGrid.tsx`, `src/components/places/PriceHistoryDrawer.tsx`, `src/app/tempat/[id]/page.tsx`
- Test: `tests/ui/place-detail-and-price-modal.test.tsx`

**Interfaces:**
- Consumes: `repositories.place.getPlaceDetail`, `repositories.price.submitPrice`, `repositories.price.getPriceHistory`, `repositories.review.upsertReview`, `repositories.review.reportContent`, `repositories.crowd.submitCrowdReport`
- Produces: `PlaceDetailClient` (rendered by Next.js 15 async `params` page `src/app/tempat/[id]/page.tsx`), 3-step `< 30s` `QuickPriceModal` (with autocomplete new-menu option + quick Rp chips + optional 1-tap crowd level + `Escape` close), `ReviewModal`, `CrowdHeatmapGrid`, and `PriceHistoryDrawer`.

- [ ] **Step 1: Write the failing UI test**

```tsx
// tests/ui/place-detail-and-price-modal.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import { PlaceDetailClient } from "@/components/places/PlaceDetailClient";
import { repositories } from "@/lib/repositories";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/tempat/place-1",
}));

test("redirects guest to login on + Update Harga, and submits new price + optional crowd when logged in", async () => {
  const user = userEvent.setup();
  const list = await repositories.place.listPlaces({});
  const targetId = list[0].id;
  await repositories.auth.signOut();

  const { unmount } = render(
    <AuthProvider>
      <PlaceDetailClient placeId={targetId} />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByRole("button", { name: /\+ Update Harga/i })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: /\+ Update Harga/i }));
  expect(pushMock).toHaveBeenCalledWith(expect.stringMatching(/^\/login\?redirect=/));
  unmount();

  await repositories.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
  render(
    <AuthProvider>
      <PlaceDetailClient placeId={targetId} />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByRole("button", { name: /\+ Update Harga/i })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: /\+ Update Harga/i }));
  await user.clear(screen.getByLabelText(/Harga/i));
  await user.type(screen.getByLabelText(/Harga/i), "13500");
  await user.click(screen.getByRole("button", { name: /Sepi/i }));
  await user.click(screen.getByRole("button", { name: /Simpan Harga/i }));
  await waitFor(() => expect(screen.getByText(/Rp 13\.500/)).toBeInTheDocument());
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/ui/place-detail-and-price-modal.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/tempat/[id]` and modals (`QuickPriceModal`, `ReviewModal`, `CrowdHeatmapGrid`, `PriceHistoryDrawer`)**

Ensure `QuickPriceModal` defaults to the place's first main menu item so updating an existing price takes <= 3 taps, shows autocomplete suggestions when adding a new menu item, closes on `Escape`, validates `< 2000` / `> 150000` inline before submit, and notifies clearly if a `> 50%` anomaly price was queued as `flagged`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/ui/place-detail-and-price-modal.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/tempat/ src/components/places/ tests/ui/place-detail-and-price-modal.test.tsx
git commit -m "feat(ui): build place detail page, <30s quick price modal, heatmap, and reviews"
```

---

### Task 11: Public Analytics Dashboard (`/dashboard`) & Suggest Place (`/usul-tempat`)

**Files:**
- Create: `src/components/dashboard/AreaPriceChart.tsx`, `src/components/dashboard/PriceTrendChart.tsx`, `src/components/dashboard/BestUnderBudget.tsx`, `src/components/map/PinPickerMap.tsx`, `src/app/dashboard/page.tsx`, `src/app/usul-tempat/page.tsx`
- Test: `tests/ui/dashboard-and-suggest-place.test.tsx`

**Interfaces:**
- Consumes: `repositories.analytics.*`, `repositories.place.suggestPlace`, `CrowdHeatmapGrid`
- Produces: `/dashboard` (4 analytics sections with time/zone filters, question-driven titles per `antislop-ui`, accessible SVG charts + tables) and `/usul-tempat` (auth-guarded atomic place + map pin + initial menu/price submission).

- [ ] **Step 1: Write the failing UI test**

```tsx
// tests/ui/dashboard-and-suggest-place.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "@/components/auth/AuthContext";
import DashboardPage from "@/app/dashboard/page";
import SuggestPlacePage from "@/app/usul-tempat/page";
import { repositories } from "@/lib/repositories";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/dashboard",
}));

test("renders all 4 public analytics widgets and updates Best Under Rp X widget", async () => {
  const user = userEvent.setup();
  render(
    <AuthProvider>
      <DashboardPage />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByText(/Rata-Rata Harga/i)).toBeInTheDocument());
  expect(screen.getByText(/Heatmap Jam Ramai/i)).toBeInTheDocument();
  expect(screen.getByText(/Tren Kenaikan Harga/i)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /Rp 12rb/i }));
  expect(screen.getByText(/Makan Terbaik di Bawah Rp 12\.000/i)).toBeInTheDocument();
});

test("prompts login on /usul-tempat when unauthenticated", async () => {
  await repositories.auth.signOut();
  render(
    <AuthProvider>
      <SuggestPlacePage />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByRole("link", { name: /Masuk untuk Mengusulkan/i })).toBeInTheDocument());
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/ui/dashboard-and-suggest-place.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/dashboard` charts/widgets and `/usul-tempat` form + pin picker**

Build accessible custom SVG/HTML bar & trend charts with explicit contrast >= 3:1, question-phrased titles, honest empty/loading/error states, and `/usul-tempat` enforcing pin coordinates + initial menu & price (`>= 2000`, `<= 150000`) with redirect-to-login when unauthenticated.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/ui/dashboard-and-suggest-place.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/dashboard/ src/components/map/PinPickerMap.tsx src/app/dashboard/ src/app/usul-tempat/ tests/ui/dashboard-and-suggest-place.test.tsx
git commit -m "feat(ui): build public analytics dashboard and suggest-place workflow"
```

---

### Task 12: Admin Moderation Panel (`/admin`) & Full Verification Gate

**Files:**
- Create: `src/app/admin/page.tsx`
- Test: `tests/ui/admin-panel.test.tsx`

**Interfaces:**
- Consumes: `repositories.admin.*`, `AuthContext`
- Produces: `/admin` guarded for `role === 'admin'` with 4 tabs (`Tempat Makan`, `Flag Harga & Laporan`, `Ulasan, Menu & Akun`, `Metrik Uji Coba`), plus full verification of all Fase 1 checks.

- [ ] **Step 1: Write the failing UI test**

```tsx
// tests/ui/admin-panel.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import { AuthProvider } from "@/components/auth/AuthContext";
import AdminPage from "@/app/admin/page";
import { repositories } from "@/lib/repositories";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/admin",
}));

test("blocks non-admin users and displays moderation queues + trial KPIs for admin", async () => {
  await repositories.auth.signIn({ email: "mahasiswa@example.com", password: "password123" });
  const { unmount } = render(
    <AuthProvider>
      <AdminPage />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByText(/Akses khusus admin/i)).toBeInTheDocument());
  unmount();

  await repositories.auth.signIn({ email: "admin@tanggaltua.id", password: "password123" });
  render(
    <AuthProvider>
      <AdminPage />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByText(/Metrik Uji Coba/i)).toBeInTheDocument());
  expect(screen.getByText(/Tempat Makan/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/ui/admin-panel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `/admin` panel**

Implement role guard, pending place approval + coordinate/zone editor, active place edit/close controls, flagged price & community report resolution, duplicate menu `mergeMenuItem` / `hideMenuItem`, user ban toggle with `"Sembunyikan semua kontribusi aktif"` default checked, and live KPI progress against `30 / 300 / 100 / 30` excluding `isSeed` prices/reviews/users.

- [ ] **Step 4: Run full test suite, typecheck, lint, and production build**

Run: `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`
Expected: All unit & UI tests PASS, 0 TypeScript errors, 0 ESLint errors, clean production Next.js build.

- [ ] **Step 5: Verify interactive click-through & `antislop` Delivery Gate**

Start `npm run dev`, inspect desktop + mobile (`375px`) layouts across `/`, `/peta`, `/tempat/[id]`, `/dashboard`, `/usul-tempat`, `/login`, `/profil`, `/admin`, verify zero console errors and every interactive element works.

- [ ] **Step 6: Commit**

```bash
git add src/app/admin/ tests/ui/admin-panel.test.tsx
git commit -m "feat(ui): build admin moderation panel and complete Fase 1 frontend"
```
