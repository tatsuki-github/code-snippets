import { mergeLines, planPicking, type PickLine } from "./pickingRoute";

const lines: PickLine[] = [
  { sku: "A-001", qty: 2, zone: "A", aisle: 1, bay: 8 },
  { sku: "A-002", qty: 1, zone: "A", aisle: 3, bay: 2 },
  { sku: "A-003", qty: 5, zone: "A", aisle: 2, bay: 5 },
  { sku: "B-010", qty: 1, zone: "B", aisle: 1, bay: 1 },
  { sku: "A-001", qty: 1, zone: "A", aisle: 1, bay: 8 }, // 同じ場所は mergeLines でまとめる
];
for (const r of planPicking(mergeLines(lines)))
  console.log(
    r.zone,
    r.order.map((l) => `${l.sku}@${l.aisle}-${l.bay}`),
    r.distanceM,
  );
