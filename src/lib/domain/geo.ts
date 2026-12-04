import { UNDIP_GATE_COORDS } from "./constants";
import type { Coordinates } from "./types";

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters using the Haversine formula.
 * Defaults the second point to UNDIP_GATE_COORDS.
 */
export function calculateHaversineMeters(
  a: Coordinates,
  b: Coordinates = UNDIP_GATE_COORDS
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * sinHalfLng * sinHalfLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return EARTH_RADIUS_METERS * c;
}

/**
 * Formats a distance in meters as either `"<m> m"` (< 1000 m) or `"<km> km"`.
 */
export function formatDistance(meters: number): string {
  const safeMeters = Number.isFinite(meters) ? Math.max(0, meters) : 0;
  const roundedMeters = Math.round(safeMeters);
  if (roundedMeters < 1000) {
    return `${roundedMeters} m`;
  }
  const roundedTenthsKm = Math.round(safeMeters / 100) / 10;
  return `${roundedTenthsKm.toFixed(1)} km`;
}
