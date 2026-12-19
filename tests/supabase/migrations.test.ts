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
