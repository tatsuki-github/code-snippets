import {
  reviewAccess,
  summarize,
  type Account,
  type HrRecord,
} from "./accessReview";

const DAY = 86_400_000;
const now = Date.UTC(2026, 5, 1);
const accounts: Account[] = [
  {
    id: "u1",
    employeeId: "E001",
    enabled: true,
    roles: ["member"],
    lastLoginAt: now - DAY,
    mfa: true,
  },
  {
    id: "u2",
    employeeId: "E002",
    enabled: true,
    roles: ["admin"],
    lastLoginAt: now - 200 * DAY,
    mfa: false,
  }, // 退職者・長期未使用・MFA なし
  {
    id: "svc",
    employeeId: null,
    enabled: true,
    roles: ["admin"],
    lastLoginAt: now,
    mfa: false,
    shared: true,
  },
];
const hr: HrRecord[] = [
  { employeeId: "E001", status: "active" },
  { employeeId: "E002", status: "terminated" },
];
const findings = reviewAccess(accounts, hr, { now });
console.log(
  summarize(findings),
  findings.map((f) => `${f.accountId}:${f.kind}`),
);
