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

test("computes distance between two explicit coordinates and formats edge distances", () => {
  const a = { lat: -7.0504, lng: 110.4384 };
  const b = { lat: -7.0504, lng: 110.4484 };
  const meters = calculateHaversineMeters(a, b);
  expect(meters).toBeGreaterThan(1050);
  expect(meters).toBeLessThan(1150);

  expect(formatDistance(0)).toBe("0 m");
  expect(formatDistance(999)).toBe("999 m");
  expect(formatDistance(1000)).toBe("1.0 km");
  expect(formatDistance(2340)).toBe("2.3 km");
});
