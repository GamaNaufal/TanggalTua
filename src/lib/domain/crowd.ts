import { CROWD_CONFIG } from "./constants";
import type { CrowdLabel, CrowdReport, CrowdSummary, HeatmapCell } from "./types";

const WIB_OFFSET_MS = 7 * 3600_000;
const MS_PER_MINUTE = 60_000;
const DAYS_IN_WEEK = 7;
const MAX_QUIETEST_HOURS = 3;

/**
 * Extracts hour (0-23), dayOfWeek (0-6), and weekday/weekend group in WIB (UTC+7),
 * independent of the host machine's local timezone.
 */
export function getWibTimeParts(date: Date): {
  hour: number;
  dayOfWeek: number;
  dayGroup: "weekday" | "weekend";
} {
  const wibDate = new Date(date.getTime() + WIB_OFFSET_MS);
  const hour = wibDate.getUTCHours();
  const dayOfWeek = wibDate.getUTCDay();
  const dayGroup = dayOfWeek === 0 || dayOfWeek === 6 ? "weekend" : "weekday";

  return { hour, dayOfWeek, dayGroup };
}

function classifyCrowdLevel(avg: number): Exclude<CrowdLabel, "unknown"> {
  // Round to 2 decimals so canonical 3-sample splits (5/3 -> 1.67, 7/3 -> 2.33) align with PRD bounds.
  const roundedAvg = Math.round(avg * 100) / 100;
  if (roundedAvg < CROWD_CONFIG.sepiMax) {
    return "sepi";
  }
  if (roundedAvg <= CROWD_CONFIG.sedangMax) {
    return "sedang";
  }
  return "ramai";
}

export type CrowdReportInput = Pick<CrowdReport, "level" | "reportedAt">;

interface ParsedCrowdEntry {
  report: CrowdReportInput;
  reportedMs: number;
}

function parseValidReports(reports: readonly CrowdReportInput[]): ParsedCrowdEntry[] {
  const parsed: ParsedCrowdEntry[] = [];
  for (const report of reports) {
    const reportedMs = Date.parse(report.reportedAt);
    if (!Number.isFinite(reportedMs) || !Number.isFinite(report.level)) {
      continue;
    }
    parsed.push({ report, reportedMs });
  }
  return parsed;
}

/**
 * Resolves current crowdedness via 3-layer hybrid rules:
 * Layer 1: Live reports within `<= 90` minutes (`>= 1` sample).
 * Layer 2: Historical reports matching current WIB `dayGroup` and `hour` (`>= 2` samples).
 * Layer 3: `"unknown"` fallback.
 */
export function resolveCurrentCrowd(
  reports: readonly CrowdReportInput[],
  now: Date
): CrowdSummary {
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs) || reports.length === 0) {
    return { level: "unknown", source: "none", sampleCount: 0 };
  }

  const validEntries = parseValidReports(reports);
  if (validEntries.length === 0) {
    return { level: "unknown", source: "none", sampleCount: 0 };
  }

  const liveWindowMs = CROWD_CONFIG.liveWindowMinutes * MS_PER_MINUTE;
  const liveEntries: ParsedCrowdEntry[] = [];

  for (const entry of validEntries) {
    const elapsedMs = nowMs - entry.reportedMs;
    if (elapsedMs >= 0 && elapsedMs <= liveWindowMs) {
      liveEntries.push(entry);
    }
  }

  if (liveEntries.length >= 1) {
    let sum = 0;
    let newest = liveEntries[0];
    for (const entry of liveEntries) {
      sum += entry.report.level;
      if (entry.reportedMs >= newest.reportedMs) {
        newest = entry;
      }
    }

    return {
      level: classifyCrowdLevel(sum / liveEntries.length),
      source: "live",
      lastReportedAt: newest.report.reportedAt,
      sampleCount: liveEntries.length,
    };
  }

  const nowWib = getWibTimeParts(now);
  let historicalSum = 0;
  let historicalCount = 0;

  for (const entry of validEntries) {
    if (entry.reportedMs > nowMs) {
      continue;
    }
    const wib = getWibTimeParts(new Date(entry.reportedMs));
    if (wib.dayGroup === nowWib.dayGroup && wib.hour === nowWib.hour) {
      historicalSum += entry.report.level;
      historicalCount += 1;
    }
  }

  if (historicalCount >= CROWD_CONFIG.minHistoricalSamples) {
    return {
      level: classifyCrowdLevel(historicalSum / historicalCount),
      source: "historical",
      sampleCount: historicalCount,
    };
  }

  return { level: "unknown", source: "none", sampleCount: 0 };
}

/**
 * Builds a 7x18 (`dayOfWeek` 0..6, `hour` 6..23 WIB) crowd heatmap and identifies
 * up to 3 quietest operational hours with the lowest non-null average across reports.
 */
export function buildPlaceHeatmap(reports: readonly CrowdReportInput[]): {
  cells: HeatmapCell[];
  quietestHours: number[];
} {
  const { start: startHour, end: endHour } = CROWD_CONFIG.hoursRange;
  const cellStats = new Map<string, { sum: number; count: number }>();
  const hourStats = new Map<number, { sum: number; count: number }>();

  for (const entry of parseValidReports(reports)) {
    const { dayOfWeek, hour } = getWibTimeParts(new Date(entry.reportedMs));
    if (hour < startHour || hour > endHour) {
      continue;
    }

    const cellKey = `${dayOfWeek}:${hour}`;
    const cellStat = cellStats.get(cellKey);
    if (cellStat) {
      cellStat.sum += entry.report.level;
      cellStat.count += 1;
    } else {
      cellStats.set(cellKey, { sum: entry.report.level, count: 1 });
    }

    const hourStat = hourStats.get(hour);
    if (hourStat) {
      hourStat.sum += entry.report.level;
      hourStat.count += 1;
    } else {
      hourStats.set(hour, { sum: entry.report.level, count: 1 });
    }
  }

  const cells: HeatmapCell[] = [];
  for (let dayOfWeek = 0; dayOfWeek < DAYS_IN_WEEK; dayOfWeek += 1) {
    for (let hour = startHour; hour <= endHour; hour += 1) {
      const stat = cellStats.get(`${dayOfWeek}:${hour}`);
      cells.push({
        dayOfWeek,
        hour,
        avgLevel: stat ? stat.sum / stat.count : null,
        sampleCount: stat ? stat.count : 0,
      });
    }
  }

  const quietestHours = Array.from(hourStats.entries())
    .map(([hour, stat]) => ({ hour, avg: stat.sum / stat.count }))
    .sort((a, b) => a.avg - b.avg || a.hour - b.hour)
    .slice(0, MAX_QUIETEST_HOURS)
    .map((item) => item.hour);

  return { cells, quietestHours };
}
