import { formatProfile, profile } from './dataProfile';

// 受け取った顧客 CSV を読み込んだ結果（csvStream などで 1 行ずつ渡してもよい）
const rows = [
  { id: '1', zip: '0600001', name: '山田 太郎', email: 'taro@example.com', amount: '12000', joined: '2024/04/01' },
  { id: '2', zip: '1000001', name: ' 鈴木 花子', email: 'N/A', amount: '８５００', joined: '2024/05/12' },
  { id: '3', zip: '5300001', name: '佐藤 次郎', email: 'jiro@example.com', amount: '', joined: '2024-06-30' },
];

const p = profile(rows);
console.log(formatProfile(p));
// 3 行 × 6 列
// zip: string 欠損 0.0% 種類 3 最頻 "0600001"(1) 注意 leadingZero=1   ← 先頭 0 があるので数値にしない
// amount: string … 注意 fullWidthDigits=1                         ← 全角数字が混ざっている
console.log(p.columns.find((c) => c.name === 'email')?.missingRate); // 0.333…
