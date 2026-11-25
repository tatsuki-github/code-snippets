import { join } from 'node:path';
import { assertGolden } from './goldenFile';

// 帳票の HTML を作る関数（テスト対象）
const renderInvoice = (no: string, total: number) =>
  `<h1>請求書 ${no}</h1>\n<p>合計 ${total.toLocaleString('ja-JP')} 円</p>\n<p>発行日 ${new Date().toISOString().slice(0, 10)}</p>\n`;

// vitest の it の中で:
// 初回は tests/golden/invoice.html を作る → 中身を目で確かめてコミットする
// 以後は差分があれば失敗。意図した変更なら `UPDATE_GOLDEN=1 npx vitest run` で更新
assertGolden(join('tests', 'golden', 'invoice.html'), renderInvoice('INV-001', 12000), {
  normalize: (s) => s.replace(/\d{4}-\d{2}-\d{2}/g, 'YYYY-MM-DD'), // 発行日は毎日変わるので比べない
});
