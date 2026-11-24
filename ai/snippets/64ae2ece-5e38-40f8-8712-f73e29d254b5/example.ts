import { sampleUntilConfident, vote } from './selfConsistency';

// 契約書の条文から「解約予告の期間（日数）」を 5 回読み取らせた結果
console.log(vote(['30日', '３０日前', '30', '60日', '30 日'], { numeric: true }));
// { answer: '30', votes: 4, total: 5, agreement: 0.8, tie: false, ... }

// はい / いいえ の判定を、確信が持てるまで最大 7 回（API の呼び出しは実際には @anthropic-ai/sdk で行う）
const fakeModel = async (i: number) => (i === 1 ? 'いいえ。' : 'はい');
const r = await sampleUntilConfident(fakeModel, { minSamples: 3, maxSamples: 7, targetAgreement: 0.75 });
console.log(r.answer, r.agreement, r.samples, r.stoppedEarly); // yes 0.75 4 true
if (r.agreement < 0.75) console.log('人の確認へ回す');
