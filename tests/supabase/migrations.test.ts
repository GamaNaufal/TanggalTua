import fs from "node:fs";
import path from "node:path";
import {
  MENU_CATEGORIES,
  PLACE_CATEGORIES,
  PRICE_BOUNDS,
  RATE_LIMITS,
  TEMBALANG_ZONES,
} from "@/lib/domain/constants";

describe("0001_schema.sql", () => {
  const schemaPath = path.resolve("supabase/migrations/0001_schema.sql");

  test("defines all 7 PRD tables, domain constraints, unique review rule, indexes, and triggers", () => {
    const sql = fs.readFileSync(schemaPath, "utf8");

    expect(sql).toMatch(/CREATE EXTENSION IF NOT EXISTS\s+pgcrypto/i);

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
        new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, "i")
      );
    }

    for (const zone of TEMBALANG_ZONES) {
      expect(sql).toContain(`'${zone}'`);
    }

    for (const cat of PLACE_CATEGORIES) {
      expect(sql).toContain(`'${cat}'`);
    }

    for (const menuCat of MENU_CATEGORIES) {
      expect(sql).toContain(`'${menuCat}'`);
    }

    for (const status of ["pending", "active", "rejected", "closed"]) {
      expect(sql).toContain(`'${status}'`);
    }
    expect(sql).toContain("'merged'");
    expect(sql).toContain("'flagged'");
    for (const modStatus of ["open", "resolved", "dismissed"]) {
      expect(sql).toContain(`'${modStatus}'`);
    }

    expect(sql).toContain(`${PRICE_BOUNDS.min}`);
    expect(sql).toContain(`${PRICE_BOUNDS.max}`);
    expect(sql).toContain(`${RATE_LIMITS.reviewMaxCommentLength}`);
    expect(sql).toMatch(/BETWEEN\s+1\s+AND\s+3/i);
    expect(sql).toMatch(/BETWEEN\s+1\s+AND\s+5/i);
    expect(sql).toMatch(/UNIQUE\s*\(\s*place_id\s*,\s*user_id\s*\)/i);

    expect(sql).toMatch(/is_seed\s+boolean\s+NOT NULL\s+DEFAULT\s+false/i);
    expect(sql.match(/is_seed\s+boolean\s+NOT NULL\s+DEFAULT\s+false/gi)?.length).toBe(5);
    expect(sql).toMatch(/created_by\s+uuid\s+REFERENCES\s+auth\.users\(id\)\s+ON DELETE SET NULL/i);
    expect(sql).toContain("handle_new_user");
    expect(sql).toMatch(/SET\s+search_path\s*=\s*public\s*,\s*auth/i);
    expect(sql).toContain("set_updated_at");
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS/i);

    let parenDepth = 0;
    for (const ch of sql) {
      if (ch === "(") parenDepth += 1;
      if (ch === ")") parenDepth -= 1;
      expect(parenDepth).toBeGreaterThanOrEqual(0);
    }
    expect(parenDepth).toBe(0);
  });
});

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/--.*$/gm, "");
}

describe("0002_rls_and_views.sql", () => {
  const rlsViewsPath = path.resolve("supabase/migrations/0002_rls_and_views.sql");

  test("enables RLS on all 7 tables, defines hardened is_admin(), and blocks raw anon/write access", () => {
    const rawSql = fs.readFileSync(rlsViewsPath, "utf8");
    const sql = stripSqlComments(rawSql);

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
      expect(sql).toMatch(
        new RegExp(`CREATE POLICY\\s+"?${table}_select_own_or_admin"?\\s+ON\\s+public\\.${table}\\s+FOR SELECT\\s+TO authenticated`, "i")
      );
    }

    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.is_admin\(\)/i);
    expect(sql).toMatch(/SECURITY DEFINER/i);
    expect(sql).toMatch(/SET search_path\s*=\s*public\s*,\s*auth/i);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.is_admin\(\) FROM PUBLIC/i);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.is_admin\(\) TO authenticated/i);

    expect(sql).not.toMatch(/CREATE POLICY[^;]*\bTO\s+anon\b/i);
    expect(sql).not.toMatch(/CREATE POLICY[^;]*\bFOR\s+(INSERT|UPDATE|DELETE|ALL)\b/i);
    expect(sql).not.toMatch(/GRANT\s+(INSERT|UPDATE|DELETE|ALL)\b[^;]*\bTO\s+(anon|authenticated|PUBLIC)\b/i);

    let parenDepth = 0;
    for (const ch of sql) {
      if (ch === "(") parenDepth += 1;
      if (ch === ")") parenDepth -= 1;
      expect(parenDepth).toBeGreaterThanOrEqual(0);
    }
    expect(parenDepth).toBe(0);
  });

  test("exposes all 5 PII-free definer-owned public views granted to anon and authenticated", () => {
    const rawSql = fs.readFileSync(rlsViewsPath, "utf8");
    const sql = stripSqlComments(rawSql);

    const expectedViews = [
      "public_places_view",
      "public_menu_items_view",
      "public_price_entries_view",
      "public_reviews_view",
      "public_crowd_reports_view",
    ];

    for (const view of expectedViews) {
      expect(sql).toMatch(
        new RegExp(
          `CREATE OR REPLACE VIEW public\\.${view}\\s+WITH\\s*\\(\\s*security_invoker\\s*=\\s*false\\s*\\)\\s+AS`,
          "i"
        )
      );
      expect(sql).toContain(`GRANT SELECT ON public.${view} TO anon, authenticated`);
    }

    expect(sql).toContain("'Mahasiswa Undip'::text AS author_label");
    expect(sql).toContain("(r.user_id = auth.uid()) AS is_own");

    // Verify no view SELECT clause exposes raw PII columns (user_id, created_by, email, reporter_id, is_banned, role)
    const viewMatches = [...sql.matchAll(/CREATE OR REPLACE VIEW public\.(public_\w+_view)[\s\S]*?AS\s+SELECT([\s\S]*?)\bFROM\b/gi)];
    expect(viewMatches).toHaveLength(expectedViews.length);
    for (const match of viewMatches) {
      const selectClause = match[2];
      // Strip the intentional `(r.user_id = auth.uid()) AS is_own` boolean expression before checking for raw PII identifiers
      const sanitizedSelect = selectClause.replace(/\(r\.user_id\s*=\s*auth\.uid\(\)\)\s*AS\s*is_own/gi, "is_own");
      expect(sanitizedSelect).not.toMatch(/\b(user_id|created_by|email|reporter_id|is_banned|role)\b/i);
    }
  });
});
