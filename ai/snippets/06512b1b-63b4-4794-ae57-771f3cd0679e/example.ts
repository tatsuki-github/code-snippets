import { GarminPersonalClient, splitDates } from './garminPersonalApi';

// 1) Garmin Connect（Web）の設定 → Personal API Key でキーを作る（画面に 1 度だけ表示。有効期限 30/90/180/365 日・同時に 1 つ）
// 2) 環境変数で渡す（リポジトリ・ログへ入れない）:  GARMIN_PERSONAL_API_KEY=…
const garmin = new GarminPersonalClient({ apiKey: process.env.GARMIN_PERSONAL_API_KEY! }); // トークン（24 時間）は自動で取り直す

console.log(await garmin.dailySummaries('2026-11-01', '2026-11-07')); // { data: [...] }
console.log(await garmin.sleepSummaries('2026-11-01', '2026-11-07'));
console.log(await garmin.hrv('2026-11-07'));

// 長い期間は上限（28〜31 日）ごとに分けて連結する
const steps = await garmin.rangeChunked((s, e) => garmin.dailySteps(s, e), '2026-01-01', '2026-11-07', 28);
console.log(steps.length, splitDates('2026-01-01', '2026-11-07', 28).length, '回に分けて取得');

// アクティビティ: 一覧 → 詳細 → 元の FIT（ZIP）
for await (const a of garmin.iterateActivities({ startDate: '2026-11-01', maxItems: 5 })) console.log(a.activityId, a.activityName);
const zip = await garmin.downloadActivity(123456789); // 変な ID は拒否される
console.log(zip.length, 'bytes');
