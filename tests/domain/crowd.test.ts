import { resolveCurrentCrowd, buildPlaceHeatmap, getWibTimeParts } from "@/lib/domain/crowd";
import type { CrowdReport } from "@/lib/domain/types";

function makeReport(
  overrides: Partial<CrowdReport> & { id: string; level: 1 | 2 | 3; reportedAt: string }
): CrowdReport {
  return {
    placeId: "p1",
    userId: "u1",
    isSeed: false,
    ...overrides,
  };
}

test("uses WIB timezone (UTC+7) and handles 90m live cutoff, thresholds, and <2 historical fallback", () => {
  // 2026-12-04T18:00:00Z is Saturday 2026-12-05 01:00 WIB (weekend)
  const wib = getWibTimeParts(new Date("2026-12-04T18:00:00.000Z"));
  expect(wib).toEqual({ hour: 1, dayOfWeek: 6, dayGroup: "weekend" });

  // Friday 12:15 WIB -> 05:15 UTC
  const now = new Date("2026-12-04T05:15:00.000Z");
  const at90m = resolveCurrentCrowd(
    [makeReport({ id: "c1", level: 1, reportedAt: "2026-12-04T03:45:00.000Z" })],
    now
  );
  expect(at90m).toMatchObject({ level: "sepi", source: "live", sampleCount: 1 });

  // Exact boundary average 1.67 and 2.33 -> sedang
  const boundary = resolveCurrentCrowd(
    [
      makeReport({ id: "c1", userId: "u1", level: 1, reportedAt: "2026-12-04T05:00:00.000Z" }),
      makeReport({ id: "c2", userId: "u2", level: 2, reportedAt: "2026-12-04T05:05:00.000Z" }),
      makeReport({ id: "c3", userId: "u3", level: 2, reportedAt: "2026-12-04T05:10:00.000Z" }),
    ],
    now
  );
  expect(boundary.level).toBe("sedang");

  // Only 1 historical weekday 12:xx WIB sample -> unknown
  const oneHistorical = resolveCurrentCrowd(
    [makeReport({ id: "h1", level: 1, reportedAt: "2026-11-27T05:10:00.000Z" })],
    now
  );
  expect(oneHistorical).toEqual({ level: "unknown", source: "none", sampleCount: 0 });

  // 2 historical weekday 12:xx WIB samples -> historical sepi
  const twoHistorical = resolveCurrentCrowd(
    [
      makeReport({ id: "h1", userId: "u1", level: 1, reportedAt: "2026-11-27T05:10:00.000Z" }),
      makeReport({ id: "h2", userId: "u2", level: 2, reportedAt: "2026-11-20T05:40:00.000Z" }),
    ],
    now
  );
  expect(twoHistorical).toMatchObject({ level: "sepi", source: "historical", sampleCount: 2 });

  const heatmap = buildPlaceHeatmap([
    makeReport({ id: "h1", userId: "u1", level: 1, reportedAt: "2026-11-27T05:10:00.000Z" }),
    makeReport({ id: "h2", userId: "u2", level: 3, reportedAt: "2026-11-27T06:10:00.000Z" }),
  ]);
  expect(heatmap.cells.length).toBe(7 * 18);
  expect(heatmap.quietestHours).toContain(12);
});

test("enforces >90m exclusion, upper 2.33 boundary, newest lastReportedAt, and invalid timestamps", () => {
  const now = new Date("2026-12-04T05:15:00.000Z");

  // 90m + 1ms is outside live window -> falls back to layer 2/3
  const past90m = resolveCurrentCrowd(
    [makeReport({ id: "c1", level: 3, reportedAt: "2026-12-04T03:44:59.999Z" })],
    now
  );
  expect(past90m).toEqual({ level: "unknown", source: "none", sampleCount: 0 });

  // Upper boundary average 2.33 -> sedang, > 2.33 -> ramai
  const atUpperSedang = resolveCurrentCrowd(
    [
      makeReport({ id: "c1", userId: "u1", level: 2, reportedAt: "2026-12-04T05:10:00.000Z" }),
      makeReport({ id: "c2", userId: "u2", level: 2, reportedAt: "2026-12-04T05:00:00.000Z" }),
      makeReport({ id: "c3", userId: "u3", level: 3, reportedAt: "2026-12-04T05:05:00.000Z" }),
    ],
    now
  );
  expect(atUpperSedang).toEqual({
    level: "sedang",
    source: "live",
    lastReportedAt: "2026-12-04T05:10:00.000Z",
    sampleCount: 3,
  });

  const ramai = resolveCurrentCrowd(
    [
      makeReport({ id: "c1", userId: "u1", level: 2, reportedAt: "2026-12-04T05:00:00.000Z" }),
      makeReport({ id: "c2", userId: "u2", level: 3, reportedAt: "2026-12-04T05:05:00.000Z" }),
      makeReport({ id: "c3", userId: "u3", level: 3, reportedAt: "2026-12-04T05:10:00.000Z" }),
    ],
    now
  );
  expect(ramai.level).toBe("ramai");

  // Empty array and invalid timestamps
  expect(resolveCurrentCrowd([], now)).toEqual({
    level: "unknown",
    source: "none",
    sampleCount: 0,
  });
  expect(
    resolveCurrentCrowd([makeReport({ id: "bad", level: 1, reportedAt: "not-a-date" })], now)
  ).toEqual({
    level: "unknown",
    source: "none",
    sampleCount: 0,
  });
});

test("builds 7x18 heatmap matrix and picks up to 3 quietestHours sorted by avg then hour", () => {
  const emptyHeatmap = buildPlaceHeatmap([]);
  expect(emptyHeatmap.cells).toHaveLength(7 * 18);
  expect(emptyHeatmap.quietestHours).toEqual([]);
  expect(emptyHeatmap.cells.every((c) => c.avgLevel === null && c.sampleCount === 0)).toBe(true);

  const reports = [
    // Out-of-range hour (05:00 WIB = 22:00 UTC prev day) and invalid date should be ignored
    makeReport({ id: "r0", level: 1, reportedAt: "2026-12-03T22:00:00.000Z" }),
    makeReport({ id: "rbad", level: 1, reportedAt: "invalid" }),
    // Hour 14 WIB (07:00 UTC) avg = 1
    makeReport({ id: "r1", level: 1, reportedAt: "2026-12-04T07:00:00.000Z" }),
    // Hour 09 WIB (02:00 UTC) avg = 1 (tie with 14, lower hour wins)
    makeReport({ id: "r2", level: 1, reportedAt: "2026-12-04T02:00:00.000Z" }),
    // Hour 18 WIB (11:00 UTC) avg = 2
    makeReport({ id: "r3", level: 2, reportedAt: "2026-12-04T11:00:00.000Z" }),
    // Hour 12 WIB (05:00 UTC) avg = 3
    makeReport({ id: "r4", level: 3, reportedAt: "2026-12-04T05:00:00.000Z" }),
  ];

  const heatmap = buildPlaceHeatmap(reports);
  expect(heatmap.cells).toHaveLength(126);
  expect(heatmap.quietestHours).toEqual([9, 14, 18]);

  // Friday in WIB is dayOfWeek = 5; check cell (5, 9)
  const fridayNine = heatmap.cells.find((c) => c.dayOfWeek === 5 && c.hour === 9);
  expect(fridayNine).toEqual({ dayOfWeek: 5, hour: 9, avgLevel: 1, sampleCount: 1 });
});
