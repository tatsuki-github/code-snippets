import { addRecords, fetchAllRecords, flattenRecord, toKintoneRecord, updateRecords } from './kintoneApi';

const kintone = { subdomain: 'example', apiToken: process.env.KINTONE_TOKEN! };

// 全件取得（1 万件超でも可）→ 単純なオブジェクトへ変換
const rows = (await fetchAllRecords(kintone, 12, { query: 'ステータス in ("未対応") order by $id asc', fields: ['$id', '顧客名', '金額'] })).map(flattenRecord);

// 250 件の登録は 100 / 100 / 50 件の 3 回に分割される
await addRecords(kintone, 12, rows.map((r) => toKintoneRecord({ 顧客名: String(r['顧客名']), 金額: Number(r['金額']) })));
await updateRecords(kintone, 12, [{ id: 1, record: toKintoneRecord({ ステータス: '対応済み' }) }]);
