# TanggalTua Fase 2 (Backend Supabase Integration) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect **TanggalTua**'s verified Fase 1 frontend to a production **Supabase** backend (PostgreSQL schema, non-PII public views, Row Level Security, server-enforced validation/moderation RPCs, instant email+password Auth with Cloudflare Turnstile, and an idempotent 32-place Tembalang pre-seed) behind the existing `RepositoryBundle` contract while keeping Fase 1's 77 mock tests green.

**Architecture:** All UI routes continue reading and writing strictly through `src/lib/repositories/interfaces.ts` (`repositories` in `src/lib/repositories/index.ts`). We extract pure DTO projection and analytics calculation helpers from `src/lib/repositories/mock/` into `src/lib/repositories/shared/`, add PostgreSQL migrations (`supabase/migrations/0001..0004.sql`) enforcing privacy, validation, rate limits, and admin permissions on the server, and implement `createSupabaseRepositories()` (`src/lib/repositories/supabase/`) selected cleanly via environment variables (`NEXT_PUBLIC_DATA_BACKEND=supabase` or Supabase URL/Key presence), while gating Fase 1 mock demo switchers off when Supabase mode is active.

**Tech Stack:** Next.js 16 (App Router, TypeScript), `@supabase/supabase-js`, PostgreSQL 15+ (Supabase RLS + PL/pgSQL RPCs), Cloudflare Turnstile (`challenges.cloudflare.com/turnstile/v0/api.js`), Vitest + Testing Library.

**Spec:** [PRD.md](../../../PRD.md) (v1.1 — Sections 5, 6, 7, 8, 9, 10)

## Global Constraints

- Adapter boundary: Preserve existing `RepositoryBundle` method signatures in `src/lib/repositories/interfaces.ts` (extending `SignInInput` and `SignUpInput` only with optional `captchaToken?: string` so all Fase 1 UI and 77 tests continue passing unchanged).
- Dual-mode safety: When `NEXT_PUBLIC_DATA_BACKEND` is `"mock"` or Supabase env vars are absent (default in Vitest and offline dev), `repositories` resolves to `createMockRepositories()`. When Supabase mode is active, `MOCK_DEMO_ACCOUNTS` presets and `resetMockDatabase` controls MUST NOT render in `AppShell`, `/login`, or `/profil`.
- Instant Auth + Turnstile: Email + password signup without email confirmation link (`PRD.md` Section 5.1 & Decision 1A), protected by Cloudflare Turnstile `captchaToken` forwarded to `supabase.auth.signUp` and `supabase.auth.signInWithPassword` whenever `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set.
- Strict Privacy & Zero PII Leakage (`PRD.md` Section 6.4): Direct `SELECT` on `profiles`, `reviews`, `price_entries`, and `crowd_reports` is restricted via RLS to row owner (`auth.uid()`) or `is_admin()`. Anonymous/public reads MUST query non-PII `public_*_view` views that omit `user_id` and `email` (`author_label = 'Mahasiswa Undip'`).
- Server-Enforced Validation & Rate Limits (`PRD.md` Section 5.4): Hard check `2000 <= price <= 150000`, `> 50%` anomaly deviation against median of last 3 `active` entries when `>= 2` prior active entries exist (`active` vs `flagged`), 24h identical-price duplicate guard, `10` price entries/hour/user, `1` review per `(place_id, user_id)` (non-editable if `rejected`), `1` crowd report per `(place_id, user_id)` per `60` minutes, and `is_banned = false` check on all write RPCs.
- Production Pre-Seed (`PRD.md` Decision 2A & Section 8): `0004_seed_tembalang.sql` seeds the 32 real active Tembalang `places` and 106 base `menu_items` (`is_seed = true`) idempotently (`ON CONFLICT DO NOTHING`) with **zero** seeded `price_entries`, `reviews`, or `crowd_reports` so `rpc_admin_get_trial_metrics()` measures community trial targets (`30` places, `300` non-seed prices, `100` non-seed reviews, `30` non-seed active users) honestly from zero.
- Anti-slop UI parity: Any new UI elements (Turnstile container, Supabase error states) must obey `design.md` (`min-h-11`, WCAG AA contrast, zero em-dashes `—`, zero emojis, explicit error/loading states).

## Review Focus

1. **Direct PostgREST PII Harvesting (`0002_rls_and_views.sql`):** Anonymous/standard JWT holders querying `/rest/v1/reviews`, `/rest/v1/price_entries`, `/rest/v1/crowd_reports`, or `/rest/v1/profiles` directly must never see other users' `user_id` or `email`; public reads must go strictly through `public_*_view` (`security_invoker = false`). *(Pinned in Task 4)*
2. **Mock Switcher Leak in Supabase Mode (`AppShell.tsx`, `login/page.tsx`, `profil/page.tsx`):** When `isMockBackendEnabled()` is `false` (`getDataBackendMode() === "supabase"`), `Akun Mahasiswa`, `Akun Admin`, and `Reset Data Simulasi` buttons must never render in DOM or be callable from UI. *(Pinned in Task 2)*
3. **Server-Side Anomaly Baseline & Banned Writer Guards (`0003_rpc_functions.sql`):** Calling `rpc_submit_price` directly via RPC with `< 2` prior active entries (ignoring `rejected`/`flagged` history) must insert as `'active'`; calling any write RPC as a `is_banned = true` user must raise `42501`; calling any `rpc_admin_*` as a non-admin must raise `42501`. *(Pinned in Task 5)*
4. **Idempotent Pre-Seed With Zero Fake Trial Data (`0004_seed_tembalang.sql`):** Generated SQL seed must insert 32 active `places` (`is_seed = true`) and base `menu_items` (`is_seed = true`) with deterministic UUIDs and `ON CONFLICT (id) DO NOTHING`, and zero `price_entries`, `reviews`, `crowd_reports`, or `pending` demo places. *(Pinned in Task 6)*
5. **Turnstile Token Guard & Auth Subscription Lifecycle (`TurnstileWidget.tsx`, `supabase/auth.ts`):** When `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is configured, submitting `/login` without a resolved `captchaToken` must fail inline before calling Supabase Auth, and a failed `signIn`/`signUp` must reset the widget token for retry; `onAuthStateChange` must notify subscribers without redundant render loops. *(Pinned in Tasks 2 & 8)*

---

## File Structure Overview

- `.env.example` — Template environment variables for Supabase and Cloudflare Turnstile
- `src/lib/config/env.ts` — Typed runtime backend selector (`"mock" | "supabase"`) and public env readers
- `src/components/auth/TurnstileWidget.tsx` — Optional Cloudflare Turnstile client widget gated by `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `supabase/migrations/0001_schema.sql` — Core tables, constraints, indexes, and `auth.users` -> `profiles` trigger
- `supabase/migrations/0002_rls_and_views.sql` — Strict RLS policies and PII-free public views
- `supabase/migrations/0003_rpc_functions.sql` — Server-enforced write, moderation, analytics, and KPI PL/pgSQL RPCs
- `scripts/generate-supabase-seed.mjs` & `supabase/migrations/0004_seed_tembalang.sql` — Deterministic generator & idempotent pre-seed SQL for 32 Tembalang places + base menus
- `src/lib/supabase/client.ts` — Browser/isomorphic `@supabase/supabase-js` client factory
- `src/lib/repositories/shared/` — Extracted pure projection & analytics helpers shared between `mock` and `supabase` adapters
- `src/lib/repositories/supabase/` — Full `SupabaseRepository` implementations (`auth.ts`, `places.ts`, `prices.ts`, `reviews.ts`, `crowd.ts`, `analytics.ts`, `admin.ts`, `index.ts`)
- `docs/supabase-setup.md` — Step-by-step cloud setup, SQL migration order, admin bootstrap, and deployment guide
- `tests/supabase/` — Unit, SQL migration static invariant, Turnstile, and mocked Supabase repository contract tests

---

### Task 1: Dependencies, Environment Contract, & Backend Mode Selector

**Files:**
- Create: `.env.example`, `src/lib/config/env.ts`
- Modify: `package.json`, `src/lib/repositories/interfaces.ts`
- Test: `tests/supabase/env-config.test.ts`

**Interfaces:**
- Consumes: `src/lib/repositories/interfaces.ts` (`SignInInput`, `SignUpInput`)
- Produces:
  - `getDataBackendMode(env?: Record<string, string | undefined>): "mock" | "supabase"`
  - `isMockBackendEnabled(env?: Record<string, string | undefined>): boolean`
  - `getPublicSupabaseConfig(env?: Record<string, string | undefined>): { url: string; anonKey: string } | null`
  - `getTurnstileSiteKey(env?: Record<string, string | undefined>): string | null`
  - Optional `captchaToken?: string` added to `SignInInput` and `SignUpInput`

- [ ] **Step 1: Install `@supabase/supabase-js`**

Run in `d:\PROJEK\TanggalTua`:
`npm install @supabase/supabase-js` *(use `BypassSandbox: true` only if network registry fails inside sandbox)*

- [ ] **Step 2: Write the failing test**

```ts
// tests/supabase/env-config.test.ts
import {
  getDataBackendMode,
  getPublicSupabaseConfig,
  getTurnstileSiteKey,
  isMockBackendEnabled,
} from "@/lib/config/env";

test("defaults to mock backend when Supabase env vars or mode flag are absent", () => {
  expect(getDataBackendMode({})).toBe("mock");
  expect(isMockBackendEnabled({})).toBe(true);
  expect(getPublicSupabaseConfig({})).toBeNull();
  expect(getTurnstileSiteKey({})).toBeNull();
});

test("selects supabase backend when configured and respects explicit mock override", () => {
  const supabaseEnv = {
    NEXT_PUBLIC_SUPABASE_URL: "https://demo.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-123",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAA",
  };
  expect(getDataBackendMode(supabaseEnv)).toBe("supabase");
  expect(isMockBackendEnabled(supabaseEnv)).toBe(false);
  expect(getPublicSupabaseConfig(supabaseEnv)).toEqual({
    url: "https://demo.supabase.co",
    anonKey: "anon-key-123",
  });
  expect(getTurnstileSiteKey(supabaseEnv)).toBe("0x4AAAAAAA");
  expect(
    getDataBackendMode({ ...supabaseEnv, NEXT_PUBLIC_DATA_BACKEND: "mock" })
  ).toBe("mock");
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/supabase/env-config.test.ts`
Expected: FAIL (`Cannot find module '@/lib/config/env'`)

- [ ] **Step 4: Implement `src/lib/config/env.ts`, `.env.example`, and `captchaToken?` on `interfaces.ts`**

Important Next.js note: inside client bundles, Next.js only inlines direct `process.env.NEXT_PUBLIC_*` property accesses, so default `env` inside `src/lib/config/env.ts` by reading `{ NEXT_PUBLIC_DATA_BACKEND: process.env.NEXT_PUBLIC_DATA_BACKEND, NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY }`. Throw an explicit Error only if `NEXT_PUBLIC_DATA_BACKEND === "supabase"` while `url` or `anonKey` is missing. Add `captchaToken?: string` to `SignInInput` and `SignUpInput` in `src/lib/repositories/interfaces.ts` and document all 4 env vars in `.env.example`.

- [ ] **Step 5: Run tests and typecheck to verify they pass**

Run: `npx vitest run tests/supabase/env-config.test.ts` and `npm run typecheck`
Expected: PASS (2 tests passed, 0 type errors)

- [ ] **Step 6: Commit**

```bash
git add .env.example package.json package-lock.json src/lib/config/env.ts src/lib/repositories/interfaces.ts tests/supabase/env-config.test.ts
git commit -m "feat(supabase): add Supabase dependency, env config selector, and captchaToken auth input"
```

---

### Task 2: Gate Fase 1 Mock Switchers & Add Cloudflare Turnstile Widget

**Files:**
- Create: `src/components/auth/TurnstileWidget.tsx`
- Modify: `src/components/auth/AuthContext.tsx`, `src/components/shell/AppShell.tsx`, `src/app/login/page.tsx`, `src/app/profil/page.tsx`
- Test: `tests/supabase/mock-gate-and-turnstile.test.tsx`

**Interfaces:**
- Consumes: `isMockBackendEnabled`, `getTurnstileSiteKey` from `src/lib/config/env.ts`, `SignInInput`/`SignUpInput`
- Produces: `TurnstileWidget` (`{ siteKey: string; onTokenChange: (token: string | null) => void; resetSignal: number }`), conditional `isMockMode` gating across `AuthContext`, `AppShell`, `/login`, and `/profil`.

- [ ] **Step 1: Write the failing UI tests (including Review Focus #2 and #5)**

```tsx
// tests/supabase/mock-gate-and-turnstile.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(""),
}));

vi.mock("@/lib/repositories", () => ({
  repositories: {
    auth: {
      getSession: vi.fn().mockResolvedValue(null),
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn().mockResolvedValue(undefined),
      getMyContributions: vi.fn(),
      subscribe: vi.fn(() => () => {}),
    },
    resetMockDatabase: vi.fn(),
  },
}));

test("hides mock demo switchers when NEXT_PUBLIC_DATA_BACKEND=supabase and requires Turnstile token when siteKey is set", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  vi.stubEnv("NEXT_PUBLIC_DATA_BACKEND", "supabase");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4TESTKEY");
  vi.resetModules();

  const { AuthProvider } = await import("@/components/auth/AuthContext");
  const { default: LoginPage } = await import("@/app/login/page");
  const { AppShell } = await import("@/components/shell/AppShell");

  const user = userEvent.setup();
  render(
    <AuthProvider>
      <AppShell>
        <LoginPage />
      </AppShell>
    </AuthProvider>
  );

  expect(screen.queryByRole("button", { name: /Akun Admin/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Simulasi Fase 1/i })).not.toBeInTheDocument();

  await user.type(screen.getByLabelText(/Email/i), "mhs@example.com");
  await user.type(screen.getByLabelText(/Kata Sandi/i), "password123");
  await user.click(screen.getByRole("button", { name: /^Masuk$/i }));
  expect(screen.getByText(/Verifikasi keamanan/i)).toBeInTheDocument();

  vi.unstubAllEnvs();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/mock-gate-and-turnstile.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `TurnstileWidget.tsx` and gate mock UI across `AuthContext`, `AppShell`, `/login`, `/profil`**

Implement `TurnstileWidget.tsx` loading `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` cleanly with `defer`/`async`, explicit reserved `min-h-[65px]` container (`antislop` R-40), `onTokenChange(null)` on expiration/error/reset, and clean `window.turnstile.remove(widgetId)` on unmount.
In `AppShell.tsx`, `login/page.tsx`, and `profil/page.tsx`, render `Simulasi Fase 1` / `MOCK_DEMO_ACCOUNTS` / `Reset Data Simulasi` ONLY when `isMockBackendEnabled()` is `true` (keeping `AuthContext.resetMockDatabase` throwing a clear error if called outside mock mode). In `login/page.tsx`, when `getTurnstileSiteKey()` is non-null, render `TurnstileWidget`, require `captchaToken` before submitting (`"Selesaikan verifikasi keamanan terlebih dahulu."`), pass `captchaToken` into `signIn`/`signUp`, and increment `resetSignal` in `catch` when auth fails.

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `npx vitest run tests/supabase/mock-gate-and-turnstile.test.tsx`, `npm test`, and `npm run typecheck`
Expected: PASS (new tests + all 77 Fase 1 tests pass!)

- [ ] **Step 5: Commit**

```bash
git add src/components/auth/ src/components/shell/AppShell.tsx src/app/login/page.tsx src/app/profil/page.tsx tests/supabase/mock-gate-and-turnstile.test.tsx
git commit -m "feat(auth): gate mock switchers by backend mode and add Turnstile widget"
```

---

### Task 3: Supabase SQL Migration 0001 — Core Schema, Constraints, Indexes, & Profile Trigger

**Files:**
- Create: `supabase/migrations/0001_schema.sql`
- Test: `tests/supabase/migrations.test.ts`

**Interfaces:**
- Consumes: `PRD.md` Section 7.1, `src/lib/domain/constants.ts`, `src/lib/domain/types.ts`
- Produces: `supabase/migrations/0001_schema.sql` defining tables `profiles`, `places`, `menu_items`, `price_entries`, `reviews`, `crowd_reports`, `moderation_reports`, check constraints (`price BETWEEN 2000 AND 150000`, `level BETWEEN 1 AND 3`, ratings `BETWEEN 1 AND 5`, comment `<= 500` chars, status unions, Tembalang 8 zones, place/menu categories), `UNIQUE (place_id, user_id)` on `reviews`, `is_seed boolean` columns, performance indexes, and `handle_new_user()` trigger on `auth.users`.

- [ ] **Step 1: Write the failing static SQL invariant test**

```ts
// tests/supabase/migrations.test.ts
import fs from "node:fs";
import path from "node:path";
import { TEMBALANG_ZONES, PLACE_CATEGORIES, PRICE_BOUNDS } from "@/lib/domain/constants";

test("0001_schema.sql defines all 7 PRD tables, constraints, unique review rule, and handle_new_user trigger", () => {
  const sql = fs.readFileSync(path.resolve("supabase/migrations/0001_schema.sql"), "utf8");
  for (const table of [
    "profiles",
    "places",
    "menu_items",
    "price_entries",
    "reviews",
    "crowd_reports",
    "moderation_reports",
  ]) {
    expect(sql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, "i"));
  }
  for (const zone of TEMBALANG_ZONES) {
    expect(sql).toContain(`'${zone}'`);
  }
  for (const cat of PLACE_CATEGORIES) {
    expect(sql).toContain(`'${cat}'`);
  }
  expect(sql).toContain(`${PRICE_BOUNDS.min}`);
  expect(sql).toContain(`${PRICE_BOUNDS.max}`);
  expect(sql).toMatch(/UNIQUE\s*\(\s*place_id\s*,\s*user_id\s*\)/i);
  expect(sql).toContain("handle_new_user");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: FAIL (`ENOENT: no such file or directory ... 0001_schema.sql`)

- [ ] **Step 3: Author `supabase/migrations/0001_schema.sql`**

Include `CREATE EXTENSION IF NOT EXISTS pgcrypto;`, all 7 tables with `uuid PRIMARY KEY DEFAULT gen_random_uuid()`, nullable `created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL` on `places` and `menu_items` (supporting seed inserts), `NOT NULL` `user_id` on `price_entries`, `reviews`, `crowd_reports`, `is_seed boolean NOT NULL DEFAULT false` on `places`, `menu_items`, `price_entries`, `reviews`, `crowd_reports`, helper trigger `set_updated_at()` on `reviews`, `handle_new_user()` `SECURITY DEFINER` trigger creating `public.profiles` on `auth.users` insert, and composite indexes for directory, price history, rate-limit lookups, and heatmap queries.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0001_schema.sql tests/supabase/migrations.test.ts
git commit -m "feat(db): add Supabase core schema, constraints, indexes, and auth profile trigger"
```

---

### Task 4: Supabase SQL Migration 0002 — Privacy-Preserving Public Views & Strict RLS

**Files:**
- Create: `supabase/migrations/0002_rls_and_views.sql`
- Modify: `tests/supabase/migrations.test.ts`

**Interfaces:**
- Consumes: `supabase/migrations/0001_schema.sql`
- Produces: `supabase/migrations/0002_rls_and_views.sql` enabling RLS on all 7 tables, helper `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public`), strict owner/admin `SELECT` policies on raw tables containing `user_id`/`email`, and PII-free public views (`public_places_view`, `public_menu_items_view`, `public_price_entries_view`, `public_reviews_view`, `public_crowd_reports_view`) granted to `anon, authenticated`.

- [ ] **Step 1: Add failing test for Review Focus #1 (RLS & PII-free views) in `tests/supabase/migrations.test.ts`**

```ts
test("0002_rls_and_views.sql enables RLS on all tables and exposes PII-free public views", () => {
  const sql = fs.readFileSync(path.resolve("supabase/migrations/0002_rls_and_views.sql"), "utf8");
  for (const table of [
    "profiles",
    "places",
    "menu_items",
    "price_entries",
    "reviews",
    "crowd_reports",
    "moderation_reports",
  ]) {
    expect(sql).toMatch(
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, "i")
    );
  }
  expect(sql).toContain("CREATE OR REPLACE VIEW public.public_reviews_view");
  expect(sql).toContain("'Mahasiswa Undip'::text AS author_label");
  expect(sql).toContain("(r.user_id = auth.uid()) AS is_own");
  expect(sql).not.toMatch(/CREATE POLICY.*reviews.*FOR SELECT.*TO anon/i);
  expect(sql).not.toMatch(/CREATE POLICY.*price_entries.*FOR SELECT.*TO anon/i);
  expect(sql).toContain("GRANT SELECT ON public.public_reviews_view TO anon, authenticated");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: FAIL

- [ ] **Step 3: Author `supabase/migrations/0002_rls_and_views.sql`**

Ensure:
- `public.is_admin()` checks `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND NOT is_banned)`.
- `profiles`: `SELECT` only `auth.uid() = id OR public.is_admin()`; no direct client `INSERT`/`UPDATE` on `role` or `is_banned`.
- `places`, `menu_items`, `price_entries`, `reviews`, `crowd_reports`, `moderation_reports`: raw table `SELECT` scoped strictly to own rows (`auth.uid() = user_id` / `created_by` / `reporter_id`) or `public.is_admin()`; raw table direct `INSERT`/`UPDATE`/`DELETE` disabled for regular users (writes go through `0003_rpc_functions.sql` `SECURITY DEFINER` RPCs!).
- Public views (`public_places_view`, `public_menu_items_view`, `public_price_entries_view`, `public_reviews_view`, `public_crowd_reports_view`) use default owner security (`security_invoker` false), filter strictly to `status = 'active'` (and active parent place/menu), and **never select `user_id`, `created_by`, or `email`**!

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_rls_and_views.sql tests/supabase/migrations.test.ts
git commit -m "feat(db): add Supabase RLS policies and PII-free public views"
```

---

### Task 5: Supabase SQL Migration 0003 — Server-Side Validation, Moderation, & Admin RPCs

**Files:**
- Create: `supabase/migrations/0003_rpc_functions.sql`
- Modify: `tests/supabase/migrations.test.ts`

**Interfaces:**
- Consumes: `supabase/migrations/0001_schema.sql`, `supabase/migrations/0002_rls_and_views.sql`, `PRD.md` Sections 5.4, 5.9, 7.2
- Produces: PostgreSQL `SECURITY DEFINER` RPCs (`SET search_path = public, auth`):
  - `rpc_get_my_contributions()`
  - `rpc_suggest_place(p_name, p_category, p_zone, p_address, p_lat, p_lng, p_opening_hours, p_initial_menu_name, p_initial_menu_category, p_initial_price)`
  - `rpc_submit_price(p_place_id, p_menu_item_id, p_menu_name, p_menu_category, p_price)`
  - `rpc_upsert_review(p_place_id, p_portion_rating, p_taste_rating, p_cleanliness_rating, p_comment, p_tags)`
  - `rpc_submit_crowd_report(p_place_id, p_level)`
  - `rpc_report_content(p_target_type, p_target_id, p_reason)`
  - `rpc_admin_get_queue()`
  - `rpc_admin_resolve_place(p_place_id, p_decision, p_patch)`
  - `rpc_admin_update_active_place(p_place_id, p_patch)`
  - `rpc_admin_resolve_price_flag(p_price_id, p_decision)`
  - `rpc_admin_resolve_review(p_review_id, p_decision)`
  - `rpc_admin_merge_menu_item(p_source_id, p_target_id)`
  - `rpc_admin_hide_menu_item(p_menu_id, p_reason)`
  - `rpc_admin_set_user_ban(p_user_id, p_banned, p_hide_existing)`
  - `rpc_admin_get_trial_metrics()`

- [ ] **Step 1: Add failing test for Review Focus #3 (server-side validation, anomaly baseline, admin & ban guards)**

```ts
test("0003_rpc_functions.sql enforces auth/ban guards, price limits, anomaly baseline, and admin RPCs", () => {
  const sql = fs.readFileSync(path.resolve("supabase/migrations/0003_rpc_functions.sql"), "utf8");
  for (const fn of [
    "rpc_get_my_contributions",
    "rpc_suggest_place",
    "rpc_submit_price",
    "rpc_upsert_review",
    "rpc_submit_crowd_report",
    "rpc_report_content",
    "rpc_admin_get_queue",
    "rpc_admin_resolve_place",
    "rpc_admin_update_active_place",
    "rpc_admin_resolve_price_flag",
    "rpc_admin_resolve_review",
    "rpc_admin_merge_menu_item",
    "rpc_admin_hide_menu_item",
    "rpc_admin_set_user_ban",
    "rpc_admin_get_trial_metrics",
  ]) {
    expect(sql).toMatch(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\b`, "i"));
  }
  expect(sql).toContain("SET search_path = public");
  expect(sql).toContain("42501");
  expect(sql).toContain("is_banned");
  expect(sql).toContain("is_seed = false");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: FAIL

- [ ] **Step 3: Author `supabase/migrations/0003_rpc_functions.sql`**

Implement every RPC using `SECURITY DEFINER` + `SET search_path = public, auth`, enforcing:
- `require_active_contributor()`: requires `auth.uid()` non-null and `profiles.is_banned = false` (raises `42501`).
- `require_admin()`: requires `public.is_admin()` (raises `42501`).
- `rpc_submit_price`: checks active place/menu, `2000..150000`, `10/hr` cap, `24h` identical price guard, computes median of last 3 `status = 'active'` entries for `menu_item_id` (only flagging `'flagged'` when `>= 2` prior active entries exist and `ABS(p_price - median) > median * 0.50`).
- `rpc_suggest_place`: validates `2000..150000`, `10/hr` cap, valid lat/lng (`!(lat = 0 AND lng = 0)`), atomically inserts `places` (`pending`) + `menu_items` (`active`) + `price_entries` (`active`).
- `rpc_upsert_review`: blocks updates to `'rejected'` reviews, validates ratings `1..5` and comment `<= 500`, upserts on `(place_id, user_id)`, returns public review projection.
- `rpc_submit_crowd_report`: enforces 60-minute per-place cooldown.
- `rpc_report_content`: checks target exists, inserts `moderation_reports` (`open`) without mutating target's `active` status.
- Admin RPCs: mirror `MockAdapter` semantics exactly (`resolve_place` cascades `'rejected'` to child `menu_items` and `price_entries`, `merge_menu_item` checks same `place_id` + `source_id <> target_id`, `set_user_ban` blocks self-ban and cascades `'rejected'` when `p_banned AND p_hide_existing`, `get_trial_metrics` excludes `is_seed = true` from prices/reviews/active users, `GRANT EXECUTE` strictly to `authenticated` only on write/admin RPCs!).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0003_rpc_functions.sql tests/supabase/migrations.test.ts
git commit -m "feat(db): add Supabase server-side validation, moderation, and analytics RPCs"
```

---

### Task 6: Idempotent Pre-Seed SQL Generator (`0004_seed_tembalang.sql`)

**Files:**
- Create: `scripts/generate-supabase-seed.mjs`, `supabase/migrations/0004_seed_tembalang.sql`
- Modify: `tests/supabase/migrations.test.ts`

**Interfaces:**
- Consumes: `src/lib/seed/tembalang.ts` (32 active Tembalang places + 106 base menu items)
- Produces: `scripts/generate-supabase-seed.mjs` (deterministic UUIDv5-style mapper from `p01..p32` / `m01..m106` so re-runs are 100% deterministic) and `supabase/migrations/0004_seed_tembalang.sql` inserting ONLY the 32 `active` `places` (`is_seed = true`) and their base `menu_items` (`is_seed = true`) with `ON CONFLICT (id) DO NOTHING` — and **zero** `price_entries`, `reviews`, `crowd_reports`, or `pending` demo rows.

- [ ] **Step 1: Add failing test for Review Focus #4 in `tests/supabase/migrations.test.ts`**

```ts
test("0004_seed_tembalang.sql idempotently pre-seeds 32 active places and base menus with zero fake prices/reviews", () => {
  const sql = fs.readFileSync(path.resolve("supabase/migrations/0004_seed_tembalang.sql"), "utf8");
  const placeMatches = sql.match(/INSERT INTO public\.places\b/gi) ?? [];
  const menuMatches = sql.match(/INSERT INTO public\.menu_items\b/gi) ?? [];
  expect(placeMatches.length).toBeGreaterThanOrEqual(1);
  expect(menuMatches.length).toBeGreaterThanOrEqual(1);
  expect(sql).toContain("ON CONFLICT (id) DO NOTHING");
  expect(sql).not.toMatch(/INSERT INTO public\.(price_entries|reviews|crowd_reports|moderation_reports)\b/i);
  expect(sql).not.toContain("'pending'");
  // Verify exact 32 places and >= 90 menus appear with is_seed = true
  const uuidRows = sql.match(/'[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'/gi) ?? [];
  expect(uuidRows.length).toBeGreaterThanOrEqual(32 + 90);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `scripts/generate-supabase-seed.mjs` and generate `supabase/migrations/0004_seed_tembalang.sql`**

Build a deterministic UUIDv5 generator (`crypto.createHash("sha1")` with fixed TanggalTua namespace UUID) in `scripts/generate-supabase-seed.mjs` that transpiles `src/lib/seed/tembalang.ts` cleanly using the already-installed `typescript` compiler (`ts.transpileModule` to CommonJS) to extract the real 32 `active` places (`p01..p32`) and their `menuItems`, emitting properly SQL-escaped `INSERT INTO public.places ... ON CONFLICT (id) DO NOTHING;` and `INSERT INTO public.menu_items ... ON CONFLICT (id) DO NOTHING;` statements wrapped in `BEGIN; ... COMMIT;`. Add `"db:seed-sql": "node scripts/generate-supabase-seed.mjs"` to `package.json`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/supabase/migrations.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/generate-supabase-seed.mjs supabase/migrations/0004_seed_tembalang.sql package.json tests/supabase/migrations.test.ts
git commit -m "feat(db): generate idempotent pre-seed SQL for 32 Tembalang places and base menus"
```

---

### Task 7: Supabase Client & Shared Projections / Analytics Extraction

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/repositories/shared/projections.ts`, `src/lib/repositories/shared/analytics.ts`
- Modify: `src/lib/repositories/mock/projections.ts`, `src/lib/repositories/mock/analytics.ts`, `src/lib/repositories/mock/adapters.ts`
- Test: `tests/supabase/shared-helpers.test.ts`

**Interfaces:**
- Consumes: `@supabase/supabase-js`, `src/lib/config/env.ts`, `src/lib/domain/*`
- Produces:
  - `getSupabaseClient(): SupabaseClient` (lazy singleton created from `getPublicSupabaseConfig()`, safe when unused in mock mode)
  - Shared pure `PublicAnalyticsRows` & `PublicProjectionRows` helpers in `src/lib/repositories/shared/projections.ts` and `src/lib/repositories/shared/analytics.ts` usable by both `MockRepository` and `SupabaseRepository` without requiring `userId` on public view rows and without duplicating VfM/filter/sort/heatmap/trend math!

- [ ] **Step 1: Write the failing test**

```ts
// tests/supabase/shared-helpers.test.ts
import { createSupabaseClientForConfig } from "@/lib/supabase/client";
import { computeAreaPriceStatsFromRows } from "@/lib/repositories/shared/analytics";

test("throws clear Indonesian error when creating Supabase client without config and shares pure analytics", () => {
  expect(() => createSupabaseClientForConfig(null)).toThrow(/NEXT_PUBLIC_SUPABASE_URL/i);
  const stats = computeAreaPriceStatsFromRows({
    places: [],
    menuItems: [],
    priceEntries: [],
    reviews: [],
    crowdReports: [],
  });
  expect(stats).toHaveLength(8);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/shared-helpers.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/supabase/client.ts` and extract shared pure helpers**

Refactor `mock/projections.ts` and `mock/analytics.ts` cleanly to re-export or wrap the shared pure functions in `src/lib/repositories/shared/projections.ts` and `src/lib/repositories/shared/analytics.ts` (avoiding `userId` dependency on public projections so `SupabaseRepository` can pass anonymized `PublicPricePoint` / `PublicReview` / `CrowdReport` shapes cleanly!). Verify all 10 tests in `tests/repositories/mock-repositories.test.ts` remain green!

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `npx vitest run tests/supabase/shared-helpers.test.ts tests/repositories/mock-repositories.test.ts` and `npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/supabase/ src/lib/repositories/shared/ src/lib/repositories/mock/ tests/supabase/shared-helpers.test.ts
git commit -m "refactor(repositories): extract shared projection/analytics helpers and add Supabase client"
```

---

### Task 8: Supabase Auth, Place, Price, Review, & Crowd Repository Adapters

**Files:**
- Create: `src/lib/repositories/supabase/mappers.ts`, `src/lib/repositories/supabase/auth.ts`, `src/lib/repositories/supabase/places.ts`, `src/lib/repositories/supabase/prices.ts`, `src/lib/repositories/supabase/reviews.ts`, `src/lib/repositories/supabase/crowd.ts`
- Test: `tests/supabase/supabase-core-repos.test.ts`

**Interfaces:**
- Consumes: `SupabaseClient`, `src/lib/repositories/interfaces.ts`, `src/lib/repositories/shared/projections.ts`
- Produces: `createSupabaseAuthRepository(client)`, `createSupabasePlaceRepository(client)`, `createSupabasePriceRepository(client)`, `createSupabaseReviewRepository(client)`, `createSupabaseCrowdRepository(client)` implementing exact `AuthRepository`, `PlaceRepository`, `PriceRepository`, `ReviewRepository`, `CrowdRepository` contracts.

- [ ] **Step 1: Write the failing unit/contract tests (mocking `SupabaseClient` query/auth/rpc calls)**

```ts
// tests/supabase/supabase-core-repos.test.ts
import { createSupabaseAuthRepository } from "@/lib/repositories/supabase/auth";
import { createSupabasePlaceRepository } from "@/lib/repositories/supabase/places";
import { createSupabasePriceRepository } from "@/lib/repositories/supabase/prices";
import { createSupabaseReviewRepository } from "@/lib/repositories/supabase/reviews";
import { createSupabaseCrowdRepository } from "@/lib/repositories/supabase/crowd";

test("forwards captchaToken to signUp/signIn and strips/maps Supabase rows cleanly", async () => {
  const signUpMock = vi.fn().mockResolvedValue({
    data: { user: { id: "u1", email: "a@example.com" }, session: {} },
    error: null,
  });
  const rpcMock = vi.fn().mockResolvedValue({ data: { prices: [], reviews: [], suggestedPlaces: [] }, error: null });
  const fakeClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1", email: "a@example.com" } }, error: null }),
      signUp: signUpMock,
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: "u1", role: "user", is_banned: false, created_at: "2026-12-05T00:00:00Z" },
        error: null,
      }),
    })),
    rpc: rpcMock,
  } as never;

  const authRepo = createSupabaseAuthRepository(fakeClient);
  const profile = await authRepo.signUp({ email: "a@example.com", password: "password123", captchaToken: "tok-1" });
  expect(signUpMock).toHaveBeenCalledWith({
    email: "a@example.com",
    password: "password123",
    options: { captchaToken: "tok-1" },
  });
  expect(profile.role).toBe("user");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/supabase-core-repos.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `mappers.ts`, `auth.ts`, `places.ts`, `prices.ts`, `reviews.ts`, `crowd.ts`**

Ensure:
- Reads (`listPlaces`, `getPlaceDetail`, `getPriceHistory`, `listPublicReviews`, `getPlaceCrowdSummary`) query ONLY `public_places_view`, `public_menu_items_view`, `public_price_entries_view`, `public_reviews_view`, `public_crowd_reports_view` (never raw tables for public paths!).
- Writes (`suggestPlace`, `submitPrice`, `upsertReview`, `reportContent`, `submitCrowdReport`) invoke the exact `rpc_*` functions from `0003_rpc_functions.sql` and translate Postgres error codes/messages into clean Indonesian `Error` instances.
- `createSupabaseAuthRepository` wires `onAuthStateChange` cleanly into `subscribe(listener)` and caches/unsubscribes without infinite refresh loops.

- [ ] **Step 4: Run tests and typecheck to verify they pass**

Run: `npx vitest run tests/supabase/supabase-core-repos.test.ts` and `npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/repositories/supabase/ tests/supabase/supabase-core-repos.test.ts
git commit -m "feat(supabase): implement Auth, Place, Price, Review, and Crowd Supabase repositories"
```

---

### Task 9: Supabase Analytics & Admin Adapters + `repositories` Factory Switch

**Files:**
- Create: `src/lib/repositories/supabase/analytics.ts`, `src/lib/repositories/supabase/admin.ts`, `src/lib/repositories/supabase/index.ts`
- Modify: `src/lib/repositories/index.ts`
- Test: `tests/supabase/supabase-analytics-admin.test.ts`

**Interfaces:**
- Consumes: `src/lib/repositories/shared/analytics.ts`, `src/lib/supabase/client.ts`, `getDataBackendMode`
- Produces: `createSupabaseAnalyticsRepository(client)`, `createSupabaseAdminRepository(client)`, `createSupabaseRepositories(client?)`, and env-aware `repositories: RepositoryBundle` in `src/lib/repositories/index.ts`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/supabase/supabase-analytics-admin.test.ts
import { createSupabaseAnalyticsRepository } from "@/lib/repositories/supabase/analytics";
import { createSupabaseAdminRepository } from "@/lib/repositories/supabase/admin";

test("maps rpc_admin_get_queue, moderation mutations, trial metrics, and public analytics views", async () => {
  const rpcMock = vi.fn(async (fnName: string) => {
    if (fnName === "rpc_admin_get_trial_metrics") {
      return {
        data: {
          active_places: 32,
          non_seed_price_entries: 12,
          non_seed_reviews: 4,
          non_seed_active_users: 3,
        },
        error: null,
      };
    }
    return { data: null, error: null };
  });
  const fakeQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
      resolve({ data: [], error: null }),
  };
  const fakeClient = {
    rpc: rpcMock,
    from: vi.fn(() => fakeQuery),
  } as never;

  const adminRepo = createSupabaseAdminRepository(fakeClient);
  const metrics = await adminRepo.getTrialMetrics();
  expect(metrics).toEqual({
    activePlaces: 32,
    nonSeedPriceEntries: 12,
    nonSeedReviews: 4,
    nonSeedActiveUsers: 3,
  });

  const analyticsRepo = createSupabaseAnalyticsRepository(fakeClient);
  const stats = await analyticsRepo.getAreaPriceStats();
  expect(stats).toHaveLength(8);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/supabase/supabase-analytics-admin.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `analytics.ts`, `admin.ts`, `supabase/index.ts`, and update `src/lib/repositories/index.ts`**

Keep `src/lib/repositories/index.ts` defaulting cleanly to `createMockRepositories()` when `getDataBackendMode() === "mock"`, and returning `createSupabaseRepositories()` when `getDataBackendMode() === "supabase"`. Map all snake_case PostgreSQL RPC payloads (`active_places`, `non_seed_price_entries`, `flagged_prices`, `open_reports`, etc.) cleanly to camelCase TypeScript interfaces (`ModerationQueue`, `TrialMetrics`, etc.).

- [ ] **Step 4: Run tests, typecheck, and lint to verify they pass**

Run: `npx vitest run tests/supabase/supabase-analytics-admin.test.ts`, `npm test`, `npm run typecheck`, `npm run lint`
Expected: PASS (all Supabase + Fase 1 mock tests green!)

- [ ] **Step 5: Commit**

```bash
git add src/lib/repositories/supabase/ src/lib/repositories/index.ts tests/supabase/supabase-analytics-admin.test.ts
git commit -m "feat(supabase): add Analytics/Admin Supabase adapters and env-based repository switch"
```

---

### Task 10: Setup Documentation (`docs/supabase-setup.md`) & Full Verification Gate

**Files:**
- Create: `docs/supabase-setup.md`
- Test: run full suite + production build under both default mock mode and stubbed Supabase build check

**Interfaces:**
- Consumes: `supabase/migrations/0001..0004.sql`, `.env.example`, `src/lib/config/env.ts`
- Produces: concise Indonesian/English operational runbook `docs/supabase-setup.md` covering Supabase project creation, disabling `"Confirm email"` (per PRD Decision 1A), enabling Cloudflare Turnstile under Attack Protection, running migrations `0001..0004` in order, promoting the first admin (`UPDATE public.profiles SET role = 'admin' ...`), verifying RLS/PII views, and deploying to Vercel/online.

- [ ] **Step 1: Author `docs/supabase-setup.md`**

Write crisp, accurate setup instructions matching exact file paths (`supabase/migrations/0001_schema.sql` through `0004_seed_tembalang.sql`), exact env var names from `.env.example`, and zero unverified claims.

- [ ] **Step 2: Run complete verification suite**

Run:
- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- Static anti-slop scan across `src/` (`0` em-dashes `U+2014`, `0` emojis, `0` `backdrop-blur`, `0` gradients)
Expected: All suites PASS with 0 errors and clean `next build`.

- [ ] **Step 3: Commit**

```bash
git add docs/supabase-setup.md
git commit -m "docs(supabase): add Supabase deployment and migration setup guide"
```
