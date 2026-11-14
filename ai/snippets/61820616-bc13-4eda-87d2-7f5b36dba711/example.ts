import { analyzeLog, findSpikes, parseCombinedLog, readLogLines } from './logAnalyzer';

// nginx / Apache の access.log（.gz も可）を、1 行ずつ読んで集計する。数 GB でもメモリは一定
const report = await analyzeLog(readLogLines('access.log.gz'), parseCombinedLog, {
  tzOffsetMinutes: 540, // 時間帯別を日本時間で
  bucket: 'hour',
  topFields: ['path', 'ip', 'userAgent'],
  maskIps: true, // IP は下位を落として数える（個人情報の扱いを軽くする）
  topN: 5,
});
console.log(`${report.total} 行（解析できない行 ${report.unparsed}）/ エラー ${report.errors} / 転送 ${(report.bytes / 1e6).toFixed(1)}MB`);
console.log('ステータス', report.byStatusClass, '遅いリクエスト', report.latency && { p95: report.latency.p95, p99: report.latency.p99 }); // ms
console.table(report.top.path);
if (report.unparsed) console.warn('解析できなかった行の例:', report.unparsedSamples);

// 急に増えた時間帯（攻撃・障害・キャンペーンの手がかり）
for (const s of findSpikes(report.timeline)) console.log(`急増: ${s.bucket} ${s.count} 件（スコア ${s.score.toFixed(1)}）`);
