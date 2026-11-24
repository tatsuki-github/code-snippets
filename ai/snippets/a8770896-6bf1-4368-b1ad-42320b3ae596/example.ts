import { checkGrounding } from './groundingCheck';

// RAG で渡した規程と、生成された回答
const sources = ['経費精算規程 第3条: 申請は毎月25日までに行う。1回あたり50,000円を超える支出は部長の承認を要する。2026年4月1日施行。'];
const answer = '経費の申請は毎月25日が締め切りです。5万円を超える場合は部長の承認が必要で、10万円を超える場合は役員の承認も必要です。この規程は2026年4月1日から有効で、「出張旅費規程」も参照してください。';

const r = checkGrounding(answer, sources);
console.log(r.unsupported.map((f) => `${f.kind}: ${f.value}`)); // ['number: 10万', 'name: 出張旅費規程']（資料に無い）
console.log(r.supportRate); // 根拠のある値の割合
if (r.unsupported.length) console.log('根拠の無い値を含むので、回答を作り直すか注意書きを付ける');
