// CI で: npm audit --omit=dev --json > audit.json || true   （脆弱性があると npm audit は 0 以外で終わる）
//        npx tsx scripts/audit-gate.ts audit.json
import { appendFileSync, readFileSync } from 'node:fs';
import { formatGate, gate, parseNpmAudit, type Exception } from './dependencyAudit';

const findings = parseNpmAudit(JSON.parse(readFileSync(process.argv[2] ?? 'audit.json', 'utf8')));
// 例外はリポジトリに置いてレビューを通す（理由・期限・担当者）
const exceptions: Exception[] = JSON.parse(readFileSync('security/audit-exceptions.json', 'utf8'));

const result = gate(findings, { minSeverity: 'high', exceptions, today: new Date().toISOString().slice(0, 10), maxExceptionDays: 90 });
const report = formatGate(result);
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
if (!result.pass) process.exit(1);
