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

    const allTables = [
      "profiles",
      "places",
      "menu_items",
      "price_entries",
      "reviews",
      "crowd_reports",
      "moderation_reports",
    ];

    for (const table of allTables) {
      expect(sql).toMatch(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, "i")
      );
    }

    const revokeTablesMatch = sql.match(
      /REVOKE ALL ON TABLE([\s\S]*?)FROM PUBLIC,\s*anon,\s*authenticated/i
    );
    expect(revokeTablesMatch).not.toBeNull();
    for (const table of allTables) {
      expect(revokeTablesMatch![1]).toMatch(new RegExp(`public\\.${table}\\b`, "i"));
    }

    const ownOrAdminCols: Record<string, string> = {
      profiles: "id",
      places: "created_by",
      menu_items: "created_by",
      price_entries: "user_id",
      reviews: "user_id",
      crowd_reports: "user_id",
    };
    for (const [table, ownerCol] of Object.entries(ownOrAdminCols)) {
      expect(sql).toMatch(
        new RegExp(
          `CREATE POLICY\\s+"?${table}_select_own_or_admin"?\\s+ON\\s+public\\.${table}\\s+FOR SELECT\\s+TO authenticated\\s+USING\\s*\\(\\s*auth\\.uid\\(\\)\\s*=\\s*${ownerCol}\\s+OR\\s+public\\.is_admin\\(\\)\\s*\\)`,
          "i"
        )
      );
    }

    // moderation_reports restricts SELECT to admins only so resolved_by (admin UUID) never leaks to reporters
    expect(sql).toMatch(
      /CREATE POLICY\s+"?moderation_reports_select_admin"?\s+ON\s+public\.moderation_reports\s+FOR SELECT\s+TO authenticated\s+USING\s*\(\s*public\.is_admin\(\)\s*\)/i
    );
    expect(sql).not.toMatch(/ON\s+public\.moderation_reports[\s\S]*?USING[^;]*reporter_id/i);

    const isAdminMatch = sql.match(
      /CREATE OR REPLACE FUNCTION public\.is_admin\(\)[\s\S]*?AS \$\$([\s\S]*?)\$\$;/i
    );
    expect(isAdminMatch).not.toBeNull();
    expect(sql).toMatch(/SECURITY DEFINER/i);
    expect(sql).toMatch(/SET search_path\s*=\s*public\s*,\s*auth/i);
    expect(isAdminMatch![1]).toMatch(/role\s*=\s*'admin'/i);
    expect(isAdminMatch![1]).toMatch(/is_banned\s*=\s*false/i);

    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.is_admin\(\) FROM PUBLIC,\s*anon,\s*authenticated/i
    );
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

  test("exposes all 5 PII-free definer-owned public views with explicit REVOKE ALL and active status filters", () => {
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
      expect(sql).toMatch(
        new RegExp(
          `REVOKE ALL ON public\\.${view} FROM PUBLIC,\\s*anon,\\s*authenticated`,
          "i"
        )
      );
      expect(sql).toContain(`GRANT SELECT ON public.${view} TO anon, authenticated`);
    }

    const viewBlocks = new Map<string, { selectClause: string; fullBody: string }>();
    const viewRegex =
      /CREATE OR REPLACE VIEW public\.(public_\w+_view)\s+WITH\s*\(\s*security_invoker\s*=\s*false\s*\)\s+AS\s+(SELECT([\s\S]*?)\bFROM\b[\s\S]*?);/gi;
    for (const match of sql.matchAll(viewRegex)) {
      viewBlocks.set(match[1], { selectClause: match[3], fullBody: match[2] });
    }
    expect([...viewBlocks.keys()]).toEqual(expectedViews);

    // Every view filters active place status, and entity-level status where applicable
    expect(viewBlocks.get("public_places_view")!.fullBody).toMatch(/p\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_menu_items_view")!.fullBody).toMatch(/m\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_menu_items_view")!.fullBody).toMatch(/p\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_price_entries_view")!.fullBody).toMatch(/pe\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_price_entries_view")!.fullBody).toMatch(/m\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_price_entries_view")!.fullBody).toMatch(/p\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_reviews_view")!.fullBody).toMatch(/r\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_reviews_view")!.fullBody).toMatch(/p\.status\s*=\s*'active'/i);
    expect(viewBlocks.get("public_crowd_reports_view")!.fullBody).toMatch(/p\.status\s*=\s*'active'/i);

    // Both public_price_entries_view and public_reviews_view expose fixed author_label
    expect(viewBlocks.get("public_price_entries_view")!.selectClause).toContain(
      "'Mahasiswa Undip'::text AS author_label"
    );
    expect(viewBlocks.get("public_reviews_view")!.selectClause).toContain(
      "'Mahasiswa Undip'::text AS author_label"
    );
    expect(viewBlocks.get("public_reviews_view")!.selectClause).toContain(
      "(r.user_id = auth.uid()) AS is_own"
    );

    // Verify no view SELECT clause exposes raw PII columns
    for (const [, { selectClause }] of viewBlocks) {
      const sanitizedSelect = selectClause.replace(
        /\(r\.user_id\s*=\s*auth\.uid\(\)\)\s*AS\s*is_own/gi,
        "is_own"
      );
      expect(sanitizedSelect).not.toMatch(
        /\b(user_id|created_by|email|reporter_id|resolved_by|is_banned|role)\b/i
      );
    }
  });
});

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function normalizeArgTypeSignature(paramList: string): string {
  if (paramList.trim().length === 0) return "";
  return splitTopLevelCommas(paramList)
    .map((param) => {
      const withoutDefault = param.replace(/\s+DEFAULT\s+[\s\S]*$/i, "").trim();
      const withoutParamName = withoutDefault.replace(/^[a-z_][a-z0-9_]*\s+/i, "").trim();
      return withoutParamName.replace(/\s+/g, " ").toLowerCase();
    })
    .join(", ");
}

function parseSqlFunctions(sql: string) {
  const fnRegex =
    /CREATE OR REPLACE FUNCTION public\.([a-z0-9_]+)\s*\(([\s\S]*?)\)\s*RETURNS\s+([\s\S]*?)AS \$\$([\s\S]*?)\$\$;/gi;
  const fns = new Map<
    string,
    { name: string; argTypes: string; header: string; body: string }
  >();
  for (const match of sql.matchAll(fnRegex)) {
    const [, name, params, header, body] = match;
    fns.set(name, {
      name,
      argTypes: normalizeArgTypeSignature(params),
      header,
      body,
    });
  }
  return fns;
}

describe("0003_rpc_functions.sql", () => {
  const rpcPath = path.resolve("supabase/migrations/0003_rpc_functions.sql");

  test("enforces auth/ban/admin guards, explicit REVOKE/GRANT, price anomaly baseline, and moderation RPCs", () => {
    const rawSql = fs.readFileSync(rpcPath, "utf8");
    const sql = stripSqlComments(rawSql);

    const helpers = ["require_active_contributor", "require_admin"];
    const rpcs = [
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
    ];
    const allFns = [...helpers, ...rpcs];

    const parsedFns = parseSqlFunctions(sql);
    expect([...parsedFns.keys()].sort()).toEqual([...allFns].sort());

    // Every function must be SECURITY DEFINER, pin search_path, and explicitly REVOKE ALL
    for (const fnName of allFns) {
      const fn = parsedFns.get(fnName)!;
      expect(fn.header).toMatch(/SECURITY DEFINER/i);
      expect(fn.header).toMatch(/SET\s+search_path\s*=\s*public\s*,\s*auth/i);

      const escapedSig = fn.argTypes.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const revokePattern = new RegExp(
        `REVOKE ALL ON FUNCTION public\\.${fnName}\\(\\s*${escapedSig}\\s*\\) FROM PUBLIC,\\s*anon,\\s*authenticated;`,
        "i"
      );
      expect(sql).toMatch(revokePattern);

      const grantPattern = new RegExp(
        `GRANT EXECUTE ON FUNCTION public\\.${fnName}\\(\\s*${escapedSig}\\s*\\) TO authenticated;`,
        "i"
      );
      if (helpers.includes(fnName)) {
        expect(sql).not.toMatch(grantPattern);
      } else {
        expect(sql).toMatch(grantPattern);
      }
    }

    // No anon or PUBLIC EXECUTE grants anywhere in 0003
    expect(sql).not.toMatch(/GRANT\s+EXECUTE[^;]*?\bTO\s+(anon|PUBLIC)\b/i);

    // No dynamic SQL EXECUTE statements inside function bodies
    for (const [, fn] of parsedFns) {
      expect(fn.body).not.toMatch(/\bEXECUTE\s+(?:'|format\(|v_|p_)/i);
    }

    // Helper guards
    expect(parsedFns.get("require_active_contributor")!.body).toMatch(/auth\.uid\(\)/i);
    expect(parsedFns.get("require_active_contributor")!.body).toMatch(/is_banned/i);
    expect(parsedFns.get("require_active_contributor")!.body).toContain("42501");
    expect(parsedFns.get("require_admin")!.body).toMatch(/public\.is_admin\(\)/i);
    expect(parsedFns.get("require_admin")!.body).toContain("42501");

    // rpc_get_my_contributions checks auth.uid() and returns camel-mappable snake_case payload
    const myContrib = parsedFns.get("rpc_get_my_contributions")!.body;
    expect(myContrib).toMatch(/auth\.uid\(\)/i);
    expect(myContrib).toContain("42501");
    expect(myContrib).toContain("'prices'");
    expect(myContrib).toContain("'reviews'");
    expect(myContrib).toContain("'suggested_places'");

    // rpc_submit_price rules
    const submitPrice = parsedFns.get("rpc_submit_price")!.body;
    expect(submitPrice).toMatch(/require_active_contributor\(\)/i);
    expect(submitPrice).toContain(`${PRICE_BOUNDS.min}`);
    expect(submitPrice).toContain(`${PRICE_BOUNDS.max}`);
    expect(submitPrice).toMatch(new RegExp(`>=\\s*${RATE_LIMITS.priceMaxPerHour}\\b`));
    expect(submitPrice).toMatch(/interval\s+'1 hour'/i);
    expect(submitPrice).toMatch(
      new RegExp(`interval\\s+'${RATE_LIMITS.duplicatePriceHours} hours'`, "i")
    );
    expect(submitPrice).toMatch(/place_id\s*=\s*p_place_id/i);
    expect(submitPrice).toMatch(/>=\s*2\b/);
    expect(submitPrice).toMatch(/::numeric/i);
    expect(submitPrice).toMatch(/0\.50?/);
    expect(submitPrice).toContain("'flagged'");
    // Must not unconditionally leak another user's created_by on existing menu items
    expect(submitPrice).toMatch(/CASE\s+WHEN\s+v_menu_item\.created_by\s*=\s*v_uid/i);

    // rpc_suggest_place rules
    const suggestPlace = parsedFns.get("rpc_suggest_place")!.body;
    expect(suggestPlace).toMatch(/require_active_contributor\(\)/i);
    expect(suggestPlace).toContain(`${PRICE_BOUNDS.min}`);
    expect(suggestPlace).toContain(`${PRICE_BOUNDS.max}`);
    expect(suggestPlace).toMatch(/interval\s+'1 hour'/i);
    expect(suggestPlace).toMatch(/p_lat\s*=\s*0\s+AND\s+p_lng\s*=\s*0/i);
    expect(suggestPlace).toContain("'pending'");
    expect(suggestPlace).toContain("is_seed");

    // rpc_upsert_review rules
    const upsertReview = parsedFns.get("rpc_upsert_review")!.body;
    expect(upsertReview).toMatch(/require_active_contributor\(\)/i);
    expect(upsertReview).toMatch(/BETWEEN\s+1\s+AND\s+5/i);
    expect(upsertReview).toContain(`${RATE_LIMITS.reviewMaxCommentLength}`);
    expect(upsertReview).toMatch(/ON CONFLICT\s*\(\s*place_id\s*,\s*user_id\s*\)\s*DO UPDATE/i);
    expect(upsertReview).toMatch(/status\s*<>\s*'rejected'/i);

    // rpc_submit_crowd_report rules
    const crowdReport = parsedFns.get("rpc_submit_crowd_report")!.body;
    expect(crowdReport).toMatch(/require_active_contributor\(\)/i);
    expect(crowdReport).toMatch(/BETWEEN\s+1\s+AND\s+3/i);
    expect(crowdReport).toMatch(
      new RegExp(`interval\\s+'${RATE_LIMITS.crowdCooldownMinutes} minutes'`, "i")
    );
    expect(crowdReport).toMatch(/interval\s+'90 minutes'/i);
    expect(crowdReport).toContain("1.67");
    expect(crowdReport).toContain("2.33");

    // rpc_report_content rules (never mutates target rows)
    const reportContent = parsedFns.get("rpc_report_content")!.body;
    expect(reportContent).toMatch(/require_active_contributor\(\)/i);
    expect(reportContent).toContain("'open'");
    expect(reportContent).not.toMatch(/\bUPDATE\s+public\./i);

    // Every rpc_admin_* must call require_admin()
    for (const fnName of rpcs.filter((n) => n.startsWith("rpc_admin_"))) {
      expect(parsedFns.get(fnName)!.body).toMatch(/public\.require_admin\(\)/i);
    }

    // Admin cascade, merge, self-ban, and trial metrics invariants
    const resolvePlace = parsedFns.get("rpc_admin_resolve_place")!.body;
    expect(resolvePlace).toMatch(/UPDATE public\.menu_items\s+SET status\s*=\s*'rejected'/i);
    expect(resolvePlace).toMatch(/UPDATE public\.price_entries\s+SET status\s*=\s*'rejected'/i);

    const mergeMenu = parsedFns.get("rpc_admin_merge_menu_item")!.body;
    expect(mergeMenu).toMatch(/p_source_id\s*=\s*p_target_id|p_source_id\s*<>\s*p_target_id/i);
    expect(mergeMenu).toMatch(/place_id/i);
    expect(mergeMenu).toMatch(/v_source\.status\s*<>\s*'active'/i);
    expect(mergeMenu).toMatch(/v_target\.status\s*<>\s*'active'/i);
    expect(mergeMenu).toContain("'merged'");
    expect(mergeMenu).toContain("merged_into_id");
    expect(mergeMenu).toMatch(/UPDATE public\.price_entries\s+SET menu_item_id\s*=\s*p_target_id/i);

    const setUserBan = parsedFns.get("rpc_admin_set_user_ban")!.body;
    expect(setUserBan).toMatch(/p_user_id\s*=\s*v_admin_id/i);
    expect(setUserBan).toMatch(/UPDATE public\.price_entries\s+SET status\s*=\s*'rejected'/i);
    expect(setUserBan).toMatch(/UPDATE public\.reviews\s+SET status\s*=\s*'rejected'/i);

    const metrics = parsedFns.get("rpc_admin_get_trial_metrics")!.body;
    expect(metrics).toContain("is_seed = false");
    expect(metrics).toContain("is_banned = false");
    expect(metrics).toContain("'active_places'");
    expect(metrics).toContain("'non_seed_price_entries'");
    expect(metrics).toContain("'non_seed_reviews'");
    expect(metrics).toContain("'non_seed_active_users'");

    // Balanced dollar quotes and parentheses
    const dollarQuotes = sql.match(/\$\$/g) ?? [];
    expect(dollarQuotes.length).toBe(allFns.length * 2);

    let parenDepth = 0;
    for (const ch of sql) {
      if (ch === "(") parenDepth += 1;
      if (ch === ")") parenDepth -= 1;
      expect(parenDepth).toBeGreaterThanOrEqual(0);
    }
    expect(parenDepth).toBe(0);
  });
});

describe("0004_seed_tembalang.sql", () => {
  const seedSqlPath = path.resolve("supabase/migrations/0004_seed_tembalang.sql");

  test("idempotently pre-seeds 32 active places and 103 active base menu items with deterministic UUIDv5 and zero fake activity", () => {
    const rawSql = fs.readFileSync(seedSqlPath, "utf8");
    const sql = stripSqlComments(rawSql);

    expect(sql).toMatch(/\bBEGIN\s*;/i);
    expect(sql).toMatch(/\bCOMMIT\s*;/i);

    const placeInsertRegex =
      /INSERT INTO public\.places\s*\([^)]+\)\s*VALUES\s*\(\s*'([0-9a-f-]+)'[\s\S]*?\)\s*ON CONFLICT\s*\(\s*id\s*\)\s*DO NOTHING\s*;/gi;
    const menuInsertRegex =
      /INSERT INTO public\.menu_items\s*\([^)]+\)\s*VALUES\s*\(\s*'([0-9a-f-]+)'\s*,\s*'([0-9a-f-]+)'[\s\S]*?\)\s*ON CONFLICT\s*\(\s*id\s*\)\s*DO NOTHING\s*;/gi;

    const placeMatches = [...sql.matchAll(placeInsertRegex)];
    const menuMatches = [...sql.matchAll(menuInsertRegex)];

    expect(placeMatches).toHaveLength(32);
    expect(menuMatches).toHaveLength(103);

    const uuidV5Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    const placeIds = new Set<string>();
    for (const match of placeMatches) {
      expect(match[1]).toMatch(uuidV5Regex);
      placeIds.add(match[1].toLowerCase());
      expect(match[0]).toMatch(/'active'/);
      expect(match[0]).toMatch(/\btrue\b/i);
      expect(match[0]).toMatch(/\bNULL\b/i);
    }
    expect(placeIds.size).toBe(32);

    const menuIds = new Set<string>();
    for (const match of menuMatches) {
      const menuId = match[1].toLowerCase();
      const placeId = match[2].toLowerCase();
      expect(menuId).toMatch(uuidV5Regex);
      expect(placeId).toMatch(uuidV5Regex);
      expect(placeIds.has(placeId)).toBe(true);
      menuIds.add(menuId);
      expect(match[0]).toMatch(/'active'/);
      expect(match[0]).toMatch(/\btrue\b/i);
      expect(match[0]).toMatch(/\bNULL\b/i);
    }
    expect(menuIds.size).toBe(103);

    // Every INSERT in the file must be places or menu_items with ON CONFLICT (id) DO NOTHING
    const allInserts = sql.match(/INSERT INTO\s+[\w.]+/gi) ?? [];
    expect(allInserts).toHaveLength(32 + 103);
    expect(sql).not.toMatch(
      /INSERT INTO\s+(?:public\.)?(price_entries|reviews|crowd_reports|moderation_reports|profiles)\b/i
    );
    expect(sql).not.toMatch(/'(?:pending|rejected|closed|merged|flagged)'/i);
    expect(sql).not.toContain("Nasi Gudeg Krecek Telur");
    expect(sql).toMatch(/ON CONFLICT\s*\(\s*id\s*\)\s*DO NOTHING\s*;/i);

    let parenDepth = 0;
    for (const ch of sql) {
      if (ch === "(") parenDepth += 1;
      if (ch === ")") parenDepth -= 1;
      expect(parenDepth).toBeGreaterThanOrEqual(0);
    }
    expect(parenDepth).toBe(0);
  });
});
