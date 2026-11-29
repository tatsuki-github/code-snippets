import {
  allowedDowntimeMinutes,
  nines,
  parallel,
  serial,
  slaReport,
} from "./availabilityMath";

const month = 30 * 24 * 60;
console.log(allowedDowntimeMinutes(0.999, month)); // 43.2 分
console.log(allowedDowntimeMinutes(nines(4), month)); // 4.32 分
console.log(serial([0.999, 0.9995])); // Web + DB が両方動く必要がある
console.log(parallel([0.99, 0.99])); // 2 台冗長 → 0.9999
const start = Date.UTC(2026, 3, 1);
const end = Date.UTC(2026, 4, 1);
console.log(
  slaReport(
    [{ start: start + 3_600_000, end: start + 3_600_000 + 30 * 60_000 }],
    start,
    end,
    0.999,
  ),
);
