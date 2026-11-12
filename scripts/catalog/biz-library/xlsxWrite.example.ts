import { objectsToSheet, writeXlsx, XLSX_MIME } from './xlsxWrite';

const orders = [
  { no: '0012', customer: '株式会社サンプル', amount: 128000, rate: 0.1, orderedAt: '2026-04-01', note: '=SUM(A1) は文字のまま' },
  { no: '0013', customer: '山田商店', amount: -5000, rate: 0.08, orderedAt: '2026-04-02', note: null },
];

const bytes = writeXlsx([
  objectsToSheet('受注一覧', orders, [
    { key: 'no', label: '受注番号' }, // 文字列なので先頭の 0 が残る
    { key: 'customer', label: '取引先' },
    { key: 'amount', label: '金額', format: 'yen' },
    { key: 'rate', label: '税率', format: 'percent' },
    { key: 'orderedAt', label: '受注日', format: 'date' },
    { key: 'note', label: '備考', width: 30 },
  ]),
  { name: '集計', header: false, rows: [['件数', orders.length], ['出力日時', new Date('2026-04-03T01:30:00Z')]] }, // Date は日本時間（既定）で 2026-04-03 10:30
]);

// HTTP で返す場合（ファイル名は RFC 5987 形式でエンコードする）
// bytes.buffer を渡す（TypeScript の版によって Uint8Array をそのまま渡すと型エラーになるため）
export const response = new Response(bytes.buffer as ArrayBuffer, {
  headers: { 'content-type': XLSX_MIME, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent('受注一覧.xlsx')}` },
});
