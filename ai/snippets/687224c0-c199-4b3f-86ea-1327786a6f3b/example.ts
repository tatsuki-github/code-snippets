import { parsePartialJson, repairJson } from './llmJson';

// 構造化出力の無い古いモデル・他社 API が返した、ほぼ JSON の回答
const reply = `はい、抽出しました。
\`\`\`json
{
  // 請求書から読み取った値
  vendor: '山田商店',
  total: 12000,
  paid: True,
  items: [{"name": "A4 用紙", "qty": 2,},],
}
\`\`\``;
const { value, fixes } = repairJson<{ vendor: string; total: number }>(reply);
console.log(value.vendor, value.total); // 山田商店 12000
console.log(fixes); // ['前後の文章・コードフェンスを除いた', 'コメントを削除', 'キーを引用符で囲んだ', ...]

// ストリーミングで届くツール引数を、途中から画面に出す
let buffer = '';
for (const chunk of ['{"title": "週次レポ', 'ート", "sections": [{"h": "売上"', ', "body": "前週比 +3', '%"}]}']) {
  buffer += chunk;
  console.log(parsePartialJson(buffer));
}
// { title: '週次レポ' } → { title: '週次レポート', sections: [{ h: '売上' }] } → ...
