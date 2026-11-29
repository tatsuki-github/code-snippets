import { checkHosts } from './certExpiry';

// 監視対象のホストを調べて、期限が近いものを知らせる（cron や GitHub Actions のスケジュールで毎日実行）
const results = await checkHosts(['example.com', 'www.example.org']);
for (const r of results) {
  if (!r.ok) console.log(`NG ${r.host}: ${r.error}`);
  else if (r.level !== 'ok') console.log(`${r.level} ${r.host}: あと ${r.daysLeft} 日（${r.info.notAfter}）`);
  else console.log(`ok ${r.host}: あと ${r.daysLeft} 日`);
}
